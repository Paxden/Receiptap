import { HttpError } from './errors.js';
import { isAdminEmail } from '../utils/adminStats.js';

// After requireAuth: only emails listed in ADMIN_EMAILS get through.
export function requireAdmin(req, _res, next) {
  if (!isAdminEmail(req.user?.email)) throw new HttpError(403, 'Admin access only');
  next();
}
