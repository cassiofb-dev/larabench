use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use hmac::{Hmac, Mac};
use laravel::db::{self, FromRow, col};
use laravel::hash;
use laravel::http::{StatusCode, Streamed};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::{Value, json};
use sha2::Sha256;

use crate::models::{Account, Customer, Institution, LedgerEntry, Settlement, User};

type HmacSha256 = Hmac<Sha256>;

const DEFAULT_JWT_SECRET: &str = "larabench-benchmark-secret-key-change-in-prod";

const CSV_HEADERS: &[&str] = &[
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
];

pub async fn hello() -> Json<Value> {
    Json(json!({ "message": "Hello, World!" }))
}

#[laravel::input]
#[validate(anyone)]
pub struct LoginBody {
    pub username: String,
    pub password: String,
}

pub async fn login(Valid(body): Valid<LoginBody>) -> laravel::Result<(StatusCode, Json<Value>)> {
    if body.username.is_empty() || body.password.is_empty() {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Invalid credentials" })),
        ));
    }

    let user = User::query()
        .filter(col("username").eq(body.username.as_str()))
        .first()
        .await?;

    let Some(user) = user else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Invalid credentials" })),
        ));
    };

    if !hash::check(&body.password, &user.password).await {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Invalid credentials" })),
        ));
    }

    let token = make_jwt(user.id, &user.username);
    Ok((
        StatusCode::OK,
        Json(json!({
            "token": token,
            "user": {
                "id": user.id,
                "username": user.username,
                "email": user.email,
            }
        })),
    ))
}

pub async fn simple() -> laravel::Result<Json<Value>> {
    let mut institutions = Institution::query()
        .order_by("id")
        .limit(20)
        .get()
        .await?;
    let customers = Customer::query().order_by("id").limit(20).get().await?;
    let mut accounts = Account::query().order_by("id").limit(20).get().await?;
    let mut ledger_entries = LedgerEntry::query().order_by("id").limit(20).get().await?;
    let settlements = Settlement::query().order_by("id").limit(20).get().await?;

    for r in &mut institutions {
        r.country = r.country.trim().to_owned();
    }
    for r in &mut accounts {
        r.currency = r.currency.trim().to_owned();
    }
    for r in &mut ledger_entries {
        r.currency = r.currency.trim().to_owned();
    }

    Ok(Json(json!({
        "institutions": institutions,
        "customers": customers,
        "accounts": accounts,
        "ledger_entries": ledger_entries,
        "settlements": settlements,
    })))
}

#[laravel::query]
pub struct PaginatedParams {
    pub page: Option<u64>,
    pub per_page: Option<u64>,
}

fn pack<T: Serialize>(mut rows: Vec<T>, per_page: usize) -> Value {
    let has_more = rows.len() > per_page;
    rows.truncate(per_page);
    json!({ "data": rows, "has_more": has_more })
}

pub async fn paginated(Query(q): Query<PaginatedParams>) -> laravel::Result<Json<Value>> {
    let page = q.page.unwrap_or(1).max(1);
    let per_page = q.per_page.unwrap_or(25).clamp(1, 100);
    let offset = (page - 1) * per_page;
    let fetch = per_page + 1;
    let take = per_page as usize;

    let mut institutions = Institution::query()
        .order_by("id")
        .offset(offset)
        .limit(fetch)
        .get()
        .await?;
    let customers = Customer::query()
        .order_by("id")
        .offset(offset)
        .limit(fetch)
        .get()
        .await?;
    let mut accounts = Account::query()
        .order_by("id")
        .offset(offset)
        .limit(fetch)
        .get()
        .await?;
    let mut ledger_entries = LedgerEntry::query()
        .order_by("id")
        .offset(offset)
        .limit(fetch)
        .get()
        .await?;
    let settlements = Settlement::query()
        .order_by("id")
        .offset(offset)
        .limit(fetch)
        .get()
        .await?;

    for r in &mut institutions {
        r.country = r.country.trim().to_owned();
    }
    for r in &mut accounts {
        r.currency = r.currency.trim().to_owned();
    }
    for r in &mut ledger_entries {
        r.currency = r.currency.trim().to_owned();
    }

    Ok(Json(json!({
        "page": page,
        "per_page": per_page,
        "institutions": pack(institutions, take),
        "customers": pack(customers, take),
        "accounts": pack(accounts, take),
        "ledger_entries": pack(ledger_entries, take),
        "settlements": pack(settlements, take),
    })))
}

