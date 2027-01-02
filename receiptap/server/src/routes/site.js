import { Router } from 'express';
import Subscriber from '../models/Subscriber.js';
import ContactMessage from '../models/ContactMessage.js';
import { isBot, parseContact, parseNewsletter } from '../utils/siteInput.js';
import { sendContactEmail } from '../utils/mailer.js';

// Landing page forms. Public, so they sit behind their own rate limits (see app.js).
const router = Router();

// Same answer whether or not the address was already subscribed, so nobody can probe who is on the list.
router.post('/newsletter', async (req, res) => {
  if (isBot(req.body)) return res.status(201).json({ ok: true });
  const { email } = parseNewsletter(req.body);
  await Subscriber.updateOne({ email }, { $setOnInsert: { email, source: 'landing' } }, { upsert: true });
  res.status(201).json({ ok: true });
});

router.post('/contact', async (req, res) => {
  if (isBot(req.body)) return res.status(201).json({ ok: true });
  const input = parseContact(req.body);
  await ContactMessage.create(input);
  // The message is already saved; an email failure must not make the visitor think it was lost.
  const to = String(process.env.CONTACT_EMAIL || '').trim();
  if (to) {
    try {
      await sendContactEmail({ to, ...input });
    } catch (err) {
      console.error('Contact notification email failed:', err.message);
    }
  }
  res.status(201).json({ ok: true });
});

export default router;
