import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import api from '../api.js';
import Icon from '../components/Icon.jsx';

// Where "Request upgrade" goes. Set VITE_CONTACT_WHATSAPP (digits with country code) and/or VITE_CONTACT_EMAIL.
const WHATSAPP = String(import.meta.env.VITE_CONTACT_WHATSAPP || '').replace(/\D/g, '');
const EMAIL = String(import.meta.env.VITE_CONTACT_EMAIL || '').trim();

const PLAN_CARDS = [
  {
    key: 'free',
    name: 'Free',
    blurb: 'To get started.',
    features: ['1 receipt, 1 invoice and 1 quotation a day', 'Classic document style', 'One company', 'Saved customers', 'PDF and WhatsApp sharing'],
  },
  {
    key: 'pro',
    name: 'Pro',
    blurb: 'For businesses that write documents all day.',
    features: ['Everything in Free', 'Unlimited receipts, invoices and quotations', 'Choose from every document style'],
  },
  {
    key: 'enterprise',
    name: 'Enterprise',
    blurb: 'For several companies and teams.',
    features: ['Everything in Pro', 'Several companies in one account', 'Team members (coming soon)', 'No "Powered by" line on your documents'],
  },
];

function requestLink(planName, user) {
  const text = `Hello, I would like to upgrade my ReceipTap account${user?.email ? ` (${user.email})` : ''} to the ${planName} plan.`;
  if (WHATSAPP) return { href: `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`, label: 'Request on WhatsApp' };
  if (EMAIL) return { href: `mailto:${EMAIL}?subject=${encodeURIComponent(`Upgrade to ${planName}`)}&body=${encodeURIComponent(text)}`, label: 'Request by email' };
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
                  {p.key === 'enterprise' ? 'Contact us' : link.label}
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
