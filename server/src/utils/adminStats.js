// Pure helpers for the admin dashboard (no database here, so they are easy to test).
const TZ = 'Africa/Lagos';

// Who may open the admin dashboard: emails listed in ADMIN_EMAILS (comma separated). Empty means nobody.
export function adminEmails(env = process.env.ADMIN_EMAILS) {
  return String(env || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}
export const isAdminEmail = (email, env) => adminEmails(env).includes(String(email || '').trim().toLowerCase());

// "2026-12-25" for a date, as the calendar day in Lagos
export const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d));

// A row for each of the last `days` days (oldest first), zero where nothing happened.
// rows: [{ day: '2026-12-25', ...counts }]; keys: the count fields to carry (default ['count']).
export function fillDays(rows, days, now = new Date(), keys = ['count']) {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = dayKey(new Date(new Date(now).getTime() - i * 86400000));
    const row = byDay.get(day) || {};
    const item = { day };
    for (const k of keys) item[k] = Number(row[k]) || 0;
    out.push(item);
  }
  return out;
}

export const sumOf = (rows, key = 'count') => rows.reduce((n, r) => n + (Number(r[key]) || 0), 0);

// Turn plan counts from the database into one object with every plan present.
export function planSplit(rows) {
  const out = { free: 0, pro: 0, enterprise: 0 };
  for (const r of rows) if (r._id in out) out[r._id] = r.count;
  return out;
}

// Safe text for a regular expression built from what the admin typed.
export const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// CSV for downloads. A cell that starts with = + - @ would run as a formula in Excel, so it gets a leading '.
export function toCsv(rows, columns) {
  const cell = (v) => {
    let t = v instanceof Date ? v.toISOString() : v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const head = columns.map(([, label]) => cell(label)).join(',');
  const body = rows.map((r) => columns.map(([key]) => cell(r[key])).join(','));
  return [head, ...body].join('\r\n');
}

export const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
