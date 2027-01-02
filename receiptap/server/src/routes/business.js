import { Router } from 'express';
import mongoose from 'mongoose';
import Business from '../models/Business.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadLogo } from '../middleware/upload.js';
import { HttpError } from '../middleware/errors.js';
import { clean, pickProfileFields, readLogo, readOwnerSignature, toPublicBusiness } from '../utils/businessInput.js';
import { planOf, publicPlan } from '../utils/plans.js';
import { publicUser } from '../utils/publicUser.js';
import { usageToday } from '../utils/usage.js';

const router = Router();
router.use(requireAuth);

export const MAX_COMPANIES = 10;
const withFiles = '+logoData +signatureData';

// The signed-in user and every company they own. The app calls this when it opens.
router.get('/', async (req, res) => {
  const list = await Business.find({ owner: req.user._id }).sort({ createdAt: 1 }).select(withFiles);
  res.json({
    user: publicUser(req.user),
    plan: publicPlan(planOf(req.user)),
    businesses: list.map(toPublicBusiness),
  });
});

// The plan and what has been used today, so the app can show "1 of 1 receipts used".
router.get('/plan', async (req, res) => {
  const plan = planOf(req.user);
  res.json({ plan: publicPlan(plan), ...(await usageToday(req.user._id)) });
});

// The plan picked after sign-up. Free starts at once. Pro and Enterprise are only requested: the account
// stays on its current plan until the owner of ReceipTap switches it by hand (npm run set-plan).
router.put('/plan-choice', async (req, res) => {
  const choice = clean(req.body?.plan).toLowerCase();
  if (!['free', 'pro', 'enterprise'].includes(choice)) throw new HttpError(400, 'Choose Free, Pro or Enterprise');
  req.user.planChosenAt = new Date();
  req.user.requestedPlan = choice === 'free' ? undefined : choice;
  await req.user.save();
  res.json({ user: publicUser(req.user), plan: publicPlan(planOf(req.user)) });
});

// themes the plan does not include cannot be chosen
function checkTheme(req, fields) {
  const plan = planOf(req.user);
  if (fields.theme && !plan.themes.includes(fields.theme)) {
    throw new HttpError(403, 'More document themes come with the Pro plan.', { code: 'plan_limit' });
  }
}

// multipart/form-data: text fields + optional `logo` file + optional `signature` (PNG data URL)
router.post('/', uploadLogo, async (req, res) => {
  const body = req.body || {};
  const businessName = clean(body.businessName).slice(0, 120);
  if (!businessName) throw new HttpError(400, 'Company name is required');
  const allowed = Math.min(MAX_COMPANIES, planOf(req.user).companies);
  if ((await Business.countDocuments({ owner: req.user._id })) >= allowed) {
    throw new HttpError(403, allowed === 1 ? 'Your plan includes one company. Several companies come with the Enterprise plan.' : `You can have up to ${allowed} companies`, { code: 'plan_limit' });
  }
  checkTheme(req, pickProfileFields(body));

  const logo = readLogo(req.file);
  const sig = readOwnerSignature(body);
  const created = await Business.create({
    owner: req.user._id,
    businessName,
    ...pickProfileFields(body),
    ...(logo || {}),
    ...(sig?.set ? { signatureData: sig.set } : {}),
  });
  const business = await Business.findById(created._id).select(withFiles);
  res.status(201).json({ business: toPublicBusiness(business) });
});

router.put('/:id', uploadLogo, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Company not found');
  const body = req.body || {};
  const businessName = clean(body.businessName).slice(0, 120);
  if (!businessName) throw new HttpError(400, 'Company name is required');

  const fields = pickProfileFields(body);
  const current = await Business.findOne({ _id: req.params.id, owner: req.user._id }).select('theme');
  if (!current) throw new HttpError(404, 'Company not found');
  // keeping the theme it already has is always fine
  if (fields.theme !== current.theme) checkTheme(req, fields);
  const update = { $set: { businessName, ...fields } };
  const unset = {};
  const logo = readLogo(req.file);
  if (logo) Object.assign(update.$set, logo);
  else if (body.removeLogo === 'true') Object.assign(unset, { logoData: 1, logoType: 1 });
  const sig = readOwnerSignature(body);
  if (sig?.set) update.$set.signatureData = sig.set;
  else if (sig?.unset) unset.signatureData = 1;
  if (Object.keys(unset).length) update.$unset = unset;

  // owner is part of the filter, so nobody can edit someone else's company
  const business = await Business.findOneAndUpdate({ _id: req.params.id, owner: req.user._id }, update, {
    new: true,
    runValidators: true,
  }).select(withFiles);
  if (!business) throw new HttpError(404, 'Company not found');
  res.json({ business: toPublicBusiness(business) });
});

export default router;
