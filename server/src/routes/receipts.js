import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import Business from '../models/Business.js';
import Customer from '../models/Customer.js';
import Receipt, { PAYMENT_METHODS } from '../models/Receipt.js';
import { requireAuth, requireBusiness } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { computeTotals } from '../utils/money.js';
import { parseReceiptInput } from '../utils/receiptInput.js';
import { EMAIL_RE, clean } from '../utils/businessInput.js';
import { buildReceiptPdf } from '../utils/pdf.js';
import { isMailConfigured, sendReceiptEmail } from '../utils/mailer.js';
import { buildFileMessage, buildPayMessage, buildShareMessage, buildSignMessage, buildWhatsAppUrl, normalizePhone, publicBaseUrl } from '../utils/whatsapp.js';
import { parseSignature } from '../utils/signature.js';
import { appBaseUrl } from '../utils/resetToken.js';
import { DOC_TYPES, docConfig, formatNumber, pdfFilename, prefixFor } from '../utils/docTypes.js';
import { customerFromDocument } from '../utils/customerInput.js';
import { planOf } from '../utils/plans.js';
import { usageToday } from '../utils/usage.js';

const router = Router();
router.use(requireAuth, requireBusiness);

// Atomic counter per company, document type and year => unique, sequential numbers such as ZSR-2026-00001
async function nextNumber(businessId, docType) {
  const year = new Date().getFullYear();
  const business = await Business.findByIdAndUpdate(businessId, { $inc: { [`counters.${docType}${year}`]: 1 } }, { new: true });
  return { business, receiptNumber: formatNumber(prefixFor(business, docType), year, business.counters[`${docType}${year}`]) };
}

