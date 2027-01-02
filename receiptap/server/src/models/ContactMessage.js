import mongoose from 'mongoose';

// A message sent from the landing page contact form. Kept in the database so nothing is lost
// if the notification email cannot be sent.
const contactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 40 },
    topic: { type: String, default: 'general', maxlength: 20 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    handled: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export default mongoose.model('ContactMessage', contactSchema);
