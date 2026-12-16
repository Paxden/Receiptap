import mongoose from 'mongoose';

// Someone who signed up for the newsletter on the landing page.
const subscriberSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    source: { type: String, default: 'landing', maxlength: 40 },
  },
  { timestamps: true },
);

export default mongoose.model('Subscriber', subscriberSchema);
