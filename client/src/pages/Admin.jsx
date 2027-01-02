import useDialogFocus from '../useDialogFocus.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Logo from '../components/Logo.jsx';
import api, { errorMessage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { formatDate, formatMoneyShort } from '../money.js';

const PLAN_NAMES = { free: 'Free', pro: 'Pro', enterprise: 'Enterprise' };
// Saves a CSV the server builds (the request carries the sign-in header, so a plain link would not work).
async function download(what, toast) {
  try {
    const r = await api.get(`/admin/export/${what}`, { responseType: 'blob' });
    const url = URL.createObjectURL(r.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `receiptap-${what}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Download started.');
  } catch (e) {
    toast.error(errorMessage(e));
  }
}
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
    ['Active users', s.active.days30, `${s.active.days7} in the last 7 days, ${s.active.rate30}% of all users`],
    ['Invoices paid', `${s.invoices.paidRate}%`, `${s.invoices.paid} of ${s.invoices.total} invoices turned into receipts`],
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
          <button type="button" className="btn" onClick={goUsers}><Icon name="arrow" /> Review requests</button>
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
        <h2>From sign-up to paying</h2>
        <ol className="adm-funnel">
          {[
            ['Signed up', s.funnel.signedUp],
            ['Picked a plan', s.funnel.chose],
            ['Created a company', s.funnel.withCompany],
            ['Made a document', s.funnel.withDocs],
            ['Asked for Pro or Enterprise', s.funnel.requested],
            ['On a paid plan', s.funnel.paidPlans],
          ].map(([label, n]) => (
            <li key={label}>
              <span>{label}</span>
              <span className="adm-meter" aria-hidden="true">
                <i style={{ width: `${s.funnel.signedUp ? Math.max((n / s.funnel.signedUp) * 100, n ? 2 : 0) : 0}%` }} />
              </span>
              <strong>{n}</strong>
            </li>
          ))}
        </ol>
        <p className="muted">
          {s.paidShare}% of users are on a paid plan. On average each user has {s.perUser.companies} companies and {s.perUser.documents} documents.
        </p>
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
        <DayBars rows={s.signupsPerDay} series={[{ key: 'count', name: 'Sign-ups', color: 'var(--navy)' }]} label={`Sign-ups per day, last ${s.days} days`} />
        <h3>Documents created</h3>
        <DayBars
          rows={s.documentsPerDay}
          series={[
            { key: 'receipt', name: 'Receipts', color: 'var(--navy)' },
            { key: 'invoice', name: 'Invoices', color: 'var(--red)' },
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

  const suspend = async (u) => {
    const next = !u.suspended;
    if (next && !window.confirm(`Suspend ${u.email}? They will be signed out and cannot sign in until you reactivate them.`)) return;
    setBusy(u.id);
    try {
      await api.put(`/admin/users/${u.id}/status`, { disabled: next });
      toast.success(next ? `${u.email} is suspended.` : `${u.email} can sign in again.`);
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
        <button type="button" className="link-btn" onClick={() => download('users', toast)}><Icon name="download" /> Download list</button>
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
                    {u.suspended && <span className="badge bad">Suspended</span>}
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
                        <Icon name="check" /> {busy === u.id ? 'Saving…' : 'Grant'}
                      </button>
                      <button type="button" className="link-btn link-small" disabled={busy === u.id} onClick={() => suspend(u)}>
                        <Icon name={u.suspended ? 'play' : 'pause'} size={16} /> {u.suspended ? 'Reactivate' : 'Suspend'}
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
          <button type="button" className="btn btn-secondary btn-small" disabled={page <= 1} onClick={() => setPage(page - 1)}><Icon name="prev" size={16} /> Previous</button>
          <span className="muted">Page {out.page} of {out.pages}</span>
          <button type="button" className="btn btn-secondary btn-small" disabled={page >= out.pages} onClick={() => setPage(page + 1)}>Next <Icon name="next" size={16} /></button>
        </div>
      )}
    </div>
  );
}

function Companies() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [out, setOut] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    api
      .get('/admin/companies', { params: { q: term, page } })
      .then((r) => setOut(r.data))
      .catch((e) => toast.error(errorMessage(e)));
  }, [term, page, toast]);
  return (
    <div className="card">
      <div className="adm-filters adm-one">
        <input type="search" placeholder="Search company name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search companies" />
      </div>
      {!out ? (
        <p className="muted">Loading…</p>
      ) : out.companies.length === 0 ? (
        <p className="muted">No companies match.</p>
      ) : (
        <div className="table-wrap">
          <table className="table adm-users">
            <thead>
              <tr>
                <th>Company</th>
                <th>Owner</th>
                <th>Plan</th>
                <th className="num">Documents</th>
                <th>Last document</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {out.companies.map((c) => (
                <tr key={c.id}>
                  <td data-label="Company">
                    <strong>{c.name}</strong>
                    {c.phone && <div className="muted">{c.phone}</div>}
                  </td>
                  <td data-label="Owner">{c.ownerEmail}{c.suspended && <span className="badge bad">Suspended</span>}</td>
                  <td data-label="Plan"><span className={`badge ${c.plan === 'free' ? '' : 'good'}`}>{PLAN_NAMES[c.plan]}</span></td>
                  <td data-label="Documents" className="num">{c.documents}</td>
                  <td data-label="Last document">{c.lastDocument ? formatDate(c.lastDocument) : 'None yet'}</td>
                  <td data-label="Created">{formatDate(c.created)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {out && out.pages > 1 && (
        <div className="pager">
          <button type="button" className="btn btn-secondary btn-small" disabled={page <= 1} onClick={() => setPage(page - 1)}><Icon name="prev" size={16} /> Previous</button>
          <span className="muted">Page {out.page} of {out.pages}</span>
          <button type="button" className="btn btn-secondary btn-small" disabled={page >= out.pages} onClick={() => setPage(page + 1)}>Next <Icon name="next" size={16} /></button>
        </div>
      )}
    </div>
  );
}

function Subscribers() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    api.get('/admin/subscribers').then((r) => setRows(r.data.subscribers)).catch((e) => toast.error(errorMessage(e)));
  }, [toast]);
  if (!rows) return <p className="muted">Loading…</p>;
  return (
    <div className="card">
      <div className="adm-head">
        <h2>Newsletter sign-ups</h2>
        <button type="button" className="btn btn-secondary btn-small" onClick={() => download('subscribers', toast)}><Icon name="download" /> Download all</button>
      </div>
      {rows.length === 0 ? (
        <p className="muted">Nobody has signed up yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="table adm-table">
            <thead>
              <tr><th>Email</th><th>From</th><th>Joined</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}><td>{r.email}</td><td>{r.source}</td><td>{formatDate(r.joined)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted">Showing the latest 200. The download has everyone.</p>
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
            <Icon name="check" size={16} /> {m.handled ? 'Mark as new' : 'Mark as handled'}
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
      <h2>Plan and account changes</h2>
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

const SECTIONS = [
  ['overview', 'Overview', 'chart'],
  ['users', 'Users', 'users'],
  ['companies', 'Companies', 'building'],
  ['subscribers', 'Newsletter', 'mail'],
  ['messages', 'Messages', 'chat'],
  ['activity', 'Activity', 'clock'],
];

// Own layout: a sidebar on computers, and on phones a menu bar at the top that opens the same list as a drawer.
export default function Admin() {
  const { user, logout } = useAuth();
  const { tab = 'overview' } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuBtn = useRef(null);
  const drawer = useRef(null);
  useDialogFocus(drawer, open && window.matchMedia('(max-width: 819px)').matches);
  const current = SECTIONS.find(([k]) => k === tab);

  // close the drawer after choosing, and on Escape (focus goes back to the button)
  useEffect(() => setOpen(false), [tab]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        menuBtn.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (!user?.isAdmin) return <Navigate to="/documents" replace />;
  if (!current) return <Navigate to="/admin" replace />;

  return (
    <div className="adm-app">
      <a className="skip-link" href="#admin-main">Skip to content</a>
      <header className="adm-bar">
        <button ref={menuBtn} type="button" className="icon-btn" aria-label="Open menu" aria-expanded={open} aria-controls="adm-side" onClick={() => setOpen(true)}>
          <Icon name="menu" />
        </button>
        <strong>{current[1]}</strong>
        <Link to="/documents" className="link-btn link-small">Back to app</Link>
      </header>
      {open && <div className="adm-scrim" role="presentation" onClick={() => setOpen(false)} />}
      <aside id="adm-side" ref={drawer} className={`adm-side${open ? ' open' : ''}`} aria-label="Admin">
        <div className="adm-side-head">
          <Logo tone="light" size={26} />
          <button type="button" className="icon-btn adm-close" aria-label="Close menu" onClick={() => setOpen(false)}>
            <Icon name="close" />
          </button>
        </div>
        <nav className="adm-nav">
          {SECTIONS.map(([k, label, icon]) => (
            <NavLink key={k} to={k === 'overview' ? '/admin' : `/admin/${k}`} end className={({ isActive }) => (isActive ? 'on' : '')}>
              <Icon name={icon} size={20} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="adm-side-foot">
          <Link to="/documents">
            <Icon name="back" size={20} /> Back to app
          </Link>
          <button type="button" onClick={logout}>
            <Icon name="logout" size={20} /> Sign out
          </button>
          <small>{user.email}</small>
        </div>
      </aside>
      <main className="adm-main" id="admin-main">
        <h1 className="adm-title">{current[1]}</h1>
        {tab === 'overview' && <Overview goUsers={() => navigate('/admin/users?waiting=1')} />}
        {tab === 'users' && <Users key={search.get('waiting') || ''} initialWaiting={search.get('waiting') === '1'} />}
        {tab === 'companies' && <Companies />}
        {tab === 'subscribers' && <Subscribers />}
        {tab === 'messages' && <Messages />}
        {tab === 'activity' && <Activity />}
      </main>
    </div>
  );
}
