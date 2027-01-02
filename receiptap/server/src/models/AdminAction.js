import mongoose from 'mongoose';

// A record of each plan change made from the admin dashboard.
const schema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    adminEmail: String,
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    userEmail: String,
    from: String,
    to: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export default mongoose.model('AdminAction', schema);
