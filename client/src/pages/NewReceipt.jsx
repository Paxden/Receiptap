import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import Icon from '../components/Icon.jsx';
import ReceiptForm from '../components/ReceiptForm.jsx';
import api, { errorMessage } from '../api.js';
import { DOC_TYPES, DOC_TYPE_KEYS } from '../docTypes.js';

// Step 1: pick receipt or invoice (?type=...). Step 2: the form for that type.
export default function NewDocument() {
  const { business, businesses, switchBusiness } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // saved customers, and what today's allowance on the plan looks like
  const [customers, setCustomers] = useState(null);
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let live = true;
    api
      .get('/businesses/plan')
      .then((r) => {
        if (!live) return;
        setInfo(r.data);
        // saved customers are a Pro feature; on Free the controls stay hidden
        if (r.data.plan.customers) api.get('/customers').then((c) => live && setCustomers(c.data.customers)).catch(() => live && setCustomers([]));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [business.id]);
  const limit = info?.plan.dailyPerType || 0;
  const usedUp = (key) => Boolean(limit) && (info?.usage[key] || 0) >= limit;
  const type = DOC_TYPES[params.get('type')] ? params.get('type') : null;
  // step 1 (only with several companies): which company is this document from?
  const chosen = businesses.length < 2 || params.get('company') === business.id;
  const companyQuery = businesses.length > 1 ? `company=${business.id}&` : '';

  async function submit(payload) {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/receipts', payload);
      navigate(`/receipts/${data.receipt._id}`, {
        state: { flash: `${DOC_TYPES[type].label} created. ${DOC_TYPES[type].sent}` },
      });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  if (!chosen) {
    return (
      <div className="card narrow">
        <h1>Which company is this for?</h1>
        <p className="muted">The document uses that company's name, logo, signature and numbering.</p>
        <div className="type-grid">
          {businesses.map((b) => (
            <button
              key={b.id}
              type="button"
              className="type-card"
              onClick={() => {
                switchBusiness(b.id);
                navigate(`/documents/new?company=${b.id}`);
              }}
            >
              {b.logoDataUrl ? <img src={b.logoDataUrl} alt="" className="company-logo" width="40" height="40" loading="lazy" decoding="async" /> : <Icon name="receipt" size={28} />}
              <strong>{b.businessName}</strong>
              {(b.ownerName || b.city) && <span>{b.ownerName || b.city}</span>}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (!type) {
    return (
      <div className="card narrow">
        <h1>What do you want to write for {business.businessName}?</h1>
        <p className="muted">Pick one. You can write the others any time.</p>
        <div className="type-grid">
          {DOC_TYPE_KEYS.map((key) => (
            <Link key={key} to={`/documents/new?${companyQuery}type=${key}`} className="type-card">
              <Icon name={DOC_TYPES[key].icon} size={28} />
              <strong>{DOC_TYPES[key].label}</strong>
              <span>{usedUp(key) ? `Today's free ${DOC_TYPES[key].noun} is used. Upgrade for unlimited.` : DOC_TYPES[key].blurb}</span>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  if (usedUp(type)) {
    return (
      <>
        <Link to={`/documents/new?${companyQuery.replace(/&$/, '')}`} className="muted back-link">
          <Icon name="back" /> Choose a different document
        </Link>
        <div className="card narrow">
          <h1>That’s today’s free {DOC_TYPES[type].noun}</h1>
          <p>
            The Free plan includes {limit} {DOC_TYPES[type].noun} a day. The count starts again at midnight, Lagos time.
            With Pro you can write as many as you need and choose from every document style.
          </p>
          <div className="actions">
            <Link className="btn" to="/plans">
              <Icon name="arrow" /> See plans
            </Link>
            <Link className="btn btn-secondary" to={`/documents/new?${companyQuery.replace(/&$/, '')}`}>
              <Icon name="receipt" /> Write a different document
            </Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Link to={`/documents/new?${companyQuery.replace(/&$/, '')}`} className="muted back-link">
        <Icon name="back" /> Choose a different document
      </Link>
      {limit > 0 && (
        <p className="notice">
          Free plan: {info.usage[type] || 0} of {limit} {DOC_TYPES[type].noun} used today. <Link to="/plans">Upgrade</Link> for unlimited.
        </p>
      )}
      <ReceiptForm
        key={type}
        docType={type}
        customers={customers}
        itemMode={business.itemMode}
        currency={business.currency}
        heading={`New ${DOC_TYPES[type].noun}`}
        onSubmit={submit}
        busy={busy}
        error={error}
        submitLabel={`Create ${DOC_TYPES[type].noun}`}
      />
    </>
  );
}