async function findOwned(req, { withSignature = false } = {}) {
  const query = Receipt.findOne({ _id: req.params.id, business: req.business._id });
  if (withSignature) query.select('+signatureData');
  const receipt = await query;
  if (!receipt) throw new HttpError(404, 'Document not found');
  return receipt;
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

router.get('/stats', async (req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const group = { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$total' } } };
  // only receipts are money received; invoices are not counted as income until they are converted to receipts
  const base = { business: req.business._id, status: 'issued', docType: { $nin: ['invoice', 'quotation'] } };

  const [all, month] = await Promise.all([
    Receipt.aggregate([{ $match: base }, group]),
    Receipt.aggregate([{ $match: { ...base, date: { $gte: monthStart } } }, group]),
  ]);

  res.json({
    currency: req.business.currency,
    allTime: { count: all[0]?.count || 0, total: all[0]?.total || 0 },
    thisMonth: { count: month[0]?.count || 0, total: month[0]?.total || 0 },
  });
});

router.get('/', async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
  const q = clean(req.query.q);
  const type = clean(req.query.type).toLowerCase();

  const filter = { business: req.business._id };
  if (type === 'receipt') filter.docType = { $nin: ['invoice', 'quotation'] }; // includes older records with no type
  else if (DOC_TYPES[type]) filter.docType = type;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ customerName: rx }, { receiptNumber: rx }, { customerEmail: rx }];
  }

  const [receipts, total] = await Promise.all([
    // only the columns the list shows; lean() skips building full Mongoose documents
    Receipt.find(filter)
      .select('docType receiptNumber date dueDate customerName customerEmail total currency status sharedAt emailedAt emailedTo convertedTo convertedFrom paymentClaim.at paymentClaim.method')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Receipt.countDocuments(filter),
  ]);

  res.json({ receipts, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

// Saved customer: use the one that was picked, or save the one typed in when asked to.
async function linkCustomer(req, input) {
  if (input.customerId) {
    if (!mongoose.isValidObjectId(input.customerId)) throw new HttpError(400, 'Customer is not valid');
    const found = await Customer.findOne({ _id: input.customerId, business: req.business._id });
    if (!found) throw new HttpError(404, 'Customer not found');
    return found._id;
  }
  if (!input.saveCustomer) return undefined;
  const details = customerFromDocument(input);
  const { key, ...fields } = details;
  const existing = await Customer.findOne({ business: req.business._id, key });
  if (existing) {
    // fill in anything that was missing; never overwrite what is saved
    for (const [name, value] of Object.entries(fields)) if (value && !existing[name]) existing[name] = value;
    if (existing.isModified()) await existing.save();
    return existing._id;
  }
  return (await Customer.create({ business: req.business._id, ...details }))._id;
}

router.post('/', async (req, res) => {
  const { customerId, saveCustomer, ...input } = parseReceiptInput(req.body);
  const canLink = planOf(req.user).customers; // saved customers are a Pro feature
  const totals = computeTotals(input.items, input);

  // the Free plan allows one of each document a day
  const plan = planOf(req.user);
  if (plan.dailyPerType) {
    const { usage } = await usageToday(req.user._id);
    if (usage[input.docType] >= plan.dailyPerType) {
      const label = DOC_TYPES[input.docType].noun;
      throw new HttpError(403, `The Free plan allows ${plan.dailyPerType} ${label} a day. You can write more tomorrow, or upgrade for unlimited documents.`, { code: 'plan_limit', docType: input.docType });
    }
  }

  const customer = canLink ? await linkCustomer(req, { ...input, customerId, saveCustomer }) : undefined;
  const { business, receiptNumber } = await nextNumber(req.business._id, input.docType);

  const receipt = await Receipt.create({
    business: business._id,
    receiptNumber,
    currency: business.currency,
    ...input,
    ...totals,
    ...(customer ? { customer } : {}),
  });
  res.status(201).json({ receipt });
});

router.get('/:id', async (req, res) => {
  res.json({ receipt: await findOwned(req) });
});

router.get('/:id/pdf', async (req, res) => {
  const receipt = await findOwned(req, { withSignature: true });
  const business = await Business.findById(req.business._id).select('+logoData +signatureData');
  const pdf = await buildReceiptPdf({ business, receipt, plan: planOf(req.user) });

  res.set({
    'Content-Type': 'application/pdf',
    'Content-Length': pdf.length,
    'Content-Disposition': `inline; filename="${pdfFilename(receipt)}"`,
  });
  res.send(pdf);
});

// Links + ready-made WhatsApp messages: one to send the finished receipt, one to ask the customer to sign it.
router.get('/:id/share', async (req, res) => {
  const receipt = await findOwned(req);
  if (!receipt.shareToken) receipt.shareToken = randomBytes(24).toString('base64url');
  if (!receipt.signedAt && !receipt.signToken) receipt.signToken = randomBytes(24).toString('base64url');
  const payable = receipt.docType === 'invoice' && receipt.status !== 'void' && !receipt.convertedTo;
  if (payable && !receipt.payToken) receipt.payToken = randomBytes(24).toString('base64url');
  if (receipt.isModified()) await receipt.save();

  const phone = normalizePhone(receipt.customerPhone, req.business.country);
  const url = `${publicBaseUrl(req)}/r/${receipt.shareToken}`;
  const message = buildShareMessage({ business: req.business, receipt, url });

  let sign = null;
  if (!receipt.signedAt && receipt.status !== 'void') {
    const signUrl = `${appBaseUrl()}/sign/${receipt.signToken}`;
    sign = { url: signUrl, whatsappUrl: buildWhatsAppUrl(phone, buildSignMessage({ business: req.business, receipt, url: signUrl })) };
  }
  let pay = null;
  if (payable) {
    const payUrl = `${appBaseUrl()}/pay/${receipt.payToken}`;
    pay = { url: payUrl, whatsappUrl: buildWhatsAppUrl(phone, buildPayMessage({ business: req.business, receipt, url: payUrl })) };
  }
  const fileMessage = buildFileMessage({ business: req.business, receipt });
  res.json({
    url,
    message,
    fileMessage,
    fileWhatsappUrl: buildWhatsAppUrl(phone, fileMessage),
    whatsappUrl: buildWhatsAppUrl(phone, message),
    hasPhone: Boolean(phone),
    emailEnabled: isMailConfigured(),
    sign,
    pay,
  });
});

// Signature drawn on the owner's own device (customer signs on the owner's phone). Once, then locked.
router.post('/:id/signature', async (req, res) => {
  const receipt = await findOwned(req);
  if (receipt.status === 'void') throw new HttpError(400, 'A void document cannot be signed');
  const png = parseSignature(req.body?.signature);

  const result = await Receipt.updateOne(
    { _id: receipt._id, signedAt: { $exists: false } },
    { $set: { signatureData: png, signedAt: new Date(), signedVia: 'device' } },
  );
  if (!result.modifiedCount) throw new HttpError(409, 'This document has already been signed');
  res.json({ receipt: await findOwned(req) });
});

// The owner tapped share: remember when, so the receipts list can show "Shared".
router.post('/:id/shared', async (req, res) => {
  const receipt = await findOwned(req);
  receipt.sharedAt = new Date();
  await receipt.save();
  res.json({ receipt });
});

// Email sending is kept for later; the app currently shares through WhatsApp instead.
router.post('/:id/send', async (req, res) => {
  const receipt = await findOwned(req);
  const to = clean(req.body?.email || receipt.customerEmail).toLowerCase();
  if (!EMAIL_RE.test(to)) throw new HttpError(400, 'A valid customer email is needed');
  if (!isMailConfigured()) {
    throw new HttpError(503, 'Email sending is not set up on the server yet. Download the PDF and send it yourself.');
  }

  const business = await Business.findById(req.business._id).select('+logoData +signatureData');
  const pdf = await buildReceiptPdf({ business, receipt, plan: planOf(req.user) });
  await sendReceiptEmail({ to, business, receipt, pdf });

  receipt.emailedTo = to;
  receipt.emailedAt = new Date();
  await receipt.save();
  res.json({ message: `${docConfig(receipt).label} sent to ${to}`, receipt });
});

// A paid invoice becomes a receipt with the same customer, items and total: no retyping.
// The invoice stays on record, marked as paid, and links to the receipt (and back).
router.post('/:id/convert', async (req, res) => {
  const paymentMethod = clean(req.body?.paymentMethod) || 'Cash';
  if (!PAYMENT_METHODS.includes(paymentMethod)) throw new HttpError(400, 'Payment method is not valid');

  // claim the invoice first so a double tap cannot make two receipts
  const invoice = await Receipt.findOneAndUpdate(
    { _id: req.params.id, business: req.business._id, docType: 'invoice', status: 'issued', convertedAt: null },
    { $set: { convertedAt: new Date() } },
    { new: true },
  );
  if (!invoice) {
    const found = await findOwned(req); // 404 when it is not this company's
    if (found.docType !== 'invoice') throw new HttpError(400, 'Only an invoice can be converted');
    if (found.status === 'void') throw new HttpError(400, 'A void invoice cannot be converted');
    throw new HttpError(409, 'This invoice was already converted to a receipt');
  }

  try {
    const { business, receiptNumber } = await nextNumber(req.business._id, 'receipt');
    const receipt = await Receipt.create({
      business: business._id,
      receiptNumber,
      docType: 'receipt',
      currency: invoice.currency,
      customerName: invoice.customerName,
      customerEmail: invoice.customerEmail,
      customerPhone: invoice.customerPhone,
      customerCompany: invoice.customerCompany,
      customerAddress: invoice.customerAddress,
      itemMode: invoice.itemMode,
      items: invoice.items,
      subtotal: invoice.subtotal,
      discount: invoice.discount,
      total: invoice.total,
      notes: invoice.notes,
      customer: invoice.customer,
      vat: invoice.vat,
      taxRate: invoice.taxRate,
      tax: invoice.tax,
      paymentMethod,
      date: new Date(),
      convertedFrom: invoice._id,
    });
    invoice.convertedTo = receipt._id;
    await invoice.save();
    res.status(201).json({ receipt, invoice });
  } catch (err) {
    await Receipt.updateOne({ _id: invoice._id }, { $unset: { convertedAt: '' } }); // let them try again
    throw err;
  }
});

// The customer said they paid and the money did not arrive: clear the claim so the invoice shows as unpaid again.
router.post('/:id/claim/reject', async (req, res) => {
  const receipt = await findOwned(req);
  if (!receipt.paymentClaim?.at) throw new HttpError(400, 'There is no payment claim to reject');
  receipt.paymentClaim = undefined;
  receipt.claimRejectedAt = new Date();
  await receipt.save();
  res.json({ receipt });
});

// Receipts are financial records: void instead of delete.
router.post('/:id/void', async (req, res) => {
  const receipt = await findOwned(req);
  if (receipt.status !== 'void') {
    receipt.status = 'void';
    receipt.voidedAt = new Date();
    await receipt.save();
  }
  res.json({ receipt });
});

export default router;