#[laravel::query]
pub struct ComplexParams {
    pub country: Option<String>,
    pub status: Option<String>,
    pub days: Option<i64>,
}

#[derive(Serialize, FromRow)]
struct SummaryRow {
    country: String,
    risk_tier: String,
    currency: String,
    account_type: String,
    entry_count: i64,
    total_settled_cents: i64,
    total_fees_cents: i64,
    avg_amount_cents: f64,
    max_settled_cents: i64,
}

#[derive(Serialize, FromRow)]
struct TopInstitutionRow {
    institution_id: i64,
    code: String,
    name: String,
    customer_count: i64,
    account_count: i64,
    settlement_count: i64,
    total_settled_cents: i64,
}

pub async fn complex(Query(q): Query<ComplexParams>) -> laravel::Result<Json<Value>> {
    let country = q
        .country
        .unwrap_or_else(|| "US".to_owned())
        .to_uppercase()
        .chars()
        .take(2)
        .collect::<String>();
    let status = q.status.unwrap_or_else(|| "settled".to_owned());
    let days = q.days.unwrap_or(30).clamp(1, 365);

    let mut summary: Vec<SummaryRow> = db::query!(
        "SELECT \
           i.country, c.risk_tier, a.currency, a.account_type, \
           COUNT(s.id)::bigint AS entry_count, \
           COALESCE(SUM(s.settled_amount_cents), 0)::bigint AS total_settled_cents, \
           COALESCE(SUM(s.fee_cents), 0)::bigint AS total_fees_cents, \
           COALESCE(AVG(l.amount_cents), 0)::float8 AS avg_amount_cents, \
           COALESCE(MAX(s.settled_amount_cents), 0)::bigint AS max_settled_cents \
         FROM settlements s \
         INNER JOIN ledger_entries l ON s.ledger_entry_id = l.id \
         INNER JOIN accounts a ON s.account_id = a.id \
         INNER JOIN customers c ON a.customer_id = c.id \
         INNER JOIN institutions i ON s.institution_id = i.id \
         WHERE i.country = {country} \
           AND s.status = {status} \
           AND s.settled_at >= NOW() - ({days}::text || ' days')::interval \
         GROUP BY i.country, c.risk_tier, a.currency, a.account_type \
         ORDER BY total_settled_cents DESC \
         LIMIT 50"
    )
    .select_as::<SummaryRow>()
    .await?;

    for row in &mut summary {
        row.country = row.country.trim().to_owned();
        row.currency = row.currency.trim().to_owned();
    }

    let top_institutions: Vec<TopInstitutionRow> = db::query!(
        "SELECT \
           i.id AS institution_id, i.code, i.name, \
           COUNT(DISTINCT c.id)::bigint AS customer_count, \
           COUNT(DISTINCT a.id)::bigint AS account_count, \
           COUNT(s.id)::bigint AS settlement_count, \
           COALESCE(SUM(s.settled_amount_cents), 0)::bigint AS total_settled_cents \
         FROM settlements s \
         INNER JOIN ledger_entries l ON s.ledger_entry_id = l.id \
         INNER JOIN accounts a ON s.account_id = a.id \
         INNER JOIN customers c ON a.customer_id = c.id \
         INNER JOIN institutions i ON s.institution_id = i.id \
         WHERE i.country = {country} \
           AND s.status = {status} \
           AND s.settled_at >= NOW() - ({days}::text || ' days')::interval \
         GROUP BY i.id, i.code, i.name \
         ORDER BY total_settled_cents DESC \
         LIMIT 10"
    )
    .select_as::<TopInstitutionRow>()
    .await?;

    Ok(Json(json!({
        "filters": { "country": country, "status": status, "days": days },
        "summary": summary,
        "top_institutions": top_institutions,
    })))
}

#[laravel::query]
pub struct CsvParams {
    pub limit: Option<i64>,
    pub country: Option<String>,
}

#[derive(FromRow)]
struct CsvRow {
    settlement_id: i64,
    settlement_batch: String,
    status: String,
    settled_amount_cents: i64,
    fee_cents: i64,
    settled_at: Timestamp,
    ledger_entry_id: i64,
    reference_code: String,
    entry_type: String,
    amount_cents: i64,
    category: String,
    account_id: i64,
    account_number: String,
    account_type: String,
    currency: String,
    customer_id: i64,
    full_name: String,
    risk_tier: String,
    institution_id: i64,
    institution_code: String,
    institution_name: String,
    country: String,
}

