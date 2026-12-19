import csv
import io
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, FastAPI, Query
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import JWT_SECRET
from app.database import get_session
from app.models import Account, Customer, Institution, LedgerEntry, Settlement, User

app = FastAPI(title="Larabench FastAPI", version="1.0.0")

CSV_HEADERS = [
    "settlement_id",
    "settlement_batch",
    "status",
    "settled_amount_cents",
    "fee_cents",
    "settled_at",
    "ledger_entry_id",
    "reference_code",
    "entry_type",
    "amount_cents",
    "category",
    "account_id",
    "account_number",
    "account_type",
    "currency",
    "customer_id",
    "full_name",
    "risk_tier",
    "institution_id",
    "institution_code",
    "institution_name",
    "country",
]


class LoginRequest(BaseModel):
    username: str
    password: str


def _ser_inst(r: Institution) -> dict:
    return {
        "id": r.id,
        "code": r.code,
        "name": r.name,
        "country": r.country.strip(),
        "swift_code": r.swift_code,
        "status": r.status,
        "created_at": r.created_at.isoformat(),
        "updated_at": r.updated_at.isoformat(),
    }


def _ser_cust(r: Customer) -> dict:
    return {
        "id": r.id,
        "institution_id": r.institution_id,
        "tax_id": r.tax_id,
        "full_name": r.full_name,
        "email": r.email,
        "risk_tier": r.risk_tier,
        "status": r.status,
        "created_at": r.created_at.isoformat(),
        "updated_at": r.updated_at.isoformat(),
    }


def _ser_acct(r: Account) -> dict:
    return {
        "id": r.id,
        "customer_id": r.customer_id,
        "institution_id": r.institution_id,
        "account_number": r.account_number,
        "account_type": r.account_type,
        "currency": r.currency.strip(),
        "balance_cents": r.balance_cents,
        "status": r.status,
        "created_at": r.created_at.isoformat(),
        "updated_at": r.updated_at.isoformat(),
    }


def _ser_entry(r: LedgerEntry) -> dict:
    return {
        "id": r.id,
        "account_id": r.account_id,
        "reference_code": r.reference_code,
        "entry_type": r.entry_type,
        "amount_cents": r.amount_cents,
        "currency": r.currency.strip(),
        "category": r.category,
        "description": r.description,
        "occurred_at": r.occurred_at.isoformat(),
        "created_at": r.created_at.isoformat(),
        "updated_at": r.updated_at.isoformat(),
    }


def _ser_sett(r: Settlement) -> dict:
    return {
        "id": r.id,
        "ledger_entry_id": r.ledger_entry_id,
        "account_id": r.account_id,
        "institution_id": r.institution_id,
        "status": r.status,
        "settled_amount_cents": r.settled_amount_cents,
        "fee_cents": r.fee_cents,
        "settlement_batch": r.settlement_batch,
        "settled_at": r.settled_at.isoformat(),
        "created_at": r.created_at.isoformat(),
        "updated_at": r.updated_at.isoformat(),
    }


@app.get("/api/hello")
async def hello():
    return {"message": "Hello, World!"}


@app.post("/api/login")
async def login(payload: LoginRequest, session: AsyncSession = Depends(get_session)):
    result = await session.execute(select(User).where(User.username == payload.username))
    user = result.scalar_one_or_none()
    if user is None or not bcrypt.checkpw(
        payload.password.encode("utf-8"), user.password.encode("utf-8")
    ):
        return JSONResponse(status_code=401, content={"error": "Invalid credentials"})

    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": str(user.id), "username": user.username, "iat": now, "exp": now + timedelta(hours=24)},
        JWT_SECRET,
        algorithm="HS256",
    )
    return {
        "token": token,
        "user": {"id": user.id, "username": user.username, "email": user.email},
    }


@app.get("/api/simple")
async def simple(session: AsyncSession = Depends(get_session)):
    institutions = (
        await session.execute(select(Institution).order_by(Institution.id).limit(20))
    ).scalars().all()
    customers = (
        await session.execute(select(Customer).order_by(Customer.id).limit(20))
    ).scalars().all()
    accounts = (
        await session.execute(select(Account).order_by(Account.id).limit(20))
    ).scalars().all()
    ledger_entries = (
        await session.execute(select(LedgerEntry).order_by(LedgerEntry.id).limit(20))
    ).scalars().all()
    settlements = (
        await session.execute(select(Settlement).order_by(Settlement.id).limit(20))
    ).scalars().all()

    return {
        "institutions": [_ser_inst(r) for r in institutions],
        "customers": [_ser_cust(r) for r in customers],
        "accounts": [_ser_acct(r) for r in accounts],
        "ledger_entries": [_ser_entry(r) for r in ledger_entries],
        "settlements": [_ser_sett(r) for r in settlements],
    }


@app.get("/api/paginated")
async def paginated(
    page: int = Query(1, ge=1),
    per_page: int = Query(25, ge=1, le=100),
    session: AsyncSession = Depends(get_session),
):
    offset = (page - 1) * per_page
    fetch = per_page + 1

    async def page_of(model, serializer):
        rows = (
            await session.execute(
                select(model).order_by(model.id).offset(offset).limit(fetch)
            )
        ).scalars().all()
        has_more = len(rows) > per_page
        return {"data": [serializer(r) for r in rows[:per_page]], "has_more": has_more}

    return {
        "page": page,
        "per_page": per_page,
        "institutions": await page_of(Institution, _ser_inst),
        "customers": await page_of(Customer, _ser_cust),
        "accounts": await page_of(Account, _ser_acct),
        "ledger_entries": await page_of(LedgerEntry, _ser_entry),
        "settlements": await page_of(Settlement, _ser_sett),
    }


