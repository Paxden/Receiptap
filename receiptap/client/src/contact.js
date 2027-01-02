// Where people reach the ReceipTap team. Defaults to the main WhatsApp line; override on the client host with
// VITE_CONTACT_WHATSAPP (digits with country code) and VITE_CONTACT_EMAIL. VITE_PRO_PRICE (for example
// "NGN 3,000 a month") is shown on the Pro plan card; leave it empty to show "Ask us for the price".
export const WHATSAPP = String(import.meta.env.VITE_CONTACT_WHATSAPP || '2348131250804').replace(/\D/g, '');
export const WHATSAPP_DISPLAY = WHATSAPP === '2348131250804' ? '0813 125 0804' : `+${WHATSAPP}`;
export const EMAIL = String(import.meta.env.VITE_CONTACT_EMAIL || '').trim();
export const PRO_PRICE = String(import.meta.env.VITE_PRO_PRICE || '').trim();

export const whatsappLink = (text) => `https://wa.me/${WHATSAPP}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const mailLink = (subject, body = '') =>
  `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}`;
