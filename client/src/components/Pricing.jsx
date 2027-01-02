import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import Reveal from './Reveal.jsx';
import { PLAN_CARDS } from '../plans.js';
import { PRO_PRICE, whatsappLink } from '../contact.js';

const priceFor = (p) => (p.key === 'pro' ? PRO_PRICE || 'Ask us for the price' : p.price);

export default function Pricing() {
  return (
    <section className="lp-section" id="pricing" aria-labelledby="pricing-h">
      <div className="lp-wrap">
        <Reveal as="h2" id="pricing-h">
          Start free. Upgrade when you are busy.
        </Reveal>
        <Reveal as="p" className="lp-section-lede" delay={80}>
          Every account gets the free plan. When you need more documents a day, message us and we switch your plan.
        </Reveal>
        <div className="plan-grid lp-plans">
          {PLAN_CARDS.map((p, i) => (
            <Reveal key={p.key} delay={i * 120} className={`card plan-card lp-plan${p.key === 'pro' ? ' is-featured' : ''}`}>
              <h3>
                {p.name} {p.key === 'pro' && <span className="badge good">Most chosen</span>}
              </h3>
              <p className="lp-plan-price">{priceFor(p)}</p>
              <p className="muted">{p.blurb}</p>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>
                    <Icon name="check" size={16} /> {f}
                  </li>
                ))}
              </ul>
              {p.key === 'free' && (
                <Link to="/register" className="btn">
                  <Icon name="userplus" /> Start free
                </Link>
              )}
              {p.key === 'pro' && (
                <a className="btn" href={whatsappLink('Hello, I would like to know more about the ReceipTap Pro plan.')} target="_blank" rel="noreferrer">
                  <Icon name="whatsapp" /> Ask about Pro
                </a>
              )}
              {p.key === 'enterprise' && (
                <a className="btn btn-secondary" href="#contact">
                  <Icon name="mail" /> Contact us
                </a>
              )}
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
