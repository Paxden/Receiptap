import { Router } from 'express';
import Business from '../models/Business.js';
import User from '../models/User.js';
import Receipt from '../models/Receipt.js';
import { HttpError } from '../middleware/errors.js';
import { buildReceiptPdf } from '../utils/pdf.js';
import { parseSignature } from '../utils/signature.js';
import { docConfig, docTypeOf, pdfFilename } from '../utils/docTypes.js';
import { planOf } from '../utils/plans.js';
import { PAYMENT_METHODS } from '../models/Receipt.js';
import { clean } from '../utils/businessInput.js';
import { appBaseUrl } from '../utils/resetToken.js';
import { isMailConfigured, sendPaymentClaimEmail } from '../utils/mailer.js';

// No sign-in here: access is by the long random token in the link the business owner shares.
const router = Router();
const TOKEN_RE = /^[A-Za-z0-9_-]{20,64}$/;
const checkToken = (token) => {
  if (!TOKEN_RE.test(token)) throw new HttpError(404, 'Not found');
};

export async function servePublicPdf(req, res) {
  const { token } = req.params;
  checkToken(token);

  const receipt = await Receipt.findOne({ shareToken: token }).select('+signatureData');
  if (!receipt) throw new HttpError(404, 'Document not found');

  const business = await Business.findById(receipt.business).select('+logoData +signatureData');
  // the company's plan decides which theme and footer the customer sees
  const owner = await User.findById(business.owner).select('plan');
  const pdf = await buildReceiptPdf({ business, receipt, plan: planOf(owner) });

  res.set({
    'Content-Type': 'application/pdf',
    'Content-Length': pdf.length,
    'Content-Disposition': `inline; filename="${pdfFilename(receipt)}"`,
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  res.send(pdf);
}

router.get('/receipts/:token/receipt.pdf', servePublicPdf);

// What the customer sees on the signing page (no contact details, no tokens).
router.get('/sign/:token', async (req, res) => {
  checkToken(req.params.token);
  const receipt = await Receipt.findOne({ signToken: req.params.token });
  if (!receipt) throw new HttpError(404, 'This signing link is not valid');
  const business = await Business.findById(receipt.business);

  res.json({
    businessName: business?.businessName || '',
    docType: docTypeOf(receipt),
    docLabel: docConfig(receipt).label,
    receiptNumber: receipt.receiptNumber,
    customerName: receipt.customerName,
    date: receipt.date,
    items: receipt.items.map((i) => ({ description: i.description, quantity: i.quantity, unit: i.unit || '', unitPrice: i.unitPrice })),
    subtotal: receipt.subtotal,
    discount: receipt.discount,
    total: receipt.total,
    currency: receipt.currency,
    status: receipt.status,
    signed: Boolean(receipt.signedAt),
    signedAt: receipt.signedAt || null,
  });
});

router.post('/sign/:token', async (req, res) => {
  const { token } = req.params;
  checkToken(token);
  const png = parseSignature(req.body?.signature);

  // one atomic step: only an unsigned, valid receipt can take a signature, and only once
  const updated = await Receipt.findOneAndUpdate(
    { signToken: token, signedAt: { $exists: false }, status: 'issued' },
    { $set: { signatureData: png, signedAt: new Date(), signedVia: 'link' } },
  );
  if (!updated) {
    const existing = await Receipt.findOne({ signToken: token });
    if (!existing) throw new HttpError(404, 'This signing link is not valid');
    if (existing.status === 'void') throw new HttpError(400, `This ${docConfig(existing).noun} has been voided and can no longer be signed`);
    throw new HttpError(409, `This ${docConfig(existing).noun} has already been signed`);
  }
  res.json({ message: `Thank you. Your signature has been added to the ${docConfig(updated).noun}.` });
});

// ---- Pay page: what the customer sees, and the "I have paid" button.
async function findPayable(token) {
  checkToken(token);
  const receipt = await Receipt.findOne({ payToken: token, docType: 'invoice' });
  if (!receipt) throw new HttpError(404, 'This payment link is not valid');
  return receipt;
}

router.get('/pay/:token', async (req, res) => {
  const receipt = await findPayable(req.params.token);
  const business = await Business.findById(receipt.business);
  const claim = receipt.paymentClaim?.at ? { at: receipt.paymentClaim.at, method: receipt.paymentClaim.method || '' } : null;
  res.json({
    businessName: business?.businessName || '',
    receiptNumber: receipt.receiptNumber,
    customerName: receipt.customerName,
    date: receipt.date,
    dueDate: receipt.dueDate || null,
    items: receipt.items.map((i) => ({ description: i.description, quantity: i.quantity, unit: i.unit || '', unitPrice: i.unitPrice })),
    subtotal: receipt.subtotal,
    discount: receipt.discount,
    tax: receipt.tax,
    taxRate: receipt.taxRate,
    total: receipt.total,
    currency: receipt.currency,
    bank: { bankName: business?.bankName || '', accountNumber: business?.accountNumber || '', accountName: business?.accountName || '' },
    status: receipt.status === 'void' ? 'void' : receipt.convertedTo ? 'paid' : claim ? 'claimed' : 'unpaid',
    claim,
    pdfUrl: receipt.shareToken ? `/r/${receipt.shareToken}` : null,
  });
});

router.post('/pay/:token/claim', async (req, res) => {
  const { token } = req.params;
  const body = req.body || {};
  const method = clean(body.method) || 'Bank Transfer';
  if (!PAYMENT_METHODS.includes(method)) throw new HttpError(400, 'Payment method is not valid');
  const claim = {
    at: new Date(),
    name: clean(body.name).slice(0, 120),
    method,
    reference: clean(body.reference).slice(0, 80),
    note: clean(body.note).slice(0, 300),
  };

  // one atomic step: only an open invoice with no claim waiting can take one
  const receipt = await Receipt.findOneAndUpdate(
    { payToken: token, docType: 'invoice', status: 'issued', convertedAt: null, 'paymentClaim.at': { $exists: false } },
    { $set: { paymentClaim: claim }, $unset: { claimRejectedAt: '' } },
    { new: true },
  );
  if (!receipt) {
    const existing = await findPayable(token);
    if (existing.status === 'void') throw new HttpError(400, 'This invoice has been voided');
    if (existing.convertedTo || existing.convertedAt) throw new HttpError(409, 'This invoice is already marked as paid');
    throw new HttpError(409, 'You have already told the business you paid. They will confirm soon.');
  }

  // tell the owner by email when email is set up; a failed email never undoes the claim
  try {
    const business = await Business.findById(receipt.business);
    if (business?.email && isMailConfigured()) {
      await sendPaymentClaimEmail({ to: business.email, receipt, claim, link: `${appBaseUrl()}/receipts/${receipt._id}` });
    }
  } catch (err) {
    console.warn('Payment claim email failed:', err.message);
  }
  res.status(201).json({ message: 'Thank you. The business has been told and will confirm your payment.' });
});

export default router;
