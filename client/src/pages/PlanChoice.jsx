import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { errorMessage } from '../api.js';
import Icon from '../components/Icon.jsx';
import { PLAN_CARDS } from '../plans.js';
import { EMAIL, WHATSAPP, mailLink, whatsappLink } from '../contact.js';

// Shown right after sign-up. Free starts straight away. Pro and Enterprise are requested here
// (the choice is saved, and a WhatsApp or email message opens) and switched on by hand, so the
// account keeps working on Free until then.
function requestHref(planName, user) {
  const text = `Hello, I just created my ReceipTap account (${user?.email || ''}) and would like the ${planName} plan.`;
  if (WHATSAPP) return whatsappLink(text);
  if (EMAIL) return mailLink(`${planName} plan`, text);
  return null;
}

export default function PlanChoice({ onDone }) {
  const { user, choosePlan } = useAuth();
  const [picked, setPicked] = useState('free');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const card = PLAN_CARDS.find((p) => p.key === picked);

  async function next() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await choosePlan(picked);
      if (picked !== 'free') {
        const href = requestHref(card.name, user);
        if (href) window.open(href, '_blank', 'noopener');
      }
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-labelledby="plan-choice-title">
      <div className="onboard-card plan-choice">
        <h1 id="plan-choice-title">Choose your plan</h1>
        <p className="muted">You can change it any time from Plans. Start on Free and move up when you need to.</p>
        <div className="plan-options" role="radiogroup" aria-label="Plan">
          {PLAN_CARDS.map((p) => (
            <label key={p.key} className={`plan-option${picked === p.key ? ' on' : ''}`}>
              <input type="radio" name="plan" value={p.key} checked={picked === p.key} onChange={() => setPicked(p.key)} />
              <span className="plan-option-head">
                <strong>{p.name}</strong>
                <span>{p.key === 'pro' ? '' : p.price}</span>
              </span>
              <span className="muted">{p.blurb}</span>
              <ul>
                {p.features.slice(0, 4).map((f) => (
                  <li key={f}>
                    <Icon name="check" size={16} /> {f}
                  </li>
                ))}
              </ul>
            </label>
          ))}
        </div>
        {picked !== 'free' && (
          <p className="hint">
            Pay {card.name} by bank transfer and we switch it on by hand. Until then your account works on Free. Tapping
            Continue opens a message to us.
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-block" onClick={next} disabled={busy}>
          {busy ? 'Please wait…' : picked === 'free' ? 'Continue with Free' : `Request ${card.name} and continue`} <Icon name="arrow" />
        </button>
        <button type="button" className="link-btn" onClick={onDone} disabled={busy}>
          Skip for now
        </button>
      </div>
    </div>
  );
}
