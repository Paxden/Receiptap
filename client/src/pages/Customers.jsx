import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import api, { errorMessage } from '../api.js';
import Icon from '../components/Icon.jsx';
import { formatMoney, formatMoneyShort } from '../money.js';
import { useToast } from '../toast.jsx';

const EMPTY = { name: '', company: '', email: '', phone: '', address: '', notes: '' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function CustomerForm({ initial, onSave, onCancel, busy, error }) {
  const [f, setF] = useState({ ...EMPTY, ...initial });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  return (
    <form
      className="card form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(f);
      }}
    >
      <h2>{initial?.id ? 'Edit customer' : 'Add a customer'}</h2>
      <div className="grid">
        <label className="span-2">
          Contact person *
          <input value={f.name} onChange={set('name')} required maxLength={120} />
        </label>
        <label className="span-2">
          Business name
          <input value={f.company} onChange={set('company')} maxLength={120} />
        </label>
        <label>
          Phone
          <input value={f.phone} onChange={set('phone')} maxLength={40} inputMode="tel" />
        </label>
        <label>
          Email
          <input type="email" value={f.email} onChange={set('email')} maxLength={120} />
        </label>
        <label className="span-2">
          Address
          <input value={f.address} onChange={set('address')} maxLength={200} />
        </label>
        <label className="span-2">
          Notes (only you see these)
          <textarea rows={2} value={f.notes} onChange={set('notes')} maxLength={300} />
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn" disabled={busy}><Icon name="save" /> {busy ? 'Please wait…' : 'Save customer'}</button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}><Icon name="close" /> Cancel</button>
      </div>
    </form>
  );
}

// What one customer has paid and been billed, for all time or one year or month.
function Summary({ id }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(0);
  const [month, setMonth] = useState(0);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    let live = true;
    const qs = year ? `?year=${year}${month ? `&month=${month}` : ''}` : '';
    api
      .get(`/customers/${id}/summary${qs}`)
      .then((r) => live && (setData(r.data), setFailed('')))
      .catch((err) => live && setFailed(errorMessage(err)));
    return () => {
      live = false;
    };
  }, [id, year, month]);

  const years = [thisYear, thisYear - 1, thisYear - 2, thisYear - 3];
  const cur = data?.currency || 'NGN';
  const money = (n) => (
    <strong title={formatMoney(n, cur)}>{formatMoneyShort(n, cur, 1e9)}</strong>
  );
  return (
    <div className="cust-summary">
      <div className="cust-filters">
        <label>
          Year
          <select
            value={year}
            onChange={(e) => {
              setYear(Number(e.target.value));
              if (!Number(e.target.value)) setMonth(0);
            }}
          >
            <option value={0}>All time</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          Month
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} disabled={!year}>
            <option value={0}>All months</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      {failed && <p className="error" role="alert">{failed}</p>}
      {data && (
        <div className="cust-stats">
          <div>
            <span className="muted">Payments received</span>
            {money(data.receipts.total)}
            <span className="muted">{data.receipts.count} receipt{data.receipts.count === 1 ? '' : 's'}</span>
          </div>
          <div>
            <span className="muted">Invoices issued</span>
            {money(data.invoices.total)}
            <span className="muted">{data.invoices.count} invoice{data.invoices.count === 1 ? '' : 's'}</span>
          </div>
          <div>
            <span className="muted">Quotations</span>
            {money(data.quotations.total)}
            <span className="muted">{data.quotations.count} quotation{data.quotations.count === 1 ? '' : 's'}</span>
          </div>
        </div>
      )}
      <p className="hint">Only documents written for this saved customer are counted. Void documents are left out.</p>
    </div>
  );
}

function CustomerList() {
  const { business } = useAuth();
  const toast = useToast();
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState('');
  const [editing, setEditing] = useState(null); // null, {} for new, or a customer
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api
      .get('/customers', { params: { q } })
      .then((r) => setList(r.data.customers))
      .catch((err) => toast.error(errorMessage(err)));
  }, [q, toast]);

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q, business.id]);

  async function save(f) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (editing?.id) await api.put(`/customers/${editing.id}`, f);
      else await api.post('/customers', f);
      toast.success(editing?.id ? 'Customer saved.' : 'Customer added.');
      setEditing(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(c) {
    if (!window.confirm(`Delete ${c.name}? Their documents stay as they are.`)) return;
    try {
      await api.delete(`/customers/${c.id}`);
      toast.success('Customer deleted.');
      setOpen('');
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  if (editing) {
    return (
      <div className="narrow">
        <CustomerForm initial={editing} onSave={save} onCancel={() => { setEditing(null); setError(''); }} busy={busy} error={error} />
      </div>
    );
  }

  return (
    <div className="narrow">
      <div className="page-head">
        <h1>Customers</h1>
        <button type="button" className="btn" onClick={() => setEditing({})}>
          <Icon name="plus" /> Add customer
        </button>
      </div>
      <p className="muted">Saved customers fill in the details when you write a document for {business.businessName}.</p>
      <div className="search-box">
        <Icon name="search" className="search-icon" />
        <input className="search" placeholder="Search by name, business, phone or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
      </div>
      {list === null && <p className="muted">Loading…</p>}
      {list && list.length === 0 && (
        <div className="card empty">
          <p>{q ? 'No customer matches that search.' : 'No saved customers yet. Add one here, or tick "Save this customer" when you write a document.'}</p>
        </div>
      )}
      <ul className="cust-list">
        {(list || []).map((c) => (
          <li key={c.id} className={`card cust${open === c.id ? ' is-open' : ''}`}>
            <button type="button" className="cust-head" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? '' : c.id)}>
              <span className="cust-avatar" aria-hidden="true">{c.name.charAt(0).toUpperCase()}</span>
              <span className="cust-who">
                <strong>{c.name}</strong>
                <span className="muted">{[c.company, c.phone].filter(Boolean).join(' · ') || 'No other details'}</span>
              </span>
              <Icon name="chevron" size={16} />
            </button>
            {open === c.id && (
              <div className="cust-body">
                <dl className="cust-details">
                  {c.email && (<><dt>Email</dt><dd>{c.email}</dd></>)}
                  {c.phone && (<><dt>Phone</dt><dd>{c.phone}</dd></>)}
                  {c.address && (<><dt>Address</dt><dd>{c.address}</dd></>)}
                  {c.notes && (<><dt>Notes</dt><dd>{c.notes}</dd></>)}
                </dl>
                <Summary id={c.id} />
                <div className="actions">
                  <Link className="btn btn-secondary" to="/documents/new">
                    <Icon name="plus" /> New document
                  </Link>
                  <button type="button" className="btn btn-secondary" onClick={() => setEditing(c)}>
                    <Icon name="edit" /> Edit
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => remove(c)}>
                    <Icon name="trash" /> Delete
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Saved customers are a Pro feature: Free accounts see what it does and how to get it.
export default function Customers() {
  const { plan } = useAuth();
  if (plan.customers) return <CustomerList />;
  return (
    <div className="narrow">
      <h1>Customers</h1>
      <section className="card needs-company">
        <Icon name="users" size={28} />
        <h2>Customer management comes with Pro</h2>
        <p className="muted">
          Save your customers once, fill in documents in one tap, and see everything each customer has paid or been quoted.
        </p>
        <Link className="btn" to="/plans">
          <Icon name="arrow" /> See plans
        </Link>
      </section>
    </div>
  );
}
