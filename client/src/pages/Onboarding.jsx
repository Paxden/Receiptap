import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import api, { errorMessage } from '../api.js';
import BusinessForm from '../components/BusinessForm.jsx';
import Icon from '../components/Icon.jsx';
import PoweredBy from '../components/PoweredBy.jsx';
import { useToast } from '../toast.jsx';

// Shown right after sign-up (and any time an account has no company): nothing else opens until one exists.
// After saving, offer another company or finish.
export default function Onboarding({ onDone, onSkip }) {
  const { user, businesses, addBusiness, logout, plan } = useAuth();
  const canAddMore = businesses.length < plan.companies;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(businesses.length === 0);
  const [round, setRound] = useState(0);

  async function submit(fd) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/businesses', fd);
      addBusiness(data.business);
      toast.success(`${data.business.businessName} is ready.`);
      setAdding(false);
      setRound((r) => r + 1);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-labelledby="onboard-title">
      <div className="onboard-card">
        {adding ? (
          <>
            <h1 id="onboard-title">{businesses.length === 0 ? `Welcome${user ? `, ${user.name.split(' ')[0]}` : ''}. Add your company` : 'Add another company'}</h1>
            <p className="muted">
              Its name, logo and signature print on every document. Your plan decides how many companies you can add.
            </p>
            <BusinessForm key={round} onSubmit={submit} busy={busy} error={error} submitLabel="Save company" tabbed />
            {businesses.length > 0 && (
              <button type="button" className="link-btn" onClick={() => setAdding(false)}>
                Cancel
              </button>
            )}
            {businesses.length === 0 && (
              <div className="actions">
                <button type="button" className="link-btn" onClick={onSkip}>
                  Skip for now
                </button>
                <button type="button" className="link-btn" onClick={logout}>
                  Sign out
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <h1 id="onboard-title">Your companies</h1>
            <ul className="company-list">
              {businesses.map((b) => (
                <li key={b.id}>
                  <Icon name="check" size={18} /> {b.businessName}
                </li>
              ))}
            </ul>
            <p className="muted">
              {canAddMore
                ? 'Do you run another company? Add it now and switch between them any time from the top bar.'
                : 'Your plan includes one company. Several companies come with the Enterprise plan.'}
            </p>
            <div className="actions">
              {canAddMore && (
                <button type="button" className="btn btn-secondary" onClick={() => setAdding(true)}>
                  <Icon name="plus" /> Add another company
                </button>
              )}
              <button type="button" className="btn" onClick={onDone}>
                Start writing documents
              </button>
            </div>
          </>
        )}
        <PoweredBy className="page-powered" />
      </div>
    </div>
  );
}
