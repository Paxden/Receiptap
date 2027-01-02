import { useSetup } from '../setup.jsx';
import Icon from './Icon.jsx';

// Shown in place of a page that needs a company, until the owner adds one.
export default function NeedsCompany() {
  const { openSetup } = useSetup();
  return (
    <section className="card needs-company">
      <Icon name="settings" size={28} />
      <h1>Finish your company details</h1>
      <p className="muted">
        Add your company name, logo and signature once. They print on every receipt, invoice and quotation you write.
      </p>
      <button type="button" className="btn" onClick={openSetup}>
        <Icon name="building" /> Add company details
      </button>
    </section>
  );
}
