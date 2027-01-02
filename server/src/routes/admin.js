import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/admin.js';
import { HttpError } from '../middleware/errors.js';
import { data } from '../utils/adminData.js';
import { fillDays, planSplit, sumOf, toCsv, pct, isAdminEmail } from '../utils/adminStats.js';

// Owner-only dashboard: numbers about the app, the user list, and plan upgrades.
// It never returns passwords, reset tokens, logos, signatures or what is written on documents.
const router = Router();
router.use(requireAuth, requireAdmin);

const PLANS = ['free', 'pro', 'enterprise'];

router.get('/stats', async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 14, 7), 90);
  const [byPlan, waiting, users, companies, subscribers, messages, signups, docs, totals, claims, top, a7, a30, inv, funnel] = await Promise.all([
    data.usersByPlan(),
    data.waitingCount(),
    data.userCount(),
    data.businessCount(),
    data.subscriberCount(),
    data.unhandledMessages(),
    data.signupsPerDay(days),
    data.docsPerDay(days),
    data.docTotals(),
    data.claimsWaiting(),
    data.topCompanies(30),
    data.activeUsers(7),
    data.activeUsers(30),
    data.invoiceStats(),
    data.funnel(),
  ]);
  const byType = { receipt: 0, invoice: 0, quotation: 0 };
  const value = {};
  for (const t of totals) {
    byType[t._id.type] = (byType[t._id.type] || 0) + t.count;
    const cur = t._id.currency || 'NGN';
    value[cur] = (value[cur] || 0) + (t.value || 0);
  }
  const signupDays = fillDays(signups, days);
  const docDays = fillDays(docs, days, new Date(), ['receipt', 'invoice', 'quotation']);
  res.json({
    days,
    totals: {
      users,
      companies,
      subscribers,
      waiting,
      claimsWaiting: claims,
      newMessages: messages,
      documents: sumOf(Object.entries(byType).map(([, count]) => ({ count }))),
    },
    plans: planSplit(byPlan),
    documentsByType: byType,
    documentValue: value,
    signupsPerDay: signupDays,
    documentsPerDay: docDays,
    signupsInRange: sumOf(signupDays),
    documentsInRange: docDays.reduce((n, d) => n + d.receipt + d.invoice + d.quotation, 0),
    topCompanies: top,
    active: { days7: a7, days30: a30, rate30: pct(a30, users) },
    invoices: { ...inv, paidRate: pct(inv.paid, inv.total) },
    funnel,
    paidShare: pct(funnel.paidPlans, users),
    perUser: { companies: users ? Math.round((companies / users) * 10) / 10 : 0, documents: users ? Math.round((sumOf(Object.entries(byType).map(([, count]) => ({ count }))) / users) * 10) / 10 : 0 },
  });
});

router.get('/users', async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const out = await data.listUsers({
    q: String(req.query.q || '').trim().slice(0, 80),
    plan: String(req.query.plan || ''),
    waiting: req.query.waiting === '1' || req.query.waiting === 'true',
    page,
    limit: 20,
  });
  res.json({ ...out, page, pages: Math.max(Math.ceil(out.total / 20), 1) });
});

router.put('/users/:id/plan', async (req, res) => {
  const plan = String(req.body?.plan || '').toLowerCase();
  if (!PLANS.includes(plan)) throw new HttpError(400, 'Plan must be free, pro or enterprise');
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'User is not valid');
  const user = await data.findUser(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  const from = user.plan || 'free';
  user.plan = plan;
  user.requestedPlan = undefined;
  await user.save();
  await data.record({ admin: req.user._id, adminEmail: req.user.email, user: user._id, userEmail: user.email, from, to: plan });
  res.json({ id: user._id, email: user.email, plan, requestedPlan: null, from });
});

router.put('/users/:id/status', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'User is not valid');
  const disabled = Boolean(req.body?.disabled);
  const user = await data.findUser(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (String(user._id) === String(req.user._id)) throw new HttpError(400, 'You cannot suspend your own account');
  if (isAdminEmail(user.email)) throw new HttpError(400, 'Admin accounts cannot be suspended here');
  await data.setDisabled(user._id, disabled);
  await data.record({ admin: req.user._id, adminEmail: req.user.email, user: user._id, userEmail: user.email, from: disabled ? 'active' : 'suspended', to: disabled ? 'suspended' : 'active' });
  res.json({ id: user._id, email: user.email, suspended: disabled });
});

router.get('/companies', async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const out = await data.listCompanies({ q: String(req.query.q || '').trim().slice(0, 80), page, limit: 20 });
  res.json({ ...out, page, pages: Math.max(Math.ceil(out.total / 20), 1) });
});

router.get('/subscribers', async (_req, res) => {
  const rows = await data.subscribers(200);
  res.json({ subscribers: rows.map((r) => ({ id: r._id, email: r.email, source: r.source || '', joined: r.createdAt })) });
});

// Downloads. The app fetches these with the sign-in header and saves the result as a file.
router.get('/export/:what', async (req, res) => {
  let csv;
  if (req.params.what === 'subscribers') {
    const rows = await data.subscribers();
    csv = toCsv(rows, [['email', 'Email'], ['source', 'Source'], ['createdAt', 'Joined']]);
  } else if (req.params.what === 'users') {
    const rows = (await data.allUsers()).map((u) => ({ name: u.name, email: u.email, plan: u.plan || 'free', requested: u.requestedPlan || '', suspended: u.disabled ? 'yes' : 'no', createdAt: u.createdAt }));
    csv = toCsv(rows, [['name', 'Name'], ['email', 'Email'], ['plan', 'Plan'], ['requested', 'Asked for'], ['suspended', 'Suspended'], ['createdAt', 'Joined']]);
  } else {
    throw new HttpError(404, 'Nothing to export');
  }
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="receiptap-${req.params.what}.csv"`);
  res.send(`\uFEFF${csv}`);
});

router.get('/messages', async (_req, res) => {
  const rows = await data.messages();
  res.json({
    messages: rows.map((m) => ({
      id: m._id,
      name: m.name,
      email: m.email,
      phone: m.phone || '',
      topic: m.topic || '',
      message: m.message,
      handled: Boolean(m.handled),
      createdAt: m.createdAt,
    })),
  });
});

router.put('/messages/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Message is not valid');
  const m = await data.markHandled(req.params.id, Boolean(req.body?.handled));
  if (!m) throw new HttpError(404, 'Message not found');
  res.json({ id: m._id, handled: Boolean(m.handled) });
});

router.get('/activity', async (_req, res) => {
  const rows = await data.activity();
  res.json({
    actions: rows.map((a) => ({ id: a._id, admin: a.adminEmail, user: a.userEmail, from: a.from, to: a.to, at: a.createdAt })),
  });
});

export default router;
