import mongoose from 'mongoose';

// The person who signs in. One user can own several companies (see Business).
const userSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 120 },
    email: { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true },
    // free, pro or enterprise: changed by hand for now (npm run set-plan)
    plan: { type: String, enum: ['free', 'pro', 'enterprise'], default: 'free' },
    // chosen right after sign-up: Free starts at once; Pro and Enterprise are requested and switched on by hand
    requestedPlan: { type: String, enum: ['pro', 'enterprise'] },
    planChosenAt: Date,
    // set from the admin dashboard: a suspended person cannot sign in or use the app
    disabled: { type: Boolean, default: false },
    disabledAt: Date,
    password: { type: String, required: true, select: false },
    // password reset: only a hash of the emailed token is stored
    resetTokenHash: { type: String, select: false },
    resetExpires: { type: Date, select: false },
  },
  { timestamps: true },
);

export default mongoose.model('User', userSchema);
