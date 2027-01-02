import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import api, { errorMessage } from '../api.js';
import BusinessForm from '../components/BusinessForm.jsx';
import PoweredBy from '../components/PoweredBy.jsx';
import { useToast } from '../toast.jsx';
import Icon from '../components/Icon.jsx';

// First-time company setup, in steps. Every step has "Save and continue" and "Skip".
// The first save creates the company (number prefixes come from its name); later steps update it.
// Anything skipped can be filled in later under Settings.
export default function Onboarding({ onDone, onSkip }) {
  const { user, business, addBusiness, updateBusiness, logout } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('company');
  const [version, setVersion] = useState(0);

  async function submit(fd) {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      if (business) {
        const { data } = await api.put(`/businesses/${business.id}`, fd);
        updateBusiness(data.business);
      } else {
        const { data } = await api.post('/businesses', fd);
        addBusiness(data.business);
      }
      setVersion((v) => v + 1); // reload the form with what was saved
      toast.success('Saved.');
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-labelledby="onboard-title">
      <div className="onboard-card">
        <h1 id="onboard-title">{`Set up your company${user ? `, ${user.name.split(' ')[0]}` : ''}`}</h1>
        <p className="muted">
          These details print on your documents. Save each step or skip it. Skipped steps can be done later in Settings.
        </p>
        <BusinessForm
          key={`${business?.id || 'new'}-${version}`}
          initial={business || {}}
          onSubmit={submit}
          busy={busy}
          error={error}
          submitLabel="Save and finish"
          tabbed
          editing
          skippable
          autoPrefix
          tab={tab}
          onTab={setTab}
          onFinish={onDone}
        />
        <div className="actions">
          <button type="button" className="link-btn" onClick={business ? onDone : onSkip}>
            {business ? 'Finish later' : 'Skip setup for now'}
          </button>
          {!business && (
            <button type="button" className="link-btn" onClick={logout}>
              <Icon name="logout" size={16} /> Sign out
            </button>
          )}
        </div>
        <PoweredBy className="page-powered" />
      </div>
    </div>
  );
}
