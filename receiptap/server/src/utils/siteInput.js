import { HttpError } from '../middleware/errors.js';
import { EMAIL_RE, clean } from './businessInput.js';

export const CONTACT_TOPICS = ['general', 'pricing', 'enterprise', 'support'];

// A hidden "website" field that people never see: if a bot fills it in, we pretend it worked and drop it.
export const isBot = (body) => Boolean(clean(body?.website));

export function parseNewsletter(body = {}) {
  const email = clean(body.email).toLowerCase();
  if (!email || email.length > 120 || !EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address');
  return { email };
}

export function parseContact(body = {}) {
  const name = clean(body.name).slice(0, 100);
  if (!name) throw new HttpError(400, 'Your name is required');
  const email = clean(body.email).toLowerCase();
  if (!email || email.length > 120 || !EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address');
  const message = clean(body.message);
  if (message.length < 10) throw new HttpError(400, 'Please write at least a short sentence so we can help');
  if (message.length > 2000) throw new HttpError(400, 'Message is too long (2000 characters at most)');
  const phone = clean(body.phone).replace(/[^\d+\s()-]/g, '').slice(0, 40);
  const topic = CONTACT_TOPICS.includes(body.topic) ? body.topic : 'general';
  return { name, email, phone, topic, message };
}
