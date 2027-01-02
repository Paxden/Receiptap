import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { PAYMENT_METHODS } from '../paymentMethods.js';
import { docConfig } from '../docTypes.js';
import useDialogFocus from '../useDialogFocus.js';

// One dialog for everything you can do with a document from the list: send it by WhatsApp or email,
// and, for an unpaid invoice, turn it into a receipt. It is a bottom sheet on phones.
export default function SendDialog({ doc, busy, onClose: leave, onWhatsApp, onEmail, onConvert }) {
  // leaving takes 140ms (faster than arriving) so the sheet can play its exit first
  const [closing, setClosing] = useState(false);
  const onClose = useCallback(() => {
    setClosing(true);
    setTimeout(leave, 140);
  }, [leave]);
  const [method, setMethod] = useState(PAYMENT_METHODS[0]);
  const first = useRef(null);
  const sheet = useRef(null);
  useDialogFocus(sheet);
  const noun = docConfig(doc).noun;
  const canConvert = doc.docType === 'invoice' && !doc.convertedTo;

  useEffect(() => {
    first.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div role="presentation" className={`sheet-backdrop${closing ? ' is-closing' : ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" ref={sheet} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet-head">
          <div>
            <h2 id="sheet-title">Send {noun}</h2>
            <p className="muted">
              {doc.receiptNumber} for {doc.customerName}
            </p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        <div className="sheet-options">
          <button ref={first} type="button" className="sheet-opt" disabled={busy} onClick={() => onWhatsApp(doc)}>
            <Icon name="whatsapp" size={20} />
            <span>
              <b>WhatsApp</b>
              <small>Send the PDF to the customer’s chat</small>
            </span>
          </button>
          <button
            type="button"
            className="sheet-opt"
            disabled={busy || !doc.customerEmail}
            onClick={() => onEmail(doc)}
          >
            <Icon name="mail" size={20} />
            <span>
              <b>Email</b>
              <small>{doc.customerEmail ? `To ${doc.customerEmail}` : 'No email saved for this customer'}</small>
            </span>
          </button>
        </div>

        {canConvert && (
          <div className="sheet-convert">
            <h3>Customer has paid?</h3>
            <p className="hint">Makes a receipt with the same items and total. The invoice is kept and marked paid.</p>
            <label className="inline-field">
              <span>Paid by</span>
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <button type="button" className="btn btn-block" disabled={busy} onClick={() => onConvert(doc, method)}>
              <Icon name="receipt" /> Convert to receipt
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
