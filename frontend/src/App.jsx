import { useEffect, useState } from 'react';
import { apiRequest, formatCents, parseCsvRows } from './api.js';

const META =
  typeof __LARABENCH_META__ !== 'undefined'
    ? __LARABENCH_META__
    : { backendId: 'unknown', backendLabel: 'Active Backend', workers: 0, seedRows: 0 };

const MODELS = [
  { key: 'institutions', label: 'Institutions' },
  { key: 'customers', label: 'Customers' },
  { key: 'accounts', label: 'Accounts' },
  { key: 'ledger_entries', label: 'Ledger Entries' },
  { key: 'settlements', label: 'Settlements' },
];

const COUNTRIES = ['US', 'BR', 'GB', 'DE', 'JP', 'FR', 'CA', 'AU', 'SG', 'NL'];
const STATUSES = ['settled', 'pending', 'failed'];

const TABS = [
  { id: 'hello', label: 'UC1 · Hello' },
  { id: 'login', label: 'UC2 · Login' },
  { id: 'simple', label: 'UC5 · Simple' },
  { id: 'paginated', label: 'UC6 · Paginated' },
  { id: 'complex', label: 'UC7 · Complex' },
  { id: 'csv', label: 'UC8 · CSV Report' },
];

function formatCell(value) {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function DataTable({ rows, emptyText = 'No rows returned.' }) {
  if (!rows || rows.length === 0) {
    return <p className="muted empty-state">{emptyText}</p>;
  }
  const columns = Object.keys(rows[0]);
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col}>{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={row.id ?? row.institution_id ?? idx}>
              {columns.map((col) => (
                <td key={col}>{formatCell(row[col])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LatencyBadge({ status, elapsedMs }) {
  if (elapsedMs === null || elapsedMs === undefined) return null;
  const ok = status >= 200 && status < 300;
  return (
    <span className={`badge ${ok ? 'badge-ok' : 'badge-err'}`}>
      HTTP {status} · {elapsedMs.toFixed(1)} ms
    </span>
  );
}

function HelloTab() {
  const [state, setState] = useState({ loading: false, result: null, error: null });

  const run = async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const result = await apiRequest('/api/hello');
      setState({ loading: false, result, error: null });
    } catch (err) {
      setState({ loading: false, result: null, error: err.message });
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Hello World JSON</h2>
          <p className="muted">
            <code>GET /api/hello</code>
          </p>
        </div>
        <button className="btn btn-primary" onClick={run} disabled={state.loading}>
          {state.loading ? 'Calling...' : 'Send Request'}
        </button>
      </div>
      {state.error && <div className="alert alert-err">{state.error}</div>}
      {state.result && (
        <div className="result-block">
          <div className="result-meta">
            <LatencyBadge status={state.result.status} elapsedMs={state.result.elapsedMs} />
          </div>
          <pre>{JSON.stringify(state.result.data, null, 2)}</pre>
        </div>
      )}
    </section>
  );
}

function LoginTab({ onAuth }) {
  const [username, setUsername] = useState('test');
  const [password, setPassword] = useState('test');
  const [state, setState] = useState({ loading: false, result: null, error: null });
  const [copied, setCopied] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setState({ loading: true, result: null, error: null });
    try {
      const result = await apiRequest('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      setState({ loading: false, result, error: null });
      if (result.ok && result.data?.user) {
        onAuth(result.data.user);
      }
    } catch (err) {
      setState({ loading: false, result: null, error: err.message });
    }
  };

  const copyToken = async (token) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard API may be unavailable on non-HTTPS origins
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Simple Login</h2>
          <p className="muted">
            <code>POST /api/login</code> · Default user: <code>test</code> / <code>test</code>
          </p>
        </div>
      </div>

      <form className="controls-row" onSubmit={submit}>
        <label className="field">
          <span>Username</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={state.loading}>
          {state.loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      {state.error && <div className="alert alert-err">{state.error}</div>}
      {state.result && (
        <div className="result-block">
          <div className="result-meta">
            <LatencyBadge status={state.result.status} elapsedMs={state.result.elapsedMs} />
            {state.result.ok && state.result.data?.token && (
              <button className="btn btn-ghost" onClick={() => copyToken(state.result.data.token)}>
                {copied ? 'Copied!' : 'Copy Token'}
              </button>
            )}
          </div>
          <pre>{JSON.stringify(state.result.data, null, 2)}</pre>
        </div>
      )}
    </section>
  );
}

function SimpleTab() {
  const [model, setModel] = useState('institutions');
  const [state, setState] = useState({ loading: false, result: null, error: null });

  const load = async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const result = await apiRequest('/api/simple');
      setState({ loading: false, result, error: null });
    } catch (err) {
      setState({ loading: false, result: null, error: err.message });
    }
  };

  useEffect(() => {
    load();
  }, []);

  const rows = state.result?.ok ? state.result.data?.[model] || [] : [];

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Simple 5-Model Return</h2>
          <p className="muted">
            <code>GET /api/simple</code> · First 20 rows per table ordered by <code>id ASC</code>
          </p>
        </div>
        <button className="btn btn-primary" onClick={load} disabled={state.loading}>
          {state.loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {state.error && <div className="alert alert-err">{state.error}</div>}
      {state.result && (
        <>
          <div className="result-meta">
            <LatencyBadge status={state.result.status} elapsedMs={state.result.elapsedMs} />
          </div>
          <div className="subtabs">
            {MODELS.map((m) => (
              <button
                key={m.key}
                className={`subtab ${model === m.key ? 'active' : ''}`}
                onClick={() => setModel(m.key)}
              >
                {m.label}
                <span className="pill">{state.result.data?.[m.key]?.length ?? 0}</span>
              </button>
            ))}
          </div>
          {state.result.ok ? (
            <DataTable rows={rows} />
          ) : (
            <pre>{JSON.stringify(state.result.data, null, 2)}</pre>
          )}
        </>
      )}
    </section>
  );
}

function PaginatedTab() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [model, setModel] = useState('settlements');
  const [state, setState] = useState({ loading: false, result: null, error: null });

  const load = async (targetPage = page, targetPerPage = perPage) => {
    const safePage = Math.max(1, Number(targetPage) || 1);
    const safePerPage = Math.min(100, Math.max(1, Number(targetPerPage) || 10));
    setPage(safePage);
    setPerPage(safePerPage);
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const result = await apiRequest(`/api/paginated?page=${safePage}&per_page=${safePerPage}`);
      setState({ loading: false, result, error: null });
    } catch (err) {
      setState({ loading: false, result: null, error: err.message });
    }
  };

  useEffect(() => {
    load(1, 10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentSlice = state.result?.ok ? state.result.data?.[model] : null;

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Paginated 5-Model Return</h2>
          <p className="muted">
            <code>
              GET /api/paginated?page={page}&amp;per_page={perPage}
            </code>
          </p>
        </div>
      </div>

      <form
        className="controls-row"
        onSubmit={(e) => {
          e.preventDefault();
          load(page, perPage);
        }}
      >
        <label className="field">
          <span>Page</span>
          <input
            type="number"
            min="1"
            value={page}
            onChange={(e) => setPage(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Per page (1–100)</span>
          <input
            type="number"
            min="1"
            max="100"
            value={perPage}
            onChange={(e) => setPerPage(e.target.value)}
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={state.loading}>
          {state.loading ? 'Loading...' : 'Fetch'}
        </button>
        <div className="pager">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={state.loading || page <= 1}
            onClick={() => load(page - 1, perPage)}
          >
            Prev
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={state.loading || !currentSlice?.has_more}
            onClick={() => load(page + 1, perPage)}
          >
            Next
          </button>
        </div>
      </form>

      {state.error && <div className="alert alert-err">{state.error}</div>}
      {state.result && (
        <>
          <div className="result-meta">
            <LatencyBadge status={state.result.status} elapsedMs={state.result.elapsedMs} />
            {currentSlice && (
              <span className="badge">
                has_more: {String(Boolean(currentSlice.has_more))}
              </span>
            )}
          </div>
          <div className="subtabs">
            {MODELS.map((m) => (
              <button
                key={m.key}
                className={`subtab ${model === m.key ? 'active' : ''}`}
                onClick={() => setModel(m.key)}
              >
                {m.label}
                <span className="pill">{state.result.data?.[m.key]?.data?.length ?? 0}</span>
              </button>
            ))}
          </div>
          {state.result.ok ? (
            <DataTable rows={currentSlice?.data || []} />
          ) : (
            <pre>{JSON.stringify(state.result.data, null, 2)}</pre>
          )}
        </>
      )}
    </section>
  );
}

function ComplexTab() {
  const [country, setCountry] = useState('US');
  const [status, setStatus] = useState('settled');
  const [days, setDays] = useState(30);
  const [state, setState] = useState({ loading: false, result: null, error: null });

  const load = async (e) => {
    if (e) e.preventDefault();
    const safeDays = Math.min(365, Math.max(1, Number(days) || 30));
    setDays(safeDays);
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const qs = new URLSearchParams({ country, status, days: String(safeDays) });
      const result = await apiRequest(`/api/complex?${qs}`);
      setState({ loading: false, result, error: null });
    } catch (err) {
      setState({ loading: false, result: null, error: err.message });
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const summaryRows = (state.result?.ok ? state.result.data?.summary || [] : []).map((r) => ({
    country: r.country,
    risk_tier: r.risk_tier,
    currency: r.currency,
    account_type: r.account_type,
    entries: Number(r.entry_count).toLocaleString(),
    total_settled: formatCents(r.total_settled_cents, r.currency),
    total_fees: formatCents(r.total_fees_cents, r.currency),
    avg_amount: formatCents(r.avg_amount_cents, r.currency),
    max_settled: formatCents(r.max_settled_cents, r.currency),
  }));

  const topRows = (state.result?.ok ? state.result.data?.top_institutions || [] : []).map((r) => ({
    institution_id: r.institution_id,
    code: r.code,
    name: r.name,
    customers: Number(r.customer_count).toLocaleString(),
    accounts: Number(r.account_count).toLocaleString(),
    settlements: Number(r.settlement_count).toLocaleString(),
    total_settled_cents: Number(r.total_settled_cents).toLocaleString(),
  }));

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Complex 5-Model Aggregation</h2>
          <p className="muted">
            <code>
              GET /api/complex?country={country}&amp;status={status}&amp;days={days}
            </code>
          </p>
        </div>
      </div>

      <form className="controls-row" onSubmit={load}>
        <label className="field">
          <span>Country</span>
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Days (1–365)</span>
          <input
            type="number"
            min="1"
            max="365"
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={state.loading}>
          {state.loading ? 'Querying...' : 'Run Query'}
        </button>
      </form>

      {state.error && <div className="alert alert-err">{state.error}</div>}
      {state.result && (
        <>
          <div className="result-meta">
            <LatencyBadge status={state.result.status} elapsedMs={state.result.elapsedMs} />
            {state.result.ok && (
              <>
                <span className="badge">{summaryRows.length} summary groups</span>
                <span className="badge">{topRows.length} top institutions</span>
              </>
            )}
          </div>
          {state.result.ok ? (
            <div className="stack">
              <div>
                <h3>Summary</h3>
                <DataTable rows={summaryRows} />
              </div>
              <div>
                <h3>Top Institutions</h3>
                <DataTable rows={topRows} />
              </div>
            </div>
          ) : (
            <pre>{JSON.stringify(state.result.data, null, 2)}</pre>
          )}
        </>
      )}
    </section>
  );
}

function CsvTab() {
  const [country, setCountry] = useState('US');
  const [limit, setLimit] = useState(100);
  const [state, setState] = useState({
    loading: false,
    headers: [],
    rows: [],
    totalLines: 0,
    bytes: 0,
    status: null,
    elapsedMs: null,
    error: null,
  });

  const safeLimit = Math.min(100000, Math.max(1, Number(limit) || 100));
  const csvUrl = `/api/report/csv?limit=${safeLimit}&country=${encodeURIComponent(country)}`;

  const preview = async (e) => {
    e.preventDefault();
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const result = await apiRequest(csvUrl);
      if (!result.ok) {
        setState({
          loading: false,
          headers: [],
          rows: [],
          totalLines: 0,
          bytes: 0,
          status: result.status,
          elapsedMs: result.elapsedMs,
          error: typeof result.data === 'string' ? result.data : JSON.stringify(result.data),
        });
        return;
      }
      const text = typeof result.data === 'string' ? result.data : '';
      const parsed = parseCsvRows(text, 25);
      const headers = parsed[0] || [];
      const bodyRows = parsed.slice(1).map((cols) => {
        const obj = {};
        headers.forEach((h, i) => {
          obj[h] = cols[i] ?? '';
        });
        return obj;
      });
      const totalLines = text.trim() ? text.trim().split(/\r?\n/).length - 1 : 0;
      setState({
        loading: false,
        headers,
        rows: bodyRows,
        totalLines,
        bytes: new Blob([text]).size,
        status: result.status,
        elapsedMs: result.elapsedMs,
        error: null,
      });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err.message }));
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>CSV Report Generator</h2>
          <p className="muted">
            <code>GET {csvUrl}</code>
          </p>
        </div>
      </div>

      <form className="controls-row" onSubmit={preview}>
        <label className="field">
          <span>Country</span>
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Limit (1–100,000)</span>
          <input
            type="number"
            min="1"
            max="100000"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={state.loading}>
          {state.loading ? 'Generating...' : 'Preview (first 25)'}
        </button>
        <a className="btn btn-ghost" href={csvUrl} download="financial_report.csv">
          Download CSV
        </a>
      </form>

      {state.error && <div className="alert alert-err">{state.error}</div>}
      {state.status !== null && !state.error && (
        <>
          <div className="result-meta">
            <LatencyBadge status={state.status} elapsedMs={state.elapsedMs} />
            <span className="badge">{state.totalLines.toLocaleString()} rows returned</span>
            <span className="badge">{(state.bytes / 1024).toFixed(1)} KB</span>
          </div>
          <DataTable rows={state.rows} />
        </>
      )}
    </section>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('simple');
  const [health, setHealth] = useState({ status: 'checking', latencyMs: null });
  const [user, setUser] = useState(null);

  const checkHealth = async () => {
    setHealth((h) => ({ ...h, status: 'checking' }));
    try {
      const res = await apiRequest('/api/hello');
      setHealth({
        status: res.ok ? 'online' : 'error',
        latencyMs: res.elapsedMs,
      });
    } catch {
      setHealth({ status: 'offline', latencyMs: null });
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <div className="brand-row">
            <h1>Larabench</h1>
            <span className="backend-pill">{META.backendLabel}</span>
          </div>
          <p className="muted">
            Backend: <code>{META.backendId}</code>
            {META.workers > 0 ? ` · Workers: ${META.workers}` : ''}
            {META.seedRows > 0 ? ` · Seed target: ${META.seedRows.toLocaleString()} rows/table` : ''}
          </p>
        </div>
        <div className="topbar-right">
          {user && (
            <span className="badge badge-neutral">
              Signed in as <strong>{user.username}</strong>
            </span>
          )}
          <button
            className={`status-btn status-${health.status}`}
            onClick={checkHealth}
            title="Click to re-check /api/hello"
          >
            <span className="dot" />
            {health.status === 'online'
              ? `API Online (${health.latencyMs.toFixed(1)} ms)`
              : health.status === 'checking'
                ? 'Checking API...'
                : 'API Offline'}
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label="Use cases">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className="main">
        {activeTab === 'hello' && <HelloTab />}
        {activeTab === 'login' && <LoginTab onAuth={setUser} />}
        {activeTab === 'simple' && <SimpleTab />}
        {activeTab === 'paginated' && <PaginatedTab />}
        {activeTab === 'complex' && <ComplexTab />}
        {activeTab === 'csv' && <CsvTab />}
      </main>
    </div>
  );
}
