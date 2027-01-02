import { useEffect, useRef, useState } from 'react';
import useDialogFocus from '../useDialogFocus.js';
import Icon from './Icon.jsx';

// Centred card over a dimmed page: soft tinted top with a receipt-and-check picture, a title,
// one short line, a dark main button and a small quiet link underneath.
function Picture() {
  return (
    <svg viewBox="0 0 160 120" width="150" height="112" aria-hidden="true" focusable="false">
      <ellipse cx="80" cy="108" rx="48" ry="6" fill="var(--navy)" opacity="0.08" />
      <g transform="rotate(-6 80 56)">
        <path
          d="M46 12h68a4 4 0 0 1 4 4v82l-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5-8-5-4 3V16a4 4 0 0 1 4-4z"
          fill="var(--paper)"
          stroke="var(--navy)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M60 36h40M60 50h40" stroke="var(--navy)" strokeWidth="3" strokeLinecap="round" />
        <path d="M60 66h18" stroke="var(--red)" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      <circle cx="116" cy="82" r="20" fill="var(--red)" />
      <circle cx="116" cy="82" r="20" fill="none" stroke="var(--paper)" strokeWidth="4" />
      <path d="M107 82l7 7 13-14" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="30" cy="30" r="4" fill="var(--red)" opacity="0.5" />
      <circle cx="136" cy="26" r="3" fill="var(--navy)" opacity="0.35" />
      <path d="M24 70l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="var(--navy)" opacity="0.3" />
    </svg>
  );
}

export default function SuccessCard({ title, children, primaryLabel, onPrimary, secondaryLabel, onSecondary }) {
  const btn = useRef(null);
  const [closing, setClosing] = useState(false);
  const leave = (fn) => () => {
    setClosing(true);
    setTimeout(fn, 140);
  };
  const card = useRef(null);
  useDialogFocus(card);
  useEffect(() => {
    btn.current?.focus();
  }, []);
  return (
    <div className={`modal-back${closing ? ' is-closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="success-title">
      <div className="success-card" ref={card}>
        <div className="success-top">
          <Picture />
        </div>
        <div className="success-body">
          <h2 id="success-title">{title}</h2>
          <p>{children}</p>
          <button type="button" className="success-btn" ref={btn} onClick={leave(onPrimary)}>
            {primaryLabel} <Icon name="arrow" />
          </button>
          {secondaryLabel && (
            <button type="button" className="success-link" onClick={leave(onSecondary)}>
              {secondaryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