pub async fn report_csv(Query(q): Query<CsvParams>) -> laravel::Result<Streamed> {
    let limit = q.limit.unwrap_or(10_000).clamp(1, 100_000);
    let country = q
        .country
        .unwrap_or_else(|| "US".to_owned())
        .to_uppercase()
        .chars()
        .take(2)
        .collect::<String>();

    let rows: Vec<CsvRow> = db::query!(
        "SELECT \
           s.id AS settlement_id, s.settlement_batch, s.status, s.settled_amount_cents, \
           s.fee_cents, s.settled_at, \
           l.id AS ledger_entry_id, l.reference_code, l.entry_type, l.amount_cents, l.category, \
           a.id AS account_id, a.account_number, a.account_type, a.currency, \
           c.id AS customer_id, c.full_name, c.risk_tier, \
           i.id AS institution_id, i.code AS institution_code, i.name AS institution_name, i.country \
         FROM settlements s \
         INNER JOIN ledger_entries l ON s.ledger_entry_id = l.id \
         INNER JOIN accounts a ON s.account_id = a.id \
         INNER JOIN customers c ON a.customer_id = c.id \
         INNER JOIN institutions i ON s.institution_id = i.id \
         WHERE i.country = {country} \
         ORDER BY s.id ASC \
         LIMIT {limit}"
    )
    .select_as::<CsvRow>()
    .await?;

    Ok(Streamed::channel(async move |sender| {
        let mut wtr = csv::Writer::from_writer(Vec::with_capacity(64 * 1024));
        wtr.write_record(CSV_HEADERS)?;
        let header_bytes = wtr.into_inner().map_err(|e| e.into_error())?;
        sender.send(header_bytes).await?;

        let mut buf = Vec::with_capacity(64 * 1024);
        let mut writer = csv::Writer::from_writer(buf);
        for (idx, r) in rows.iter().enumerate() {
            writer.write_record(&[
                r.settlement_id.to_string(),
                r.settlement_batch.clone(),
                r.status.clone(),
                r.settled_amount_cents.to_string(),
                r.fee_cents.to_string(),
                r.settled_at.to_string(),
                r.ledger_entry_id.to_string(),
                r.reference_code.clone(),
                r.entry_type.clone(),
                r.amount_cents.to_string(),
                r.category.clone(),
                r.account_id.to_string(),
                r.account_number.clone(),
                r.account_type.clone(),
                r.currency.trim().to_owned(),
                r.customer_id.to_string(),
                r.full_name.clone(),
                r.risk_tier.clone(),
                r.institution_id.to_string(),
                r.institution_code.clone(),
                r.institution_name.clone(),
                r.country.trim().to_owned(),
            ])?;
            if (idx + 1) % 500 == 0 {
                writer.flush()?;
                buf = writer.into_inner().map_err(|e| e.into_error())?;
                sender.send(std::mem::take(&mut buf)).await?;
                writer = csv::Writer::from_writer(buf);
            }
        }
        writer.flush()?;
        let rest = writer.into_inner().map_err(|e| e.into_error())?;
        if !rest.is_empty() {
            sender.send(rest).await?;
        }
        Ok(())
    })
    .content_type("text/csv; charset=utf-8")
    .with_header(
        "Content-Disposition",
        "attachment; filename=\"financial_report.csv\"",
    ))
}

fn make_jwt(user_id: i64, username: &str) -> String {
    let secret = std::env::var("JWT_SECRET").unwrap_or_else(|_| DEFAULT_JWT_SECRET.to_owned());
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let header = URL_SAFE_NO_PAD.encode(br#"{"alg":"HS256","typ":"JWT"}"#);
    let payload_json = json!({
        "sub": user_id.to_string(),
        "username": username,
        "iat": now,
        "exp": now + 86400,
    });
    let payload = URL_SAFE_NO_PAD.encode(payload_json.to_string().as_bytes());
    let unsigned = format!("{header}.{payload}");
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).expect("hmac key");
    mac.update(unsigned.as_bytes());
    let sig = URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes());
    format!("{unsigned}.{sig}")
}
