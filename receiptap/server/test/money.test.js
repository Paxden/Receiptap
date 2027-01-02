import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTotals, formatMoney, round2 } from '../src/utils/money.js';

test('computeTotals: subtotal, discount and tax', () => {
  const items = [
    { quantity: 2, unitPrice: 1500 },
    { quantity: 1, unitPrice: 500.5 },
  ];
  const t = computeTotals(items, { discount: 500 });
  assert.equal(t.subtotal, 3500.5);
  assert.equal(t.discount, 500);
  assert.equal(t.total, 3000.5);
});

test('computeTotals: discount can never exceed the subtotal', () => {
  const t = computeTotals([{ quantity: 1, unitPrice: 100 }], { discount: 999 });
  assert.equal(t.discount, 100);
  assert.equal(t.total, 0);
});

test('round2 avoids floating point drift', () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(0.1 + 0.2), 0.3);
});

test('formatMoney prints currency code and two decimals', () => {
  assert.equal(formatMoney(1234567.5, 'NGN'), 'NGN 1,234,567.50');
  assert.equal(formatMoney(0, 'USD'), 'USD 0.00');
});

test('computeTotals: no VAT by default', () => {
  const t = computeTotals([{ quantity: 1, unitPrice: 1000 }]);
  assert.deepEqual(t, { subtotal: 1000, discount: 0, taxRate: 0, tax: 0, total: 1000 });
});

test('computeTotals: VAT is added after the discount', () => {
  const t = computeTotals([{ quantity: 2, unitPrice: 5000 }], { discount: 1000, taxRate: 7.5 });
  assert.equal(t.subtotal, 10000);
  assert.equal(t.tax, 675); // 7.5% of 9,000
  assert.equal(t.total, 9675);
});

test('computeTotals: quantity 0 and price 0 are allowed', () => {
  assert.equal(computeTotals([{ quantity: 0, unitPrice: 500 }, { quantity: 3, unitPrice: 0 }]).total, 0);
});
