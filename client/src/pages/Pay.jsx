import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api, { errorMessage } from '../api.js';
import Icon from '../components/Icon.jsx';
import Logo from '../components/Logo.jsx';
import { PAYMENT_METHODS } from '../paymentMethods.js';
import { formatDate, formatMoney } from '../money.js';

// Public page the customer opens from the invoice link: see what to pay, then tap "I have paid".
// There is no payment gateway yet: the business is told, checks its own account and confirms.
export default function Pay() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [f, setF] = useState({ method: 'Bank Transfer', name: '', reference: '', note: '' });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    api
      .get(`/public/pay/${token}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(errorMessage(err)));
  }, [token]);

  async function claim(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.post(`/public/pay/${token}/claim`, f);
      setDone(res.data.message);
      setData((d) => ({ ...d, status: 'claimed' }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const money = (n) => formatMoney(n, data.currency);
  const bank = data?.bank;
  const hasBank = Boolean(bank && (bank.bankName || bank.accountNumber || bank.accountName));

  async function copyAccount() {
    try {
      await navigator.clipboard.writeText(bank.accountNumber);
    } catch {
      /* the number is on screen to copy by hand */
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Logo tone="light" />
        </div>
      </header>
      <main className="container narrow-page" id="main">
        {!data && !error && <p className="muted center">Loading…</p>}
        {!data && error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {data && (
          <section className="card">
            <h1>Invoice from {data.businessName}</h1>
            <p className="muted">
              {data.receiptNumber} · {formatDate(data.date)}
              {data.dueDate ? ` · due ${formatDate(data.dueDate)}` : ''}
            </p>

            <ul className="pay-items">
              {data.items.map((it, i) => (
                <li key={i}>
                  <span>
                    {it.description} <span className="muted">x {it.unit ? `${it.quantity} ${it.unit}` : it.quantity}</span>
                  </span>
                  <span>{money(it.quantity * it.unitPrice)}</span>
                </li>
              ))}
            </ul>
            <div className="pay-total">
              <span>Amount due</span>
              <strong>{money(data.total)}</strong>
            </div>

            {data.status === 'void' && (
              <p className="error" role="alert">
                This invoice has been cancelled. You do not need to pay it.
              </p>
            )}
            {data.status === 'paid' && (
              <div className="success" role="status">
                <p>
                  <Icon name="check" /> This invoice is paid. Thank you!
                </p>
              </div>
            )}
            {data.status === 'claimed' && (
              <div className="success" role="status">
                <p>
                  <Icon name="check" /> {done || `You told ${data.businessName} you have paid. They will confirm soon.`}
                </p>
              </div>
            )}

            {data.status === 'unpaid' && (
              <>
                <h2 className="sign-title">How to pay</h2>
                {hasBank ? (
                  <div className="pay-bank">
                    <dl>
                      {bank.bankName && (<><dt>Bank</dt><dd>{bank.bankName}</dd></>)}
                      {bank.accountNumber && (<><dt>Account number</dt><dd>{bank.accountNumber}</dd></>)}
                      {bank.accountName && (<><dt>Account name</dt><dd>{bank.accountName}</dd></>)}
                    </dl>
                    {bank.accountNumber && (
                      <button type="button" className="btn btn-secondary" onClick={copyAccount}>
                        <Icon name="copy" /> Copy account number
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="hint">Ask {data.businessName} how to pay, then come back and tap the button below.</p>
                )}

                {!form ? (
                  <button type="button" className="btn pay-big" onClick={() => setForm(true)}>
                    <Icon name="check" /> I have paid
                  </button>
                ) : (
                  <form className="pay-form" onSubmit={claim}>
                    <h2 className="sign-title">Tell {data.businessName} about your payment</h2>
                    <label>
                      How did you pay?
                      <select value={f.method} onChange={set('method')}>
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Your name on the payment (optional)
                      <input value={f.name} onChange={set('name')} maxLength={120} autoComplete="name" />
                    </label>
                    <label>
                      Reference or last digits (optional)
                      <input value={f.reference} onChange={set('reference')} maxLength={80} />
                    </label>
                    <label>
                      Note (optional)
                      <input value={f.note} onChange={set('note')} maxLength={300} />
                    </label>
                    <button type="submit" className="btn pay-big" disabled={busy}>
                      <Icon name="send" /> {busy ? 'Sending…' : 'Confirm I have paid'}
                    </button>
                    <button type="button" className="link-btn" onClick={() => setForm(false)}>
                      <Icon name="close" /> Cancel
                    </button>
                  </form>
                )}
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
                <p className="hint">Only tap this once you have really paid. {data.businessName} checks their account before confirming.</p>
              </>
            )}
            {data.pdfUrl && (
              <p>
                <a href={`${api.defaults.baseURL?.replace(/\/api$/, '') || ''}${data.pdfUrl}`} target="_blank" rel="noopener noreferrer">
                  View the invoice PDF
                </a>
              </p>
            )}
          </section>
        )}
      </main>
    </>
  );
}
