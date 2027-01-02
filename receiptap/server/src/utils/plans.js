// The three plans. Everything a plan changes is read from here, so the limits, the screens and the PDF agree.
//   free:       1 receipt, 1 invoice and 1 quotation a day, the Classic theme, one company, no saved customers
//   pro:        unlimited documents, three themes (Classic, Modern, Minimal), customers, one company
//   enterprise: pro, plus the Banner and Side panel themes, several companies, team members and no "Powered by" line (contact us)
import { THEME_KEYS } from './docTypes.js';

// the two designed styles (Banner, Side panel) are Enterprise only
const PRO_THEMES = THEME_KEYS.filter((k) => !['banner', 'panel'].includes(k));

export const PLAN_KEYS = ['free', 'pro', 'enterprise'];

export const PLANS = {
  free: { key: 'free', label: 'Free', dailyPerType: 1, themes: ['classic'], companies: 1, hidePoweredBy: false, team: false, customers: false },
  pro: { key: 'pro', label: 'Pro', dailyPerType: null, themes: PRO_THEMES, companies: 1, hidePoweredBy: false, team: false, customers: true },
  enterprise: { key: 'enterprise', label: 'Enterprise', dailyPerType: null, themes: THEME_KEYS, companies: 10, hidePoweredBy: true, team: true, customers: true },
};

export const planOf = (user) => PLANS[user?.plan] || PLANS.free;

// "a day" runs midnight to midnight in Lagos (UTC+1 all year, no daylight saving)
const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export function lagosDayStart(now = new Date()) {
  const local = now.getTime() + LAGOS_OFFSET_MS;
  return new Date(Math.floor(local / DAY_MS) * DAY_MS - LAGOS_OFFSET_MS);
}
export const lagosDayEnd = (now = new Date()) => new Date(lagosDayStart(now).getTime() + DAY_MS);

// A theme the plan does not include prints as Classic. Called with no plan it changes nothing.
export function themeForPlan(theme, plan) {
  if (!plan) return theme;
  return plan.themes.includes(theme) ? theme : 'classic';
}

export const canHidePoweredBy = (plan) => Boolean(plan?.hidePoweredBy);

// What the app needs to show a plan: sent as JSON, so no Infinity
export function publicPlan(plan) {
  return {
    key: plan.key,
    label: plan.label,
    dailyPerType: plan.dailyPerType,
    themes: plan.themes,
    companies: plan.companies,
    hidePoweredBy: plan.hidePoweredBy,
    team: plan.team,
    customers: plan.customers,
  };
}
