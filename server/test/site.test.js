import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Subscriber from '../src/models/Subscriber.js';
import ContactMessage from '../src/models/ContactMessage.js';
import { createApp } from '../src/app.js';
import { parseContact, parseNewsletter } from '../src/utils/siteInput.js';

Object.assign(process.env, {
  GMAIL_CLIENT_ID: 'c',
  GMAIL_CLIENT_SECRET: 's',
  GMAIL_REFRESH_TOKEN: 'r',
  GMAIL_USER: 'shop@gmail.com',
  CONTACT_EMAIL: 'owner@example.com',
});

const realFetch = globalThis.fetch;
let server;
let base;
let upserts;
let saved;
let sent;
let mailFails;

const post = (path, body) =>
  realFetch(`${base}/api/site${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  Subscriber.updateOne = async (filter, update, opts) => {
    upserts.push({ filter, update, opts });
    return {};
  };
  ContactMessage.create = async (doc) => {
    saved.push(doc);
    return doc;
  };
});
beforeEach(() => {
  upserts = [];
  saved = [];
  sent = [];
  mailFails = false;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith(base)) return realFetch(url, init);
    if (String(url).includes('oauth2')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }));
    if (mailFails) return new Response('{}', { status: 500 });
    sent.push(
      Buffer.from(JSON.parse(init.body).raw, 'base64url')
        .toString()
        .replace(/=\r?\n/g, '')
        .replace(/=3D/g, '='),
    );
    return new Response('{}', { status: 200 });
  };
});
after(() => {
  globalThis.fetch = realFetch;
  server.close();
});

test('parseNewsletter lowercases and rejects bad addresses', () => {
  assert.deepEqual(parseNewsletter({ email: '  Ada@Shop.NG ' }), { email: 'ada@shop.ng' });
  assert.throws(() => parseNewsletter({ email: 'nope' }), /valid email/);
  assert.throws(() => parseNewsletter({}), /valid email/);
});

test('parseContact needs a name, a valid email and a real message', () => {
  const ok = parseContact({ name: ' Ada ', email: 'ADA@shop.ng', message: 'How do I upgrade to Pro?', topic: 'pricing', phone: '0813 125 0804' });
  assert.equal(ok.name, 'Ada');
  assert.equal(ok.email, 'ada@shop.ng');
  assert.equal(ok.topic, 'pricing');
  assert.equal(ok.phone, '0813 125 0804');
  assert.equal(parseContact({ ...ok, topic: 'hacking' }).topic, 'general');
  assert.throws(() => parseContact({ ...ok, name: '' }), /name/);
  assert.throws(() => parseContact({ ...ok, email: 'x' }), /valid email/);
  assert.throws(() => parseContact({ ...ok, message: 'hi' }), /short sentence/);
  assert.throws(() => parseContact({ ...ok, message: 'x'.repeat(2001) }), /too long/);
});

test('newsletter: stores the address once and answers the same for repeats', async () => {
  const a = await post('/newsletter', { email: 'Ada@Shop.ng' });
  assert.equal(a.status, 201);
  assert.equal(upserts.length, 1);
  assert.deepEqual(upserts[0].filter, { email: 'ada@shop.ng' });
  assert.equal(upserts[0].opts.upsert, true);
  const b = await post('/newsletter', { email: 'ada@shop.ng' });
  assert.equal(b.status, 201);
});

test('newsletter: rejects a bad address and ignores bots', async () => {
  assert.equal((await post('/newsletter', { email: 'nope' })).status, 400);
  const bot = await post('/newsletter', { email: 'bot@spam.com', website: 'http://spam' });
  assert.equal(bot.status, 201);
  assert.equal(upserts.length, 0);
});

test('contact: saves the message and emails the owner with the visitor as reply-to', async () => {
  const res = await post('/contact', { name: 'Ada', email: 'ada@shop.ng', message: 'Please tell me about Enterprise.', topic: 'enterprise' });
  assert.equal(res.status, 201);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].topic, 'enterprise');
  assert.equal(sent.length, 1);
  assert.match(sent[0], /To: owner@example\.com/);
  assert.match(sent[0], /Reply-To: ada@shop\.ng/);
  assert.match(sent[0], /Enterprise/);
});

test('contact: still succeeds when the notification email fails', async () => {
  mailFails = true;
  const res = await post('/contact', { name: 'Ada', email: 'ada@shop.ng', message: 'Hello, is Pro available?' });
  assert.equal(res.status, 201);
  assert.equal(saved.length, 1);
});

test('contact: rejects short messages and ignores bots', async () => {
  assert.equal((await post('/contact', { name: 'Ada', email: 'ada@shop.ng', message: 'hi' })).status, 400);
  const bot = await post('/contact', { name: 'x', email: 'x@y.z', message: 'buy cheap things now please', website: 'spam' });
  assert.equal(bot.status, 201);
  assert.equal(saved.length, 0);
});
