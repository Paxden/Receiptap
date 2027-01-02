import User from '../models/User.js';
import Business from '../models/Business.js';
import Receipt from '../models/Receipt.js';
import Subscriber from '../models/Subscriber.js';
import ContactMessage from '../models/ContactMessage.js';
import AdminAction from '../models/AdminAction.js';
import { escapeRegex } from './adminStats.js';

// Thin database queries for the admin dashboard. Kept in one object so tests can swap them.
const TZ = 'Africa/Lagos';
const since = (days) => new Date(Date.now() - days * 86400000);
const dayOf = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: field, timezone: TZ } });

export const data = {
  usersByPlan: () => User.aggregate([{ $group: { _id: { $ifNull: ['$plan', 'free'] }, count: { $sum: 1 } } }]),
  waitingCount: () => User.countDocuments({ requestedPlan: { $in: ['pro', 'enterprise'] } }),
  userCount: () => User.countDocuments({}),
  businessCount: () => Business.countDocuments({}),
  subscriberCount: () => Subscriber.countDocuments({}),
  unhandledMessages: () => ContactMessage.countDocuments({ handled: { $ne: true } }),
  signupsPerDay: (days) =>
    User.aggregate([
      { $match: { createdAt: { $gte: since(days + 1) } } },
      { $group: { _id: dayOf('$createdAt'), count: { $sum: 1 } } },
      { $project: { _id: 0, day: '$_id', count: 1 } },
    ]),
  docsPerDay: (days) =>
    Receipt.aggregate([
      { $match: { createdAt: { $gte: since(days + 1) } } },
      {
        $group: {
          _id: dayOf('$createdAt'),
          receipt: { $sum: { $cond: [{ $eq: ['$docType', 'receipt'] }, 1, 0] } },
          invoice: { $sum: { $cond: [{ $eq: ['$docType', 'invoice'] }, 1, 0] } },
          quotation: { $sum: { $cond: [{ $eq: ['$docType', 'quotation'] }, 1, 0] } },
        },
      },
      { $project: { _id: 0, day: '$_id', receipt: 1, invoice: 1, quotation: 1 } },
    ]),
  docTotals: () =>
    Receipt.aggregate([
      { $match: { status: { $ne: 'void' } } },
      { $group: { _id: { type: '$docType', currency: '$currency' }, count: { $sum: 1 }, value: { $sum: '$total' } } },
    ]),
  claimsWaiting: () =>
    Receipt.countDocuments({ docType: 'invoice', status: 'issued', 'paymentClaim.at': { $exists: true }, convertedAt: null }),
  async topCompanies(days, limit = 5) {
    const rows = await Receipt.aggregate([
      { $match: { createdAt: { $gte: since(days) } } },
      { $group: { _id: '$business', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: limit },
    ]);
    const names = await Business.find({ _id: { $in: rows.map((r) => r._id) } }).select('businessName');
    const map = new Map(names.map((b) => [String(b._id), b.businessName]));
    return rows.map((r) => ({ name: map.get(String(r._id)) || 'Removed company', count: r.count }));
  },
  async listUsers({ q, plan, waiting, page = 1, limit = 20 }) {
    const filter = {};
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ email: rx }, { name: rx }];
    }
    if (['free', 'pro', 'enterprise'].includes(plan)) filter.plan = plan;
    if (waiting) filter.requestedPlan = { $in: ['pro', 'enterprise'] };
    const total = await User.countDocuments(filter);
    const users = await User.find(filter)
      .sort({ requestedPlan: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('name email plan requestedPlan disabled createdAt');
    const ids = users.map((u) => u._id);
    const biz = await Business.find({ owner: { $in: ids } }).select('_id owner');
    const owners = new Map(biz.map((b) => [String(b._id), String(b.owner)]));
    const counts = await Receipt.aggregate([
      { $match: { business: { $in: biz.map((b) => b._id) } } },
      { $group: { _id: '$business', docs: { $sum: 1 }, last: { $max: '$createdAt' } } },
    ]);
    const perUser = new Map();
    for (const b of biz) perUser.set(String(b.owner), { companies: 0, docs: 0, last: null });
    for (const b of biz) perUser.get(String(b.owner)).companies++;
    for (const c of counts) {
      const s = perUser.get(owners.get(String(c._id)));
      if (!s) continue;
      s.docs += c.docs;
      if (c.last && (!s.last || c.last > s.last)) s.last = c.last;
    }
    return {
      total,
      users: users.map((u) => {
        const s = perUser.get(String(u._id)) || { companies: 0, docs: 0, last: null };
        return {
          id: u._id,
          name: u.name || '',
          email: u.email,
          plan: u.plan || 'free',
          requestedPlan: u.requestedPlan || null,
          suspended: Boolean(u.disabled),
          joined: u.createdAt,
          companies: s.companies,
          documents: s.docs,
          lastActive: s.last,
        };
      }),
    };
  },
  async activeUsers(days) {
    const biz = await Receipt.distinct('business', { createdAt: { $gte: since(days) } });
    const owners = await Business.distinct('owner', { _id: { $in: biz } });
    return owners.length;
  },
  async invoiceStats() {
    const [total, paid, voided, waiting] = await Promise.all([
      Receipt.countDocuments({ docType: 'invoice', status: 'issued' }),
      Receipt.countDocuments({ docType: 'invoice', status: 'issued', convertedAt: { $ne: null } }),
      Receipt.countDocuments({ docType: 'invoice', status: 'void' }),
      Receipt.countDocuments({ docType: 'invoice', status: 'issued', 'paymentClaim.at': { $exists: true }, convertedAt: null }),
    ]);
    return { total, paid, voided, waiting };
  },
  async funnel() {
    const [signedUp, chose, requested, paidPlans, withCompany, withDocs] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ planChosenAt: { $ne: null } }),
      User.countDocuments({ $or: [{ requestedPlan: { $in: ['pro', 'enterprise'] } }, { plan: { $in: ['pro', 'enterprise'] } }] }),
      User.countDocuments({ plan: { $in: ['pro', 'enterprise'] } }),
      Business.distinct('owner').then((a) => a.length),
      Receipt.distinct('business').then((ids) => Business.distinct('owner', { _id: { $in: ids } })).then((a) => a.length),
    ]);
    return { signedUp, chose, withCompany, withDocs, requested, paidPlans };
  },
  async listCompanies({ q, page = 1, limit = 20 }) {
    const filter = q ? { businessName: new RegExp(escapeRegex(q), 'i') } : {};
    const total = await Business.countDocuments(filter);
    const rows = await Business.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('businessName owner phone email createdAt');
    const owners = await User.find({ _id: { $in: rows.map((b) => b.owner) } }).select('email plan disabled');
    const ownerMap = new Map(owners.map((u) => [String(u._id), u]));
    const counts = await Receipt.aggregate([
      { $match: { business: { $in: rows.map((b) => b._id) } } },
      { $group: { _id: '$business', docs: { $sum: 1 }, last: { $max: '$createdAt' } } },
    ]);
    const cMap = new Map(counts.map((c) => [String(c._id), c]));
    return {
      total,
      companies: rows.map((b) => {
        const o = ownerMap.get(String(b.owner));
        const c = cMap.get(String(b._id));
        return {
          id: b._id,
          name: b.businessName,
          phone: b.phone || '',
          ownerEmail: o?.email || '',
          plan: o?.plan || 'free',
          suspended: Boolean(o?.disabled),
          documents: c?.docs || 0,
          lastDocument: c?.last || null,
          created: b.createdAt,
        };
      }),
    };
  },
  subscribers: (limit = 5000) => Subscriber.find({}).sort({ createdAt: -1 }).limit(limit).select('email source createdAt'),
  allUsers: (limit = 5000) => User.find({}).sort({ createdAt: -1 }).limit(limit).select('name email plan requestedPlan disabled createdAt'),
  setDisabled: (id, disabled) =>
    User.findByIdAndUpdate(id, disabled ? { $set: { disabled: true, disabledAt: new Date() } } : { $set: { disabled: false }, $unset: { disabledAt: 1 } }, { new: true }),
  messages: (limit = 50) => ContactMessage.find({}).sort({ createdAt: -1 }).limit(limit),
  markHandled: (id, handled) => ContactMessage.findByIdAndUpdate(id, { $set: { handled } }, { new: true }),
  activity: (limit = 50) => AdminAction.find({}).sort({ createdAt: -1 }).limit(limit),
  findUser: (id) => User.findById(id),
  record: (entry) => AdminAction.create(entry),
};
