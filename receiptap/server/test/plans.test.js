import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PLANS, canHidePoweredBy, lagosDayEnd, lagosDayStart, planOf, publicPlan, themeForPlan } from '../src/utils/plans.js';
import { amountInWords } from '../src/utils/words.js';
import { parseReceiptInput } from '../src/utils/receiptInput.js';
import { parseCustomerInput } from '../src/utils/customerInput.js';
import { buildReceiptPdf } from '../src/utils/pdf.js';
import { DOC_TYPES, prefixFor } from '../src/utils/docTypes.js';

test('an account with no plan is on Free', () => {
  assert.equal(planOf({}).key, 'free');
  assert.equal(planOf({ plan: 'nope' }).key, 'free');
  assert.equal(planOf({ plan: 'pro' }).key, 'pro');
});

test('Free: one of each a day, Classic only, one company', () => {
  assert.equal(PLANS.free.dailyPerType, 1);
  assert.deepEqual(PLANS.free.themes, ['classic']);
  assert.equal(PLANS.free.companies, 1);
});

test('Pro is unlimited with every theme; Enterprise adds companies and removes the credit', () => {
  assert.equal(PLANS.pro.dailyPerType, null);
  assert.equal(PLANS.pro.themes.length, 3);
  assert.equal(PLANS.enterprise.themes.length, 5);
  assert.ok(!PLANS.pro.themes.includes('banner') && !PLANS.pro.themes.includes('panel'), 'the designed styles are Enterprise only');
  assert.equal(PLANS.pro.companies, 1);
  assert.ok(PLANS.enterprise.companies > 1);
  assert.equal(canHidePoweredBy(PLANS.enterprise), true);
  assert.equal(canHidePoweredBy(PLANS.pro), false);
  assert.equal(JSON.stringify(publicPlan(PLANS.pro)).includes('Infinity'), false);
});

test('customer management is for Pro and Enterprise only', () => {
  assert.equal(PLANS.free.customers, false);
  assert.equal(PLANS.pro.customers, true);
  assert.equal(PLANS.enterprise.customers, true);
  assert.equal(publicPlan(PLANS.free).customers, false);
  assert.equal(publicPlan(PLANS.pro).customers, true);
});

test('the day runs midnight to midnight in Lagos (UTC+1)', () => {
  // 23:30 UTC on 14 Dec is 00:30 on 15 Dec in Lagos
  assert.equal(lagosDayStart(new Date('2026-12-14T23:30:00Z')).toISOString(), '2026-12-14T23:00:00.000Z');
  assert.equal(lagosDayEnd(new Date('2026-12-14T23:30:00Z')).toISOString(), '2026-12-15T23:00:00.000Z');
  // 22:59 UTC is still 14 Dec in Lagos
  assert.equal(lagosDayStart(new Date('2026-12-14T22:59:00Z')).toISOString(), '2026-12-13T23:00:00.000Z');
});

test('a theme outside the plan prints as Classic', () => {
  assert.equal(themeForPlan('modern', PLANS.free), 'classic');
  assert.equal(themeForPlan('modern', PLANS.pro), 'modern');
  assert.equal(themeForPlan('banner', PLANS.pro), 'classic');
  assert.equal(themeForPlan('panel', PLANS.enterprise), 'panel');
  assert.equal(themeForPlan('modern', undefined), 'modern');
});

test('amount in words', () => {
  assert.equal(amountInWords(0), 'Zero naira only');
  assert.equal(amountInWords(1), 'One naira only');
  assert.equal(amountInWords(101), 'One hundred and one naira only');
  assert.equal(amountInWords(45000.5), 'Forty-five thousand naira and fifty kobo only');
  assert.equal(amountInWords(1000000), 'One million naira only');
  assert.equal(amountInWords(1005), 'One thousand and five naira only');
  assert.equal(amountInWords(2500.01, 'USD'), 'Two thousand five hundred dollars and one cent only');
});

test('the browser copy of the words helper is identical', () => {
  const server = fs.readFileSync(new URL('../src/utils/words.js', import.meta.url), 'utf8');
  const client = fs.readFileSync(new URL('../../client/src/words.js', import.meta.url), 'utf8');
  assert.equal(client, server);
});

const base = { customerName: 'Ada', items: [{ description: 'x', quantity: 1, unitPrice: 100 }] };

test('VAT: off unless asked for, 7.5% by default, rate must make sense', () => {
  assert.equal(parseReceiptInput(base).taxRate, 0);
  assert.equal(parseReceiptInput({ ...base, vat: true }).taxRate, 7.5);
  assert.equal(parseReceiptInput({ ...base, vat: true, taxRate: 5 }).taxRate, 5);
  assert.throws(() => parseReceiptInput({ ...base, vat: true, taxRate: 150 }), { status: 400 });
  assert.equal(parseReceiptInput({ ...base, taxRate: 5 }).taxRate, 0);
});

test('quantity and unit cost may be 0', () => {
  const r = parseReceiptInput({ ...base, items: [{ description: 'Free sample', quantity: 0, unitPrice: 0 }] });
  assert.equal(r.items[0].quantity, 0);
});

test('quotation is a document type again, with its own prefix', () => {
  assert.ok(DOC_TYPES.quotation);
  assert.equal(parseReceiptInput({ ...base, docType: 'quotation' }).docType, 'quotation');
  assert.equal(prefixFor({ quotationPrefix: 'ZSQ' }, 'quotation'), 'ZSQ');
  assert.equal(prefixFor({}, 'quotation'), 'QUO');
});

test('customer input needs a name and a valid email, and builds a de-duplicating key', () => {
  assert.throws(() => parseCustomerInput({ name: ' ' }), { status: 400 });
  assert.throws(() => parseCustomerInput({ name: 'Ada', email: 'x' }), { status: 400 });
  assert.equal(parseCustomerInput({ name: ' Ada Obi ', company: 'Obi Ltd' }).key, 'ada obi|obi ltd');
});

const sample = {
  receiptNumber: 'INV-2026-00001',
  docType: 'invoice',
  date: new Date('2026-12-15'),
  customerName: 'Ada Obi',
  items: [{ description: 'Cloth', quantity: 2, unitPrice: 5000 }],
  subtotal: 10000,
  discount: 0,
  vat: true,
  taxRate: 7.5,
  tax: 750,
  total: 10750,
  currency: 'NGN',
  status: 'issued',
};

test('PDF with VAT, amount in words, and a plan', async () => {
  const business = { businessName: 'Zaki', theme: 'modern' };
  for (const plan of [undefined, PLANS.free, PLANS.pro, PLANS.enterprise]) {
    const pdf = await buildReceiptPdf({ business, receipt: sample, plan });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  }
  const withCredit = await buildReceiptPdf({ business, receipt: sample, plan: PLANS.pro });
  const without = await buildReceiptPdf({ business, receipt: sample, plan: PLANS.enterprise });
  assert.ok(withCredit.length !== without.length, 'Enterprise prints no Powered by line');
});

test('a quotation prints too', async () => {
  const pdf = await buildReceiptPdf({ business: { businessName: 'Zaki' }, receipt: { ...sample, docType: 'quotation', vat: false, taxRate: 0, tax: 0, total: 10000 } });
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
});