@app.get("/api/complex")
async def complex_query(
    country: str = Query("US", min_length=2, max_length=2),
    status: str = Query("settled"),
    days: int = Query(30, ge=1, le=365),
    session: AsyncSession = Depends(get_session),
):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    country_code = country.upper()

    summary_stmt = (
        select(
            Institution.country,
            Customer.risk_tier,
            Account.currency,
            Account.account_type,
            func.count(Settlement.id).label("entry_count"),
            func.coalesce(func.sum(Settlement.settled_amount_cents), 0).label(
                "total_settled_cents"
            ),
            func.coalesce(func.sum(Settlement.fee_cents), 0).label("total_fees_cents"),
            func.coalesce(func.avg(LedgerEntry.amount_cents), 0).label(
                "avg_amount_cents"
            ),
            func.coalesce(func.max(Settlement.settled_amount_cents), 0).label(
                "max_settled_cents"
            ),
        )
        .select_from(Settlement)
        .join(LedgerEntry, Settlement.ledger_entry_id == LedgerEntry.id)
        .join(Account, Settlement.account_id == Account.id)
        .join(Customer, Account.customer_id == Customer.id)
        .join(Institution, Settlement.institution_id == Institution.id)
        .where(
            Institution.country == country_code,
            Settlement.status == status,
            Settlement.settled_at >= since,
        )
        .group_by(
            Institution.country,
            Customer.risk_tier,
            Account.currency,
            Account.account_type,
        )
        .order_by(desc("total_settled_cents"))
        .limit(50)
    )

    top_stmt = (
        select(
            Institution.id.label("institution_id"),
            Institution.code,
            Institution.name,
            func.count(func.distinct(Customer.id)).label("customer_count"),
            func.count(func.distinct(Account.id)).label("account_count"),
            func.count(Settlement.id).label("settlement_count"),
            func.coalesce(func.sum(Settlement.settled_amount_cents), 0).label(
                "total_settled_cents"
            ),
        )
        .select_from(Settlement)
        .join(LedgerEntry, Settlement.ledger_entry_id == LedgerEntry.id)
        .join(Account, Settlement.account_id == Account.id)
        .join(Customer, Account.customer_id == Customer.id)
        .join(Institution, Settlement.institution_id == Institution.id)
        .where(
            Institution.country == country_code,
            Settlement.status == status,
            Settlement.settled_at >= since,
        )
        .group_by(Institution.id, Institution.code, Institution.name)
        .order_by(desc("total_settled_cents"))
        .limit(10)
    )

    summary_rows = (await session.execute(summary_stmt)).all()
    top_rows = (await session.execute(top_stmt)).all()

    return {
        "filters": {"country": country_code, "status": status, "days": days},
        "summary": [
            {
                "country": r.country.strip(),
                "risk_tier": r.risk_tier,
                "currency": r.currency.strip(),
                "account_type": r.account_type,
                "entry_count": int(r.entry_count),
                "total_settled_cents": int(r.total_settled_cents),
                "total_fees_cents": int(r.total_fees_cents),
                "avg_amount_cents": float(r.avg_amount_cents),
                "max_settled_cents": int(r.max_settled_cents),
            }
            for r in summary_rows
        ],
        "top_institutions": [
            {
                "institution_id": int(r.institution_id),
                "code": r.code,
                "name": r.name,
                "customer_count": int(r.customer_count),
                "account_count": int(r.account_count),
                "settlement_count": int(r.settlement_count),
                "total_settled_cents": int(r.total_settled_cents),
            }
            for r in top_rows
        ],
    }


@app.get("/api/report/csv")
async def report_csv(
    limit: int = Query(10000, ge=1, le=100000),
    country: str = Query("US", min_length=2, max_length=2),
    session: AsyncSession = Depends(get_session),
):
    country_code = country.upper()
    stmt = (
        select(
            Settlement.id,
            Settlement.settlement_batch,
            Settlement.status,
            Settlement.settled_amount_cents,
            Settlement.fee_cents,
            Settlement.settled_at,
            LedgerEntry.id,
            LedgerEntry.reference_code,
            LedgerEntry.entry_type,
            LedgerEntry.amount_cents,
            LedgerEntry.category,
            Account.id,
            Account.account_number,
            Account.account_type,
            Account.currency,
            Customer.id,
            Customer.full_name,
            Customer.risk_tier,
            Institution.id,
            Institution.code,
            Institution.name,
            Institution.country,
        )
        .select_from(Settlement)
        .join(LedgerEntry, Settlement.ledger_entry_id == LedgerEntry.id)
        .join(Account, Settlement.account_id == Account.id)
        .join(Customer, Account.customer_id == Customer.id)
        .join(Institution, Settlement.institution_id == Institution.id)
        .where(Institution.country == country_code)
        .order_by(Settlement.id)
        .limit(limit)
    )

    rows = (await session.execute(stmt)).all()

    def iter_csv():
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(CSV_HEADERS)
        yield buf.getvalue()
        buf.seek(0)
        buf.truncate(0)

        for i, r in enumerate(rows, start=1):
            writer.writerow(
                [
                    r[0],
                    r[1],
                    r[2],
                    r[3],
                    r[4],
                    r[5].isoformat(),
                    r[6],
                    r[7],
                    r[8],
                    r[9],
                    r[10],
                    r[11],
                    r[12],
                    r[13],
                    r[14].strip(),
                    r[15],
                    r[16],
                    r[17],
                    r[18],
                    r[19],
                    r[20],
                    r[21].strip(),
                ]
            )
            if i % 500 == 0:
                yield buf.getvalue()
                buf.seek(0)
                buf.truncate(0)

        remainder = buf.getvalue()
        if remainder:
            yield remainder

    return StreamingResponse(
        iter_csv(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="financial_report.csv"'},
    )
