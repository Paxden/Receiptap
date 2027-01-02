// Change a user's plan by hand (there is no online payment yet).
//
//   node scripts/set-plan.js you@example.com pro
//   node scripts/set-plan.js you@example.com free
//   node scripts/set-plan.js you@example.com enterprise
//   node scripts/set-plan.js --list            shows every user who is not on Free
//
// Run it where MONGODB_URI is set (your server/.env locally, or a Render shell).
import 'dotenv/config';
import mongoose from 'mongoose';

const PLANS = ['free', 'pro', 'enterprise'];
const args = process.argv.slice(2);
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/receiptap';

if (!args.length || (args[0] !== '--list' && args.length < 2)) {
  console.log('Usage: node scripts/set-plan.js <email> <free|pro|enterprise>\n       node scripts/set-plan.js --list');
  process.exit(1);
}

await mongoose.connect(uri);
const users = mongoose.connection.db.collection('users');

if (args[0] === '--list') {
  const paid = await users.find({ plan: { $in: ['pro', 'enterprise'] } }).project({ email: 1, name: 1, plan: 1 }).toArray();
  if (!paid.length) console.log('Everyone is on the Free plan.');
  for (const u of paid) console.log(`${u.plan.padEnd(10)} ${u.email}  (${u.name || 'no name'})`);
  const waiting = await users.find({ requestedPlan: { $in: ['pro', 'enterprise'] } }).project({ email: 1, name: 1, plan: 1, requestedPlan: 1 }).toArray();
  if (waiting.length) console.log('\nWaiting for a plan (asked for it after sign-up):');
  for (const u of waiting) console.log(`${String(u.requestedPlan).padEnd(10)} ${u.email}  (${u.name || 'no name'}, on ${u.plan || 'free'} now)`);
} else {
  const email = args[0].toLowerCase().trim();
  const plan = args[1].toLowerCase().trim();
  if (!PLANS.includes(plan)) {
    console.log(`Plan must be one of: ${PLANS.join(', ')}`);
    process.exitCode = 1;
  } else {
    const result = await users.updateOne({ email }, { $set: { plan }, $unset: { requestedPlan: '' } });
    if (!result.matchedCount) {
      console.log(`No account with the email ${email}`);
      process.exitCode = 1;
    } else {
      console.log(`${email} is now on the ${plan} plan.`);
    }
  }
}
await mongoose.disconnect();
