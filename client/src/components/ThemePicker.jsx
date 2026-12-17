import { Link } from 'react-router-dom';
import { ENTERPRISE_THEMES, THEMES } from '../docTypes.js';
import ThemeThumb from './ThemeThumb.jsx';
import Icon from './Icon.jsx';

// Radio cards. Controlled: value is the theme key, onChange gets the new key.
// `allowed` lists the themes the plan includes (leave it out to allow all); the rest show a lock.
export default function ThemePicker({ value, onChange, name = 'theme', allowed }) {
  const locked = (key) => Boolean(allowed) && !allowed.includes(key);
  const anyLocked = THEMES.some((t) => locked(t.key));
  return (
    <div className="theme-picker" role="radiogroup" aria-label="Document style">
      {THEMES.map((t) => (
        <label key={t.key} className={`theme-card${value === t.key ? ' is-on' : ''}${locked(t.key) ? ' is-locked' : ''}`}>
          <input type="radio" name={name} value={t.key} checked={value === t.key} disabled={locked(t.key)} onChange={() => onChange(t.key)} />
          <ThemeThumb theme={t.key} />
          <strong>
            {t.name} {locked(t.key) && <span className="badge"><Icon name="lock" size={12} /> {ENTERPRISE_THEMES.includes(t.key) ? 'Enterprise' : 'Pro'}</span>}
          </strong>
          <span className="muted">{t.blurb}</span>
        </label>
      ))}
      {anyLocked && (
        <p className="hint theme-upsell">
          Modern and Minimal come with Pro. Banner and Side panel come with Enterprise. <Link to="/plans">See plans</Link>
        </p>
      )}
    </div>
  );
}
