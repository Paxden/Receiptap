import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Business from '../src/models/Business.js';
import Receipt from '../src/models/Receipt.js';
import { createApp } from '../src/app.js';

// public pay page and the "I have paid" button (database calls stubbed)
const TOKEN = 'P'.repeat(32);
let server;
let base;
let doc;
const realFindOne = Receipt.findOne;
const realFindOneAndUpdate = Receipt.findOneAndUpdate;
const realFindById = Business.findById;
const query = (v) => {
  const p = Promise.resolve(v);
  p.select = () => p;
  return p;
};

before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  Receipt.findOne = (f) => query(doc && f.payToken === doc.payToken && (!f.docType || f.docType === doc.docType) ? doc : null);
  Receipt.findOneAndUpdate = async (f, u) => {
    const ok = doc && f.payToken === doc.payToken && doc.status === 'issued' && !doc.convertedAt && !doc.paymentClaim?.at;
    if (!ok) return null;
    doc.paymentClaim = u.$set.paymentClaim;
    return doc;
  };
  Business.findById = () => query({ businessName: 'Amaka Fabrics', bankName: 'GTBank', accountNumber: '0123456789', accountName: 'Amaka Fabrics' });
});
beforeEach(() => {
  doc = {
    _id: 'r1',
    docType: 'invoice',
    payToken: TOKEN,
    shareToken: 'S'.repeat(32),
    status: 'issued',
    receiptNumber: 'AIN-2026-00001',
    customerName: 'Ada Obi',
    customerEmail: 'secret@example.com',
    customerPhone: '08030000000',
    date: new Date(),
    items: [{ description: 'Ankara fabric', quantity: 2, unitPrice: 12500 }],
    subtotal: 25000,
    discount: 0,
    total: 25000,
    currency: 'NGN',
  };
});
after(() => {
  Receipt.findOne = realFindOne;
  Receipt.findOneAndUpdate = realFindOneAndUpdate;
  Business.findById = realFindById;
  server.close();
});

const post = (path, body) =>
  fetch(`${base}/api/public/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('pay page: shows total and bank details, no contact details or tokens', async () => {
  const res = await fetch(`${base}/api/public/pay/${TOKEN}`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.total, 25000);
  assert.equal(body.status, 'unpaid');
  assert.equal(body.bank.accountNumber, '0123456789');
  const text = JSON.stringify(body);
  for (const secret of ['secret@example.com', '08030000000', TOKEN]) assert.ok(!text.includes(secret), `${secret} must not leak`);
});

test('"I have paid": saved once, then the page shows it as claimed', async () => {
  const ok = await post(`pay/${TOKEN}/claim`, { method: 'Bank Transfer', reference: 'TRF123', note: 'Paid this morning' });
  assert.equal(ok.status, 201);
  assert.equal(doc.paymentClaim.method, 'Bank Transfer');
  assert.equal(doc.paymentClaim.reference, 'TRF123');
  const page = await (await fetch(`${base}/api/public/pay/${TOKEN}`)).json();
  assert.equal(page.status, 'claimed');
  assert.equal((await post(`pay/${TOKEN}/claim`, {})).status, 409);
});

test('"I have paid": bad tokens, bad methods, void and paid invoices are refused', async () => {
  assert.equal((await post('pay/short/claim', {})).status, 404);
  assert.equal((await post(`pay/${'X'.repeat(32)}/claim`, {})).status, 404);
  assert.equal((await post(`pay/${TOKEN}/claim`, { method: 'Bitcoin' })).status, 400);
  doc.status = 'void';
  assert.equal((await post(`pay/${TOKEN}/claim`, {})).status, 400);
  doc.status = 'issued';
  doc.convertedAt = new Date();
  doc.convertedTo = 'r2';
  assert.equal((await post(`pay/${TOKEN}/claim`, {})).status, 409);
  assert.equal((await (await fetch(`${base}/api/public/pay/${TOKEN}`)).json()).status, 'paid');
});

test('only invoices have a pay page', async () => {
  doc.docType = 'receipt';
  assert.equal((await fetch(`${base}/api/public/pay/${TOKEN}`)).status, 404);
});
