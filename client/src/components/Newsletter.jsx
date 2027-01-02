import { useState } from 'react';
import api, { errorMessage } from '../api.js';
import { useToast } from '../toast.jsx';
import Reveal from './Reveal.jsx';
import Icon from './Icon.jsx';

export default function Newsletter() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState(''); // honeypot: real visitors never see or fill this
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await api.post('/site/newsletter', { email, website });
      setDone(true);
      setEmail('');
      toast.success('You are on the list. Thank you.');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="lp-section" id="newsletter" aria-labelledby="news-h">
      <Reveal className="lp-wrap lp-news">
        <div>
          <h2 id="news-h">Get paid faster, in your inbox</h2>
          <p className="lp-section-lede">
            Occasional tips for small businesses and news about new ReceipTap features. We do not send often. Reply &quot;stop&quot; to any email and we remove you.
          </p>
        </div>
        {done ? (
          <p className="lp-news-done" role="status">
            Thanks for signing up. Watch your inbox.
          </p>
        ) : (
          <form className="lp-news-form" onSubmit={submit} noValidate={false}>
            <label>
              Email address
              <input type="email" required autoComplete="email" placeholder="you@yourbusiness.com" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} />
            </label>
            <div className="hp" aria-hidden="true">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </label>
            </div>
            <button className="btn" type="submit" disabled={busy}>
              <Icon name="mail" /> {busy ? 'Signing you up...' : 'Sign me up'}
            </button>
          </form>
        )}
      </Reveal>
    </section>
  );
}
