import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import api from '../api.js';
import Icon from '../components/Icon.jsx';
import { PLAN_CARDS } from '../plans.js';
import { EMAIL, WHATSAPP, mailLink, whatsappLink } from '../contact.js';

function requestLink(planName, user) {
  const text = `Hello, I would like to upgrade my ReceipTap account${user?.email ? ` (${user.email})` : ''} to the ${planName} plan.`;
  if (WHATSAPP) return { href: whatsappLink(text), label: 'Request on WhatsApp' };
  if (EMAIL) return { href: mailLink(`Upgrade to ${planName}`, text), label: 'Request by email' };
  return null;
}

export default function Plans() {
  const { plan, user } = useAuth();
  const [info, setInfo] = useState(null);
  useEffect(() => {
    api.get('/businesses/plan').then((r) => setInfo(r.data)).catch(() => {});
  }, []);

  return (
    <div>
      <h1>Plans</h1>
      <p className="muted">
        You are on the <strong>{plan.label}</strong> plan.
        {info && plan.dailyPerType
          ? ` Today you have written ${info.usage.receipt} of ${plan.dailyPerType} receipt, ${info.usage.invoice} of ${plan.dailyPerType} invoice and ${info.usage.quotation} of ${plan.dailyPerType} quotation.`
          : ''}
      </p>
      <div className="plan-grid">
        {PLAN_CARDS.map((p) => {
          const current = p.key === plan.key;
          const link = !current && p.key !== 'free' ? requestLink(p.name, user) : null;
          return (
            <section key={p.key} className={`card plan-card${current ? ' is-current' : ''}`} aria-labelledby={`plan-${p.key}`}>
              <h2 id={`plan-${p.key}`}>
                {p.name} {current && <span className="badge good">Your plan</span>}
              </h2>
              <p className="muted">{p.blurb}</p>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>
                    <Icon name="check" size={16} /> {f}
                  </li>
                ))}
              </ul>
              {link && (
                <a className="btn" href={link.href} target="_blank" rel="noreferrer">
                  <Icon name={p.key === 'enterprise' ? 'mail' : 'whatsapp'} /> {p.key === 'enterprise' ? 'Contact us' : link.label}
                </a>
              )}
              {!current && p.key !== 'free' && !link && <p className="hint">Contact the ReceipTap team to switch to {p.name}.</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
