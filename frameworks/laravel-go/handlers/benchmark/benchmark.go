package benchmark

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/csv"
	"encoding/json"
	"io"
	"os"
	"strconv"
	"strings"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
)

const defaultJWTSecret = "larabench-benchmark-secret-key-change-in-prod"

var csvHeaders = []string{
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
}

func Hello(*web.Request) *web.Response {
	return web.JSON(map[string]string{"message": "Hello, World!"})
}

type loginPayload struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func Login(r *web.Request) *web.Response {
	var body loginPayload
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Username == "" || body.Password == "" {
		return web.JSON(map[string]string{"error": "Invalid credentials"}).WithStatus(401)
	}

	user, err := model.Query[models.User]().WhereEq("username", body.Username).First(r)
	if err != nil || !hash.Check(body.Password, user.Password) {
		return web.JSON(map[string]string{"error": "Invalid credentials"}).WithStatus(401)
	}

	token := makeJWT(user.ID, user.Username)
	return web.JSON(map[string]any{
		"token": token,
		"user": map[string]any{
			"id":       user.ID,
			"username": user.Username,
			"email":    user.Email,
		},
	})
}

func Simple(r *web.Request) *web.Response {
	institutions, err := model.Query[models.Institution]().OrderBy("id").Limit(20).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}
	customers, err := model.Query[models.Customer]().OrderBy("id").Limit(20).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}
	accounts, err := model.Query[models.Account]().OrderBy("id").Limit(20).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}
	entries, err := model.Query[models.LedgerEntry]().OrderBy("id").Limit(20).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}
	settlements, err := model.Query[models.Settlement]().OrderBy("id").Limit(20).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}

	for i := range institutions {
		institutions[i].Country = strings.TrimSpace(institutions[i].Country)
	}
	for i := range accounts {
		accounts[i].Currency = strings.TrimSpace(accounts[i].Currency)
	}
	for i := range entries {
		entries[i].Currency = strings.TrimSpace(entries[i].Currency)
	}

	return web.JSON(map[string]any{
		"institutions":   institutions,
		"customers":      customers,
		"accounts":       accounts,
		"ledger_entries": entries,
		"settlements":    settlements,
	})
}

func Paginated(r *web.Request) *web.Response {
	page := queryInt(r, "page", 1)
	if page < 1 {
		page = 1
	}
	perPage := queryInt(r, "per_page", 25)
	if perPage < 1 {
		perPage = 1
	}
	if perPage > 100 {
		perPage = 100
	}
	offset := (page - 1) * perPage
	limit := perPage + 1

	institutions, err := model.Query[models.Institution]().OrderBy("id").Offset(offset).Limit(limit).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}
	customers, err := model.Query[models.Customer]().OrderBy("id").Offset(offset).Limit(limit).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}
	accounts, err := model.Query[models.Account]().OrderBy("id").Offset(offset).Limit(limit).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}
	entries, err := model.Query[models.LedgerEntry]().OrderBy("id").Offset(offset).Limit(limit).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}
	settlements, err := model.Query[models.Settlement]().OrderBy("id").Offset(offset).Limit(limit).Get(r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}

	for i := range institutions {
		institutions[i].Country = strings.TrimSpace(institutions[i].Country)
	}
	for i := range accounts {
		accounts[i].Currency = strings.TrimSpace(accounts[i].Currency)
	}
	for i := range entries {
		entries[i].Currency = strings.TrimSpace(entries[i].Currency)
	}

	return web.JSON(map[string]any{
		"page":           page,
		"per_page":       perPage,
		"institutions":   packSlice(institutions, perPage),
		"customers":      packSlice(customers, perPage),
		"accounts":       packSlice(accounts, perPage),
		"ledger_entries": packSlice(entries, perPage),
		"settlements":    packSlice(settlements, perPage),
	})
}

type summaryRow struct {
	Country            string  `json:"country"`
	RiskTier           string  `json:"risk_tier"`
	Currency           string  `json:"currency"`
	AccountType        string  `json:"account_type"`
	EntryCount         int64   `json:"entry_count"`
	TotalSettledCents  int64   `json:"total_settled_cents"`
	TotalFeesCents     int64   `json:"total_fees_cents"`
	AvgAmountCents     float64 `json:"avg_amount_cents"`
	MaxSettledCents    int64   `json:"max_settled_cents"`
}

