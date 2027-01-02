import { Router } from 'express';
import mongoose from 'mongoose';
import Customer from '../models/Customer.js';
import Receipt from '../models/Receipt.js';
import { requireAuth, requireBusiness } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { clean } from '../utils/businessInput.js';
import { planOf } from '../utils/plans.js';
import { parseCustomerInput, toPublicCustomer } from '../utils/customerInput.js';

const router = Router();
router.use(requireAuth, requireBusiness);
// customer management comes with Pro and Enterprise
router.use((req, res, next) => {
  if (planOf(req.user).customers) return next();
  next(new HttpError(403, 'Customer management comes with the Pro plan.', { code: 'plan_limit' }));
});

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function findOwned(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Customer not found');
  const customer = await Customer.findOne({ _id: req.params.id, business: req.business._id });
  if (!customer) throw new HttpError(404, 'Customer not found');
  return customer;
}

router.get('/', async (req, res) => {
  const q = clean(req.query.q);
  const filter = { business: req.business._id };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { company: rx }, { phone: rx }, { email: rx }];
  }
  const list = await Customer.find(filter).sort({ name: 1 }).limit(500).lean();
  res.json({ customers: list.map(toPublicCustomer) });
});

router.post('/', async (req, res) => {
  const input = parseCustomerInput(req.body);
  if (await Customer.exists({ business: req.business._id, key: input.key })) {
    throw new HttpError(409, 'You already saved a customer with this name');
  }
  const customer = await Customer.create({ business: req.business._id, ...input });
  res.status(201).json({ customer: toPublicCustomer(customer) });
});

router.put('/:id', async (req, res) => {
  const customer = await findOwned(req);
  const input = parseCustomerInput(req.body);
  if (input.key !== customer.key && (await Customer.exists({ business: req.business._id, key: input.key }))) {
    throw new HttpError(409, 'You already saved a customer with this name');
  }
  customer.set(input);
  await customer.save();
  res.json({ customer: toPublicCustomer(customer) });
});

// Their documents stay as they were written; they just stop being linked to a saved customer.
router.delete('/:id', async (req, res) => {
  const customer = await findOwned(req);
  await Receipt.updateMany({ business: req.business._id, customer: customer._id }, { $unset: { customer: 1 } });
  await customer.deleteOne();
  res.json({ message: 'Customer deleted' });
});

// What this customer has paid and been billed, optionally for one year or one month.
// Payments received = receipts. Invoices and quotations are counted separately; void documents are left out.
router.get('/:id/summary', async (req, res) => {
  const customer = await findOwned(req);
  const year = Number(req.query.year) || 0;
  const month = Number(req.query.month) || 0;
  if (month && !year) throw new HttpError(400, 'Choose a year with the month');
  if (year && (year < 2000 || year > 2100)) throw new HttpError(400, 'Year is not valid');
  if (month && (month < 1 || month > 12)) throw new HttpError(400, 'Month is not valid');

  const match = { business: req.business._id, customer: customer._id, status: 'issued' };
  if (year) {
    const from = new Date(Date.UTC(year, month ? month - 1 : 0, 1));
    const to = new Date(Date.UTC(month ? year : year + 1, month ? month : 0, 1));
    match.date = { $gte: from, $lt: to };
  }

  const rows = await Receipt.aggregate([
    { $match: match },
    { $group: { _id: '$docType', count: { $sum: 1 }, total: { $sum: '$total' } } },
  ]);
  const pick = (type) => {
    const row = rows.find((r) => r._id === type);
    return { count: row?.count || 0, total: row?.total || 0 };
  };
  res.json({
    customer: toPublicCustomer(customer),
    currency: req.business.currency,
    year: year || null,
    month: month || null,
    receipts: pick('receipt'),
    invoices: pick('invoice'),
    quotations: pick('quotation'),
  });
});

export default router;
