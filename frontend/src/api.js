export async function apiRequest(path, options = {}) {
  const start = performance.now();
  const response = await fetch(path, options);
  const elapsedMs = performance.now() - start;
  const contentType = response.headers.get('content-type') || '';

  let data;
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  return {
    ok: response.ok,
    status: response.status,
    elapsedMs,
    contentType,
    data,
  };
}

export function formatCents(cents, currency = 'USD') {
  const value = Number(cents || 0) / 100;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency && currency.length === 3 ? currency : 'USD',
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency || ''}`.trim();
  }
}

export function parseCsvRows(csvText, maxRows = 25) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell);
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
      if (rows.length >= maxRows + 1) break;
    } else {
      cell += ch;
    }
  }

  if (rows.length < maxRows + 1 && (cell !== '' || row.length > 0)) {
    row.push(cell);
    if (row.some((v) => v !== '')) rows.push(row);
  }

  return rows;
}
