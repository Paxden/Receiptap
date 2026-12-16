import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Business from '../src/models/Business.js';
import Receipt from '../src/models/Receipt.js';
import User from '../src/models/User.js';
import { createApp } from '../src/app.js';
import { signToken } from '../src/middleware/auth.js';

// The plan rules, tested through the real routes with the database calls stubbed.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const USER_ID = '64b000000000000000000001';
const BUSINESS_ID = '64b000000000000000000002';

let server;
let base;
let plan;
let usage; // rows the fake database returns for "documents written today"
let created;
let companies;

const thenable = (v) => {
  const p = Promise.resolve(v);
  p.select = () => p;
  p.sort = () => p;
  return p;
};
const real = { userFind: User.findById, bizFindOne: Business.findOne, bizFind: Business.find, bizCount: Business.countDocuments, bizUpdate: Business.findByIdAndUpdate, agg: Receipt.aggregate, create: Receipt.create };

before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  User.findById = () => thenable({ _id: USER_ID, plan });
  Business.findOne = () => thenable({ _id: BUSINESS_ID, owner: USER_ID, currency: 'NGN', counters: {} });
  Business.find = () => ({ distinct: async () => [BUSINESS_ID] });
  Business.countDocuments = async () => companies;
  Business.findByIdAndUpdate = async (_id, u) => {
    const key = Object.keys(u.$inc)[0].replace('counters.', '');
    return { _id: BUSINESS_ID, receiptPrefix: 'ZSR', invoicePrefix: 'ZSI', quotationPrefix: 'ZSQ', counters: { [key]: 1 } };
  };
  Receipt.aggregate = async () => usage;
  Receipt.create = async (doc) => {
    created.push(doc);
    return { ...doc, _id: 'new' };
  };
});
beforeEach(() => {
  plan = 'free';
  usage = [];
  created = [];
  companies = 0;
});
after(() => {
  User.findById = real.userFind;
  Business.findOne = real.bizFindOne;
  Business.find = real.bizFind;
  Business.countDocuments = real.bizCount;
  Business.findByIdAndUpdate = real.bizUpdate;
  Receipt.aggregate = real.agg;
  Receipt.create = real.create;
  server.close();
});

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${signToken(USER_ID)}` });
const post = (path, body) => fetch(`${base}/api${path}`, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
const doc = (docType) => ({ docType, customerName: 'Ada', items: [{ description: 'x', quantity: 1, unitPrice: 100 }] });

test('Free: the second receipt of the day is refused, with a code the app can read', async () => {
  usage = [{ _id: 'receipt', count: 1 }];
  const res = await post('/receipts', doc('receipt'));
  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.details.code, 'plan_limit');
  assert.match(body.message, /1 receipt a day/);
  assert.equal(created.length, 0);
});

test('Free: each type has its own allowance', async () => {
  usage = [{ _id: 'receipt', count: 1 }];
  assert.equal((await post('/receipts', doc('invoice'))).status, 201);
  assert.equal((await post('/receipts', doc('quotation'))).status, 201);
  assert.equal(created[0].receiptNumber.startsWith('ZSI-'), true);
  assert.equal(created[1].receiptNumber.startsWith('ZSQ-'), true);
});

test('Free: the first receipt of the day goes through', async () => {
  assert.equal((await post('/receipts', doc('receipt'))).status, 201);
});

test('Pro and Enterprise are not limited', async () => {
  usage = [{ _id: 'receipt', count: 40 }];
  for (const p of ['pro', 'enterprise']) {
    plan = p;
    assert.equal((await post('/receipts', doc('receipt'))).status, 201, p);
  }
});

test('a company beyond the plan is refused; Enterprise may have more', async () => {
  companies = 1;
  const res = await post('/businesses', { businessName: 'Second Co' });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).details.code, 'plan_limit');
  plan = 'enterprise';
  // past the plan check it needs a real database, so only the refusal is asserted here
  const ok = await post('/businesses', { businessName: 'Second Co' });
  assert.notEqual(ok.status, 403);
});

test('Free cannot pick a paid theme; the plan endpoint tells the app what it has used', async () => {
  const res = await post('/businesses', { businessName: 'First Co', theme: 'modern' });
  assert.equal(res.status, 403);
  usage = [{ _id: 'invoice', count: 1 }];
  const info = await (await fetch(`${base}/api/businesses/plan`, { headers: headers() })).json();
  assert.equal(info.plan.key, 'free');
  assert.equal(info.usage.invoice, 1);
  assert.equal(info.usage.receipt, 0);
  assert.ok(info.resetsAt);
});
