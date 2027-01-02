import test from 'node:test';
import assert from 'node:assert/strict';
import { publicUser } from '../src/utils/publicUser.js';

test('publicUser shows the requested plan and whether a plan was chosen', () => {
  assert.deepEqual(publicUser({ _id: '1', name: 'A', email: 'a@x.com' }), { id: '1', name: 'A', email: 'a@x.com', requestedPlan: null, isAdmin: false, planChosen: false });
  const u = publicUser({ _id: '1', name: 'A', email: 'a@x.com', requestedPlan: 'pro', planChosenAt: new Date() });
  assert.equal(u.requestedPlan, 'pro');
  assert.equal(u.planChosen, true);
});

test('never exposes the password or reset fields', () => {
  const u = publicUser({ _id: '1', name: 'A', email: 'a@x.com', password: 'secret', resetTokenHash: 'h' });
  assert.ok(!('password' in u) && !('resetTokenHash' in u));
});
