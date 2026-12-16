import Business from '../models/Business.js';
import Receipt from '../models/Receipt.js';
import { DOC_TYPE_KEYS } from './docTypes.js';
import { lagosDayEnd, lagosDayStart } from './plans.js';

// How many of each document the user has written today (Lagos time), across all their companies.
// Voided documents still count, so voiding is not a way round the daily limit.
export async function usageToday(userId, now = new Date()) {
  const ids = await Business.find({ owner: userId }).distinct('_id');
  const rows = ids.length
    ? await Receipt.aggregate([
        { $match: { business: { $in: ids }, createdAt: { $gte: lagosDayStart(now) } } },
        { $group: { _id: '$docType', count: { $sum: 1 } } },
      ])
    : [];
  const usage = {};
  for (const type of DOC_TYPE_KEYS) usage[type] = rows.find((r) => r._id === type)?.count || 0;
  return { usage, resetsAt: lagosDayEnd(now) };
}
