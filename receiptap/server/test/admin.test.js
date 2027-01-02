import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import User from '../src/models/User.js';
import { data } from '../src/utils/adminData.js';
import { signToken } from '../src/middleware/auth.js';
import { fillDays, isAdminEmail, planSplit, dayKey } from '../src/utils/adminStats.js';
import { createApp } from '../src/app.js';

let server;
let base;
let people;
let saved;
let recorded;
const realFindById = User.findById;
const realData = { ...data };

before(async () => {
  process.env.JWT_SECRET = 'test-secret';
  process.env.ADMIN_EMAILS = 'Boss@Example.com, other@example.com';
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  User.findById = async (id) => people[id] || null;
  Object.assign(data, {
    findUser: async (id) => people[id] || null,
    record: async (e) => recorded.push(e),
    usersByPlan: async () => [{ _id: 'free', count: 4 }, { _id: 'pro', count: 2 }],
    waitingCount: async () => 1,
    userCount: async () => 6,
    businessCount: async () => 5,
    subscriberCount: async () => 3,
    unhandledMessages: async () => 2,
    signupsPerDay: async () => [{ day: dayKey(new Date()), count: 2 }],
    docsPerDay: async () => [{ day: dayKey(new Date()), receipt: 3, invoice: 1, quotation: 0 }],
    docTotals: async () => [{ _id: { type: 'receipt', currency: 'NGN' }, count: 3, value: 30000 }, { _id: { type: 'invoice', currency: 'NGN' }, count: 1, value: 5000 }],
    claimsWaiting: async () => 1,
    topCompanies: async () => [{ name: 'Ada Fabrics', count: 4 }],
    listUsers: async ({ q }) => ({ total: 1, users: [{ id: 'u1', email: q || 'ada@example.com', plan: 'free' }] }),
  });
});
beforeEach(() => {
  recorded = [];
  saved = 0;
  const make = (id, email) => ({ _id: id, email, plan: 'free', requestedPlan: 'pro', save: async () => { saved++; } });
  people = { aaaaaaaaaaaaaaaaaaaaaaaa: make('aaaaaaaaaaaaaaaaaaaaaaaa', 'boss@example.com'), bbbbbbbbbbbbbbbbbbbbbbbb: make('bbbbbbbbbbbbbbbbbbbbbbbb', 'ada@example.com') };
});
after(() => {
  User.findById = realFindById;
  Object.assign(data, realData);
  delete process.env.ADMIN_EMAILS;
  server.close();
});

const call = (path, { as, method = 'GET', body } = {}) =>
  fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(as ? { authorization: `Bearer ${signToken(as)}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

test('admin list is matched without case and empty means nobody', () => {
  assert.ok(isAdminEmail('BOSS@example.com', 'boss@example.com'));
  assert.ok(!isAdminEmail('boss@example.com', ''));
  assert.ok(!isAdminEmail('', 'boss@example.com'));
});

test('fillDays gives every day, zero where nothing happened', () => {
  const now = new Date('2026-12-25T10:00:00Z');
  const out = fillDays([{ day: '2026-12-24', count: 3 }], 3, now);
  assert.deepEqual(out, [{ day: '2026-12-23', count: 0 }, { day: '2026-12-24', count: 3 }, { day: '2026-12-25', count: 0 }]);
  assert.deepEqual(planSplit([{ _id: 'pro', count: 2 }]), { free: 0, pro: 2, enterprise: 0 });
});

test('no token: 401, normal user: 403', async () => {
  assert.equal((await call('/api/admin/stats')).status, 401);
  assert.equal((await call('/api/admin/stats', { as: 'bbbbbbbbbbbbbbbbbbbbbbbb' })).status, 403);
  assert.equal((await call('/api/admin/users', { as: 'bbbbbbbbbbbbbbbbbbbbbbbb' })).status, 403);
  assert.equal((await call('/api/admin/users/bbbbbbbbbbbbbbbbbbbbbbbb/plan', { as: 'bbbbbbbbbbbbbbbbbbbbbbbb', method: 'PUT', body: { plan: 'pro' } })).status, 403);
  assert.equal(people.bbbbbbbbbbbbbbbbbbbbbbbb.plan, 'free');
});

test('admin sees stats', async () => {
  const res = await call('/api/admin/stats?days=7', { as: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
  assert.equal(res.status, 200);
  const s = await res.json();
  assert.equal(s.totals.users, 6);
  assert.equal(s.totals.documents, 4);
  assert.equal(s.totals.waiting, 1);
  assert.deepEqual(s.plans, { free: 4, pro: 2, enterprise: 0 });
  assert.equal(s.signupsPerDay.length, 7);
  assert.equal(s.signupsInRange, 2);
  assert.equal(s.documentsInRange, 4);
  assert.equal(s.documentValue.NGN, 35000);
});

test('admin grants a plan, request is cleared and the change is recorded', async () => {
  const res = await call('/api/admin/users/bbbbbbbbbbbbbbbbbbbbbbbb/plan', { as: 'aaaaaaaaaaaaaaaaaaaaaaaa', method: 'PUT', body: { plan: 'enterprise' } });
  assert.equal(res.status, 200);
  const u = people.bbbbbbbbbbbbbbbbbbbbbbbb;
  assert.equal(u.plan, 'enterprise');
  assert.equal(u.requestedPlan, undefined);
  assert.equal(saved, 1);
  assert.equal(recorded[0].from, 'free');
  assert.equal(recorded[0].to, 'enterprise');
  assert.equal(recorded[0].adminEmail, 'boss@example.com');
});

test('bad plan, bad id and unknown user are refused', async () => {
  const as = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  assert.equal((await call('/api/admin/users/bbbbbbbbbbbbbbbbbbbbbbbb/plan', { as, method: 'PUT', body: { plan: 'gold' } })).status, 400);
  assert.equal((await call('/api/admin/users/nope/plan', { as, method: 'PUT', body: { plan: 'pro' } })).status, 400);
  assert.equal((await call('/api/admin/users/cccccccccccccccccccccccc/plan', { as, method: 'PUT', body: { plan: 'pro' } })).status, 404);
  assert.equal(recorded.length, 0);
});

test('user list passes the search through', async () => {
  const res = await call('/api/admin/users?q=ada', { as: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
  const out = await res.json();
  assert.equal(out.users[0].email, 'ada');
  assert.equal(out.pages, 1);
});
