import mongoose from 'mongoose';

// A saved customer of one company. Picking one fills in a new document; their documents are linked
// by Receipt.customer so their totals can be added up.
const customerSchema = new mongoose.Schema(
  {
    business: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    // the contact person
    name: { type: String, required: [true, 'Customer name is required'], trim: true, maxlength: 120 },
    // their business, when they have one
    company: { type: String, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 40 },
    address: { type: String, trim: true, maxlength: 200 },
    notes: { type: String, trim: true, maxlength: 300 },
    // lower-case "name|company": stops the same customer being saved twice
    key: { type: String, required: true },
  },
  { timestamps: true },
);

customerSchema.index({ business: 1, key: 1 }, { unique: true });

export const customerKey = (name, company) => `${String(name || '').trim().toLowerCase()}|${String(company || '').trim().toLowerCase()}`;

export default mongoose.model('Customer', customerSchema);
