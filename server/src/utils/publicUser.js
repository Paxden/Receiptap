import { isAdminEmail } from './adminStats.js';

// What the app may know about the signed-in user.
export const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  requestedPlan: u.requestedPlan || null,
  isAdmin: isAdminEmail(u.email),
  planChosen: Boolean(u.planChosenAt),
});
