import Reveal from './Reveal.jsx';

const ITEMS = [
  ['Is ReceipTap really free?', 'Yes. The free plan lets you write 1 receipt, 1 invoice and 1 quotation every day, with the Classic style, at no cost. The count starts again at midnight, Lagos time.'],
  ['Does my customer need an account?', 'No. They receive a PDF on WhatsApp or by email and open it like any other file.'],
  ['What is the difference between a receipt, an invoice and a quotation?', 'A quotation is a price you offer before the sale. An invoice asks for payment. A receipt confirms that payment was made. You can turn an invoice into a receipt once it is paid.'],
  ['Can I add VAT?', 'Yes, per document. VAT is off by default. Switch it on and ReceipTap adds 7.5% and works out the total for you.'],
  ['Can I use my logo and bank details?', 'Yes. Add them once in Settings and they appear on every PDF.'],
  ['Can I run more than one business?', 'Several companies in one account come with the Enterprise plan. Free and Pro accounts have one company.'],
  ['How do I upgrade?', 'Message us on WhatsApp or use the contact form below. We confirm the plan with you and switch it on your account.'],
  ['Who can see my documents?', 'Only you, through your account, and anyone you send a document to. Documents written in guest mode are not saved on our servers.'],
];

export default function Faq() {
  return (
    <section className="lp-section lp-section-paper" id="faq" aria-labelledby="faq-h">
      <div className="lp-wrap lp-narrow">
        <Reveal as="h2" id="faq-h">
          Questions people ask
        </Reveal>
        <div className="lp-faq">
          {ITEMS.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
