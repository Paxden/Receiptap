import { useState } from 'react';
import api, { errorMessage } from '../api.js';
import { useToast } from '../toast.jsx';
import Icon from './Icon.jsx';
import Reveal from './Reveal.jsx';
import { EMAIL, WHATSAPP_DISPLAY, mailLink, whatsappLink } from '../contact.js';

const TOPICS = [
  ['general', 'A general question'],
  ['pricing', 'Pricing and upgrading'],
  ['enterprise', 'Enterprise (several companies)'],
  ['support', 'Help with my account'],
];
const EMPTY = { name: '', email: '', phone: '', topic: 'general', message: '', website: '' };

export default function ContactSection() {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await api.post('/site/contact', form);
      setForm(EMPTY);
      toast.success('Message sent. We will reply to your email soon.');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="lp-section" id="contact" aria-labelledby="contact-h">
      <div className="lp-wrap lp-contact">
        <Reveal>
          <h2 id="contact-h">Talk to us</h2>
          <p className="lp-section-lede">Questions about plans, a feature you need, or help getting started. We read every message.</p>
          <ul className="lp-contact-list">
            <li>
              <Icon name="whatsapp" size={16} />
              <span>
                WhatsApp{' '}
                <a href={whatsappLink('Hello, I have a question about ReceipTap.')} target="_blank" rel="noreferrer">
                  {WHATSAPP_DISPLAY}
                </a>
              </span>
            </li>
            {EMAIL && (
              <li>
                <Icon name="mail" size={16} />
                <span>
                  Email <a href={mailLink('ReceipTap question')}>{EMAIL}</a>
                </span>
              </li>
            )}
          </ul>
        </Reveal>
        <Reveal delay={120}>
          <form className="card lp-contact-form" onSubmit={submit}>
            <div className="grid">
              <label>
                Your name
                <input required maxLength={100} autoComplete="name" value={form.name} onChange={set('name')} />
              </label>
              <label>
                Email
                <input type="email" required maxLength={120} autoComplete="email" value={form.email} onChange={set('email')} />
              </label>
              <label>
                Phone (optional)
                <input type="tel" maxLength={40} autoComplete="tel" value={form.phone} onChange={set('phone')} />
              </label>
              <label>
                What is it about?
                <select value={form.topic} onChange={set('topic')}>
                  {TOPICS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="span-2">
                Message
                <textarea required minLength={10} maxLength={2000} rows={5} value={form.message} onChange={set('message')} />
              </label>
            </div>
            <div className="hp" aria-hidden="true">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} />
              </label>
            </div>
            <button className="btn" type="submit" disabled={busy}>
              <Icon name="send" /> {busy ? 'Sending...' : 'Send message'}
            </button>
          </form>
        </Reveal>
      </div>
    </section>
  );
}
