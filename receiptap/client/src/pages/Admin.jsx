import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import api, { errorMessage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { formatDate, formatMoneyShort } from '../money.js';

const TABS = [
  ['overview', 'Overview'],
  ['users', 'Users'],
  ['messages', 'Messages'],
  ['activity', 'Activity'],
];
const PLAN_NAMES = { free: 'Free', pro: 'Pro', enterprise: 'Enterprise' };
const shortDay = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });

// Bars for one number per day. The table under it is for screen readers and anyone who wants exact figures.
function DayBars({ rows, series, label }) {
  const totals = rows.map((r) => series.reduce((n, s) => n + r[s.key], 0));
  const max = Math.max(1, ...totals);
  const W = 600;
  const H = 140;
  const slot = W / rows.length;
  const barW = Math.max(slot - 4, 2);
  return (
    <figure className="adm-chart">
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={label}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="currentColor" strokeOpacity=".3" />
        {rows.map((r, i) => {
          let y = H;
          return (
            <g key={r.day}>
              <title>{`${shortDay(r.day)}: ${totals[i]}`}</title>
              {series.map((s) => {
                const h = (r[s.key] / max) * (H - 6);
                y -= h;
                return h > 0 ? <rect key={s.key} x={i * slot + 2} y={y} width={barW} height={h} fill={s.color} rx="1.5" /> : null;
              })}
            </g>
          );
        })}
        <text x="0" y={H + 14} fontSize="11" fill="currentColor">{shortDay(rows[0].day)}</text>
        <text x={W} y={H + 14} fontSize="11" fill="currentColor" textAnchor="end">{shortDay(rows[rows.length - 1].day)}</text>
      </svg>
      {series.length > 1 && (
        <figcaption className="adm-legend">
          {series.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color }} /> {s.name}
            </span>
          ))}
        </figcaption>
      )}
      <details className="adm-data">
        <summary>Show the numbers</summary>
        <table className="table">
          <thead>
            <tr>
              <th>Day</th>
              {series.map((s) => (
                <th key={s.key} className="num">{s.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((r) => (
              <tr key={r.day}>
                <td>{shortDay(r.day)}</td>
                {series.map((s) => (
                  <td key={s.key} className="num">{r[s.key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function Overview({ goUsers }) {
  const toast = useToast();
  const [days, setDays] = useState(14);
  const [s, setS] = useState(null);
  useEffect(() => {
    let live = true;
    api
      .get('/admin/stats', { params: { days } })
      .then((r) => live && setS(r.data))
      .catch((e) => toast.error(errorMessage(e)));
    return () => {
      live = false;
    };
  }, [days, toast]);
  if (!s) return <p className="muted">Loading…</p>;
  const t = s.totals;
  const cards = [
    ['Users', t.users, `${s.signupsInRange} new in ${s.days} days`],
    ['Companies', t.companies, `${s.plans.pro} Pro, ${s.plans.enterprise} Enterprise`],
    ['Documents', t.documents, `${s.documentsByType.receipt} receipts, ${s.documentsByType.invoice} invoices, ${s.documentsByType.quotation} quotations`],
    ['Payment claims waiting', t.claimsWaiting, 'invoices customers say they paid'],
    ['Newsletter', t.subscribers, 'subscribers'],
    ['New messages', t.newMessages, 'from the contact form'],
  ];
  return (
    <>
      {t.waiting > 0 && (
        <div className="card adm-alert">
          <p>
            <strong>{t.waiting}</strong> {t.waiting === 1 ? 'person is' : 'people are'} waiting for a plan upgrade.
          </p>
          <button type="button" className="btn" onClick={goUsers}>Review requests</button>
        </div>
      )}
      <div className="adm-cards">
        {cards.map(([name, value, note]) => (
          <div className="card stat" key={name}>
            <span className="muted">{name}</span>
            <strong>{value}</strong>
            <small className="muted">{note}</small>
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Plans</h2>
        <div className="adm-plans">
          {Object.keys(PLAN_NAMES).map((k) => (
            <div key={k}>
              <strong>{s.plans[k]}</strong> {PLAN_NAMES[k]}
            </div>
          ))}
        </div>
        {Object.keys(s.documentValue).length > 0 && (
          <p className="muted">
            Value written on documents so far:{' '}
            {Object.entries(s.documentValue).map(([cur, v]) => formatMoneyShort(v, cur, 1)).join(', ')}
          </p>
        )}
      </div>
      <div className="card">
        <div className="adm-head">
          <h2>Activity</h2>
          <label className="adm-range">
            <span className="sr-only">Period</span>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={7}>Last 7 days</option>
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </label>
        </div>
        <h3>New sign-ups</h3>
        <DayBars rows={s.signupsPerDay} series={[{ key: 'count', name: 'Sign-ups', color: '#1b3350' }]} label={`Sign-ups per day, last ${s.days} days`} />
        <h3>Documents created</h3>
        <DayBars
          rows={s.documentsPerDay}
          series={[
            { key: 'receipt', name: 'Receipts', color: '#1b3350' },
            { key: 'invoice', name: 'Invoices', color: '#f03a2a' },
            { key: 'quotation', name: 'Quotations', color: '#9aa7b5' },
          ]}
          label={`Documents per day, last ${s.days} days`}
        />
      </div>
      <div className="card">
        <h2>Busiest companies, last 30 days</h2>
        {s.topCompanies.length === 0 ? (
          <p className="muted">No documents yet.</p>
        ) : (
          <ol className="adm-top">
            {s.topCompanies.map((c, i) => (
              <li key={`${c.name}-${i}`}>
                <span>{c.name}</span>
                <strong>{c.count}</strong>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}

function Users({ initialWaiting }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [plan, setPlan] = useState('');
  const [waiting, setWaiting] = useState(initialWaiting);
  const [page, setPage] = useState(1);
  const [out, setOut] = useState(null);
  const [pick, setPick] = useState({});
  const [busy, setBusy] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    return api
      .get('/admin/users', { params: { q: term, plan, waiting: waiting ? 1 : 0, page } })
      .then((r) => setOut(r.data))
      .catch((e) => toast.error(errorMessage(e)));
  }, [term, plan, waiting, page, toast]);
  useEffect(() => {
    load();
  }, [load]);

  const grant = async (u) => {
    const next = pick[u.id] || u.requestedPlan || u.plan;
    if (next === u.plan && !u.requestedPlan) return;
    setBusy(u.id);
    try {
      await api.put(`/admin/users/${u.id}/plan`, { plan: next });
      toast.success(`${u.email} is now on ${PLAN_NAMES[next]}.`);
      setPick((p) => ({ ...p, [u.id]: undefined }));
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="card">
      <div className="adm-filters">
        <input type="search" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        <select value={plan} onChange={(e) => { setPlan(e.target.value); setPage(1); }} aria-label="Filter by plan">
          <option value="">All plans</option>
          <option value="free">Free</option>
          <option value="pro">Pro</option>
          <option value="enterprise">Enterprise</option>
        </select>
        <label className="check">
          <input type="checkbox" checked={waiting} onChange={(e) => { setWaiting(e.target.checked); setPage(1); }} />
          Waiting for upgrade
        </label>
      </div>
      {!out ? (
        <p className="muted">Loading…</p>
      ) : out.users.length === 0 ? (
        <p className="muted">No users match.</p>
      ) : (
        <div className="table-wrap">
          <table className="table adm-users">
            <thead>
              <tr>
                <th>User</th>
                <th>Plan</th>
                <th className="num">Companies</th>
                <th className="num">Documents</th>
                <th>Last document</th>
                <th>Joined</th>
                <th>Change plan</th>
              </tr>
            </thead>
            <tbody>
              {out.users.map((u) => (
                <tr key={u.id}>
                  <td data-label="User">
                    <strong>{u.name || u.email}</strong>
                    {u.name && <div className="muted">{u.email}</div>}
                  </td>
                  <td data-label="Plan">
                    <span className={`badge ${u.plan === 'free' ? '' : 'good'}`}>{PLAN_NAMES[u.plan]}</span>
                    {u.requestedPlan && <div className="adm-ask">Asked for {PLAN_NAMES[u.requestedPlan]}</div>}
                  </td>
                  <td data-label="Companies" className="num">{u.companies}</td>
                  <td data-label="Documents" className="num">{u.documents}</td>
                  <td data-label="Last document">{u.lastActive ? formatDate(u.lastActive) : 'None yet'}</td>
                  <td data-label="Joined">{formatDate(u.joined)}</td>
                  <td data-label="Change plan">
                    <div className="adm-grant">
                      <select
                        aria-label={`Plan for ${u.email}`}
                        value={pick[u.id] || u.requestedPlan || u.plan}
                        onChange={(e) => setPick((p) => ({ ...p, [u.id]: e.target.value }))}
                      >
                        {Object.entries(PLAN_NAMES).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                      <button type="button" className="btn btn-small" disabled={busy === u.id} onClick={() => grant(u)}>
                        {busy === u.id ? 'Saving…' : 'Grant'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {out && out.pages > 1 && (
        <div className="pager">
          <button type="button" className="btn btn-secondary btn-small" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="muted">Page {out.page} of {out.pages}</span>
          <button type="button" className="btn btn-secondary btn-small" disabled={page >= out.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}

function Messages() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    api.get('/admin/messages').then((r) => setRows(r.data.messages)).catch((e) => toast.error(errorMessage(e)));
  }, [toast]);
  const mark = async (m) => {
    try {
      await api.put(`/admin/messages/${m.id}`, { handled: !m.handled });
      setRows((all) => all.map((x) => (x.id === m.id ? { ...x, handled: !m.handled } : x)));
      toast.success(m.handled ? 'Marked as new.' : 'Marked as handled.');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  if (!rows) return <p className="muted">Loading…</p>;
  if (!rows.length) return <div className="card"><p className="muted">No messages yet.</p></div>;
  return (
    <>
      {rows.map((m) => (
        <article className={`card adm-msg ${m.handled ? 'done' : ''}`} key={m.id}>
          <header>
            <strong>{m.name}</strong>
            <span className="muted">{formatDate(m.createdAt)}</span>
          </header>
          <p className="muted">
            <a href={`mailto:${m.email}`}>{m.email}</a>
            {m.phone && <> · {m.phone}</>}
            {m.topic && <> · {m.topic}</>}
          </p>
          <p>{m.message}</p>
          <button type="button" className="link-btn" onClick={() => mark(m)}>
            {m.handled ? 'Mark as new' : 'Mark as handled'}
          </button>
        </article>
      ))}
    </>
  );
}

function Activity() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    api.get('/admin/activity').then((r) => setRows(r.data.actions)).catch((e) => toast.error(errorMessage(e)));
  }, [toast]);
  if (!rows) return <p className="muted">Loading…</p>;
  return (
    <div className="card">
      <h2>Plan changes</h2>
      {rows.length === 0 ? (
        <p className="muted">No plan changes made from here yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="table adm-table">
            <thead>
              <tr><th>When</th><th>User</th><th>Change</th><th>By</th></tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>{formatDate(a.at)}</td>
                  <td>{a.user}</td>
                  <td>{PLAN_NAMES[a.from] || a.from} to {PLAN_NAMES[a.to] || a.to}</td>
                  <td>{a.admin}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState('overview');
  const [onlyWaiting, setOnlyWaiting] = useState(false);
  if (!user?.isAdmin) return <Navigate to="/documents" replace />;
  return (
    <div className="admin">
      <h1>Admin</h1>
      <p className="muted">Only you can see this page.</p>
      <div className="company-tabs adm-tabs" role="tablist" aria-label="Admin sections">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); if (k !== 'users') setOnlyWaiting(false); }}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview goUsers={() => { setOnlyWaiting(true); setTab('users'); }} />}
      {tab === 'users' && <Users initialWaiting={onlyWaiting} />}
      {tab === 'messages' && <Messages />}
      {tab === 'activity' && <Activity />}
    </div>
  );
}