type topInstitutionRow struct {
	InstitutionID     int64  `json:"institution_id"`
	Code              string `json:"code"`
	Name              string `json:"name"`
	CustomerCount     int64  `json:"customer_count"`
	AccountCount      int64  `json:"account_count"`
	SettlementCount   int64  `json:"settlement_count"`
	TotalSettledCents int64  `json:"total_settled_cents"`
}

func Complex(r *web.Request) *web.Response {
	country := strings.ToUpper(queryString(r, "country", "US"))
	if len(country) > 2 {
		country = country[:2]
	}
	status := queryString(r, "status", "settled")
	days := queryInt(r, "days", 30)
	if days < 1 {
		days = 1
	}
	if days > 365 {
		days = 365
	}
	since := time.Now().UTC().AddDate(0, 0, -days)

	summary, err := db.Table("settlements as s").
		Join("ledger_entries as l", "s.ledger_entry_id", "=", "l.id").
		Join("accounts as a", "s.account_id", "=", "a.id").
		Join("customers as c", "a.customer_id", "=", "c.id").
		Join("institutions as i", "s.institution_id", "=", "i.id").
		Select("i.country", "c.risk_tier", "a.currency", "a.account_type").
		SelectRaw("COUNT(s.id) AS entry_count").
		SelectRaw("COALESCE(SUM(s.settled_amount_cents), 0)::bigint AS total_settled_cents").
		SelectRaw("COALESCE(SUM(s.fee_cents), 0)::bigint AS total_fees_cents").
		SelectRaw("COALESCE(AVG(l.amount_cents), 0)::float8 AS avg_amount_cents").
		SelectRaw("COALESCE(MAX(s.settled_amount_cents), 0)::bigint AS max_settled_cents").
		WhereEq("i.country", country).
		WhereEq("s.status", status).
		WhereGe("s.settled_at", since).
		GroupBy("i.country", "c.risk_tier", "a.currency", "a.account_type").
		OrderByDesc("total_settled_cents").
		Limit(50).
		Get[summaryRow](r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}
	for i := range summary {
		summary[i].Country = strings.TrimSpace(summary[i].Country)
		summary[i].Currency = strings.TrimSpace(summary[i].Currency)
	}

	topInstitutions, err := db.Table("settlements as s").
		Join("ledger_entries as l", "s.ledger_entry_id", "=", "l.id").
		Join("accounts as a", "s.account_id", "=", "a.id").
		Join("customers as c", "a.customer_id", "=", "c.id").
		Join("institutions as i", "s.institution_id", "=", "i.id").
		Select("i.id as institution_id", "i.code", "i.name").
		SelectRaw("COUNT(DISTINCT c.id) AS customer_count").
		SelectRaw("COUNT(DISTINCT a.id) AS account_count").
		SelectRaw("COUNT(s.id) AS settlement_count").
		SelectRaw("COALESCE(SUM(s.settled_amount_cents), 0)::bigint AS total_settled_cents").
		WhereEq("i.country", country).
		WhereEq("s.status", status).
		WhereGe("s.settled_at", since).
		GroupBy("i.id", "i.code", "i.name").
		OrderByDesc("total_settled_cents").
		Limit(10).
		Get[topInstitutionRow](r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}

	return web.JSON(map[string]any{
		"filters": map[string]any{
			"country": country,
			"status":  status,
			"days":    days,
		},
		"summary":          summary,
		"top_institutions": topInstitutions,
	})
}

type csvRow struct {
	SettlementID       int64     `db:"settlement_id"`
	SettlementBatch    string    `db:"settlement_batch"`
	Status             string    `db:"status"`
	SettledAmountCents int64     `db:"settled_amount_cents"`
	FeeCents           int64     `db:"fee_cents"`
	SettledAt          time.Time `db:"settled_at"`
	LedgerEntryID      int64     `db:"ledger_entry_id"`
	ReferenceCode      string    `db:"reference_code"`
	EntryType          string    `db:"entry_type"`
	AmountCents        int64     `db:"amount_cents"`
	Category           string    `db:"category"`
	AccountID          int64     `db:"account_id"`
	AccountNumber      string    `db:"account_number"`
	AccountType        string    `db:"account_type"`
	Currency           string    `db:"currency"`
	CustomerID         int64     `db:"customer_id"`
	FullName           string    `db:"full_name"`
	RiskTier           string    `db:"risk_tier"`
	InstitutionID      int64     `db:"institution_id"`
	InstitutionCode    string    `db:"institution_code"`
	InstitutionName    string    `db:"institution_name"`
	Country            string    `db:"country"`
}

