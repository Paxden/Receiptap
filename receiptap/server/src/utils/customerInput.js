import { HttpError } from '../middleware/errors.js';
import { EMAIL_RE, clean } from './businessInput.js';
import { customerKey } from '../models/Customer.js';

export function parseCustomerInput(body = {}) {
  const name = clean(body.name).slice(0, 120);
  if (!name) throw new HttpError(400, 'Customer name is required');
  const email = clean(body.email).toLowerCase();
  if (email && !EMAIL_RE.test(email)) throw new HttpError(400, 'Customer email is not valid');
  const company = clean(body.company).slice(0, 120);
  return {
    name,
    company,
    email,
    phone: clean(body.phone).slice(0, 40),
    address: clean(body.address).slice(0, 200),
    notes: clean(body.notes).slice(0, 300),
    key: customerKey(name, company),
  };
}

// the same details as they are typed on a document
export const customerFromDocument = (input) =>
  parseCustomerInput({
    name: input.customerName,
    company: input.customerCompany,
    email: input.customerEmail,
    phone: input.customerPhone,
    address: input.customerAddress,
  });

export const toPublicCustomer = (c) => ({
  id: c._id,
  name: c.name,
  company: c.company || '',
  email: c.email || '',
  phone: c.phone || '',
  address: c.address || '',
  notes: c.notes || '',
});