func ReportCSV(r *web.Request) *web.Response {
	limit := queryInt(r, "limit", 10000)
	if limit < 1 {
		limit = 1
	}
	if limit > 100000 {
		limit = 100000
	}
	country := strings.ToUpper(queryString(r, "country", "US"))
	if len(country) > 2 {
		country = country[:2]
	}

	rows, err := db.Table("settlements as s").
		Join("ledger_entries as l", "s.ledger_entry_id", "=", "l.id").
		Join("accounts as a", "s.account_id", "=", "a.id").
		Join("customers as c", "a.customer_id", "=", "c.id").
		Join("institutions as i", "s.institution_id", "=", "i.id").
		Select(
			"s.id as settlement_id",
			"s.settlement_batch",
			"s.status",
			"s.settled_amount_cents",
			"s.fee_cents",
			"s.settled_at",
			"l.id as ledger_entry_id",
			"l.reference_code",
			"l.entry_type",
			"l.amount_cents",
			"l.category",
			"a.id as account_id",
			"a.account_number",
			"a.account_type",
			"a.currency",
			"c.id as customer_id",
			"c.full_name",
			"c.risk_tier",
			"i.id as institution_id",
			"i.code as institution_code",
			"i.name as institution_name",
			"i.country",
		).
		WhereEq("i.country", country).
		OrderBy("s.id").
		Limit(limit).
		Get[csvRow](r)
	if err != nil {
		return web.JSON(map[string]string{"error": err.Error()}).WithStatus(500)
	}

	return web.StreamDownload("financial_report.csv", func(w io.Writer) error {
		cw := csv.NewWriter(w)
		if err := cw.Write(csvHeaders); err != nil {
			return err
		}
		for _, row := range rows {
			if err := cw.Write([]string{
				strconv.FormatInt(row.SettlementID, 10),
				row.SettlementBatch,
				row.Status,
				strconv.FormatInt(row.SettledAmountCents, 10),
				strconv.FormatInt(row.FeeCents, 10),
				row.SettledAt.UTC().Format(time.RFC3339),
				strconv.FormatInt(row.LedgerEntryID, 10),
				row.ReferenceCode,
				row.EntryType,
				strconv.FormatInt(row.AmountCents, 10),
				row.Category,
				strconv.FormatInt(row.AccountID, 10),
				row.AccountNumber,
				row.AccountType,
				strings.TrimSpace(row.Currency),
				strconv.FormatInt(row.CustomerID, 10),
				row.FullName,
				row.RiskTier,
				strconv.FormatInt(row.InstitutionID, 10),
				row.InstitutionCode,
				row.InstitutionName,
				strings.TrimSpace(row.Country),
			}); err != nil {
				return err
			}
		}
		cw.Flush()
		return cw.Error()
	}).WithHeader("Content-Type", "text/csv; charset=utf-8")
}

func packSlice[T any](items []T, perPage int) map[string]any {
	hasMore := len(items) > perPage
	if hasMore {
		items = items[:perPage]
	}
	return map[string]any{
		"data":     items,
		"has_more": hasMore,
	}
}

func queryString(r *web.Request, key, fallback string) string {
	val := r.URL.Query().Get(key)
	if val == "" {
		return fallback
	}
	return val
}

func queryInt(r *web.Request, key string, fallback int) int {
	val := r.URL.Query().Get(key)
	if val == "" {
		return fallback
	}
	n, err := strconv.Atoi(val)
	if err != nil {
		return fallback
	}
	return n
}

func makeJWT(userID int64, username string) string {
	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		secret = defaultJWTSecret
	}
	enc := base64.RawURLEncoding.EncodeToString
	headerJSON, _ := json.Marshal(map[string]string{"alg": "HS256", "typ": "JWT"})
	now := time.Now().Unix()
	payloadJSON, _ := json.Marshal(map[string]any{
		"sub":      strconv.FormatInt(userID, 10),
		"username": username,
		"iat":      now,
		"exp":      now + 86400,
	})
	unsigned := enc(headerJSON) + "." + enc(payloadJSON)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(unsigned))
	sig := enc(mac.Sum(nil))
	return unsigned + "." + sig
}
