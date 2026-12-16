import { useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { addDaysLocal, computeTotals, formatMoney, todayLocal } from '../money.js';
import { DOC_TYPES } from '../docTypes.js';
import { amountInWords } from '../words.js';

import { PAYMENT_METHODS } from '../paymentMethods.js';
// amounts inside the table drop the currency code (it is in the column heading) so phones have room
const plain = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const emptyDraft = (gold) => (gold ? { description: '', quantity: '', karat: '', rate: '' } : { description: '', quantity: '1', unit: '', unitPrice: '' });
// gold rows are weight (g) x karat x price per karat; keep it in step with the server and PDF
const six = (n) => Math.round((Number(n) + Number.EPSILON) * 1e6) / 1e6;
const asLines = (list, gold) => (gold ? list.map((i) => ({ quantity: i.quantity, unitPrice: six(Number(i.karat) * Number(i.rate)) })) : list);
const fmtG = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 });
// suggestions only: the field accepts anything (50 kg, 12 bags, 3 hrs...)
const UNIT_SUGGESTIONS = ['pcs', 'kg', 'g', 'litres', 'yards', 'metres', 'bags', 'cartons', 'boxes', 'pairs', 'sets', 'hrs', 'days'];

// Write the customer and payment details, add items one at a time into a table, then submit.
// `customers` is the company's saved customers; leave it out (guest mode) and the saved-customer controls are hidden.
export default function ReceiptForm({ docType = 'receipt', itemMode = 'standard', currency, heading, onSubmit, busy, error, submitLabel, customers = null }) {
  const t = DOC_TYPES[docType];
  const gold = itemMode === 'gold';
  const [form, setForm] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    customerCompany: '',
    customerAddress: '',
    paymentMethod: 'Cash',
    discount: '',
    notes: '',
    vat: false,
    taxRate: '7.5',
    date: todayLocal(),
    dueDate: t.defaultDays ? addDaysLocal(t.defaultDays) : '',
  });
  const [customerId, setCustomerId] = useState('');
  const [saveCustomer, setSaveCustomer] = useState(true);
  const [items, setItems] = useState([]);
  const [draft, setDraft] = useState(() => emptyDraft(gold));
  const [editing, setEditing] = useState(null); // index of the row being edited
  const [itemError, setItemError] = useState('');

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));
  // typing a different name or company means it is not the saved customer any more
  const setWho = (key) => (e) => {
    setCustomerId('');
    set(key)(e);
  };
  function pickCustomer(e) {
    const id = e.target.value;
    setCustomerId(id);
    const c = (customers || []).find((x) => x.id === id);
    if (!c) return;
    setForm((prev) => ({ ...prev, customerName: c.name, customerCompany: c.company, customerEmail: c.email, customerPhone: c.phone, customerAddress: c.address }));
  }
  const setField = (key) => (e) => setDraft((prev) => ({ ...prev, [key]: e.target.value }));

  const totals = useMemo(
    () => computeTotals(asLines(items, gold), { discount: Number(form.discount) || 0, taxRate: form.vat ? Number(form.taxRate) || 0 : 0 }),
    [items, gold, form.discount, form.vat, form.taxRate],
  );
  const totalWeight = useMemo(() => items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0), [items]);
  const rowTotal = (it) => Number(it.quantity) * six(Number(it.karat) * Number(it.rate));
  const draftTotal = gold ? Number(draft.quantity) * six(Number(draft.karat) * Number(draft.rate)) : 0;

  // Returns the new list, or null (and shows why) when the draft row is not valid yet.
  function commitDraft() {
    const description = draft.description.trim();
    const quantity = Number(draft.quantity);
    // a blank description in gold mode repeats the row above, like a merged cell on paper
    if (!description && !(gold && items.length > 0)) return setItemError('Enter the item or service.'), null;
    if (gold ? !(quantity > 0) : draft.quantity === '' || !(quantity >= 0)) return setItemError(gold ? 'Enter the weight in grams.' : 'Enter the quantity (0 is allowed).'), null;
    let row;
    if (gold) {
      if (!(Number(draft.karat) > 0)) return setItemError('Enter the karat.'), null;
      if (draft.rate === '' || !(Number(draft.rate) >= 0)) return setItemError('Enter the price per karat.'), null;
      row = { description, quantity: draft.quantity, karat: draft.karat, rate: draft.rate };
    } else {
      if (draft.unitPrice === '' || !(Number(draft.unitPrice) >= 0)) return setItemError('Enter the price.'), null;
      row = { description, quantity: draft.quantity, unit: draft.unit.trim(), unitPrice: draft.unitPrice };
    }
    setItemError('');
    const next = editing === null ? [...items, row] : items.map((it, i) => (i === editing ? row : it));
    setItems(next);
    // gold rows are usually the same product, so keep the rate for the next row
    setDraft(gold ? { ...emptyDraft(true), rate: draft.rate } : emptyDraft(false));
    setEditing(null);
    return next;
  }

  function onDraftKey(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft();
    }
  }

  function editRow(i) {
    setDraft(items[i]);
    setEditing(i);
    setItemError('');
  }

  function removeRow(i) {
    setItems((prev) => prev.filter((_, idx) => idx !== i));
    if (editing === i) {
      setEditing(null);
      setDraft(emptyDraft(gold));
    }
  }

  function submit(e) {
    e.preventDefault();
    let list = items;
    // an item typed but not added yet should not be lost
    if (draft.description.trim() || (gold ? draft.quantity !== '' : draft.unitPrice !== '')) {
      list = commitDraft();
      if (!list) return;
    }
    if (list.length === 0) return setItemError('Add at least one item.');
    if (form.vat && !(Number(form.taxRate) > 0 && Number(form.taxRate) <= 100)) return setItemError('VAT rate must be between 0 and 100.');
    const { paymentMethod, dueDate, vat, taxRate, ...rest } = form;
    onSubmit({
      ...rest,
      docType,
      itemMode,
      items: list,
      vat,
      ...(vat ? { taxRate: Number(taxRate) } : {}),
      ...(customers ? (customerId ? { customerId } : { saveCustomer }) : {}),
      ...(docType === 'receipt' ? { paymentMethod } : { dueDate }),
    });
  }

  return (
    <form onSubmit={submit} className="card narrow form">
      <h1>{heading}</h1>

      <fieldset>
        <legend>Customer</legend>
        <div className="grid">
          {customers && customers.length > 0 && (
            <label className="span-2">
              Saved customer
              <select value={customerId} onChange={pickCustomer}>
                <option value="">Type a new customer below</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.company ? ` (${c.company})` : ''}
                  </option>
                ))}
              </select>
              <span className="hint">Picking one fills in the details below.</span>
            </label>
          )}
          <label className="span-2">
            Customer name *
            <input value={form.customerName} onChange={setWho('customerName')} required maxLength={120} />
          </label>
          <label className="span-2">
            Company (optional)
            <input value={form.customerCompany} onChange={setWho('customerCompany')} maxLength={120} />
          </label>
          <label>
            Email
            <input type="email" value={form.customerEmail} onChange={set('customerEmail')} />
          </label>
          <label>
            Phone
            <input value={form.customerPhone} onChange={set('customerPhone')} maxLength={40} />
          </label>
          <label className="span-2">
            Address
            <input value={form.customerAddress} onChange={set('customerAddress')} maxLength={200} />
          </label>
          {customers && !customerId && (
            <label className="check span-2">
              <input type="checkbox" checked={saveCustomer} onChange={(e) => setSaveCustomer(e.target.checked)} />
              Save this customer for next time
            </label>
          )}
        </div>
      </fieldset>

      <fieldset>
        <legend>Items sold</legend>
        <div className={`item-entry${gold ? ' gold' : ''}`}>
          <label className="item-desc">
            {gold ? (items.length ? 'Description (blank repeats the row above)' : 'Description') : 'Item or service'}
            <input value={draft.description} onChange={setField('description')} onKeyDown={onDraftKey} maxLength={200} />
          </label>
          {gold ? (
            <>
              <label className="item-qty">
                Weight (g)
                <input type="number" inputMode="decimal" min="0" step="any" value={draft.quantity} onChange={setField('quantity')} onKeyDown={onDraftKey} />
              </label>
              <label className="item-qty">
                Karat
                <input type="number" inputMode="decimal" min="0" step="any" value={draft.karat} onChange={setField('karat')} onKeyDown={onDraftKey} />
              </label>
              <label className="item-price">
                Price per karat ({currency})
                <input type="number" inputMode="decimal" min="0" step="any" value={draft.rate} onChange={setField('rate')} onKeyDown={onDraftKey} />
              </label>
              <p className="live-total" aria-live="polite">
                Row total <strong>{plain(draftTotal || 0)}</strong>
              </p>
            </>
          ) : (
            <>
            <label className="item-qty">
              Qty
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={draft.quantity}
                onChange={setField('quantity')}
                onKeyDown={onDraftKey}
              />
            </label>
            <label className="item-unit">
              Unit
              <input
                list="unit-options"
                value={draft.unit}
                onChange={setField('unit')}
                onKeyDown={onDraftKey}
                maxLength={20}
                placeholder="pcs, kg…"
                autoComplete="off"
              />
              <datalist id="unit-options">
                {UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </label>
            <label className="item-price">
              Price ({currency})
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={draft.unitPrice}
                onChange={setField('unitPrice')}
                onKeyDown={onDraftKey}
              />
            </label>
            </>
          )}
          <button type="button" className="btn btn-secondary item-add" onClick={commitDraft} disabled={items.length >= 50 && editing === null}>
            <Icon name={editing === null ? 'plus' : 'check'} /> {editing === null ? 'Add item' : 'Update item'}
          </button>
        </div>
        {itemError && (
          <p className="error" role="alert">
            {itemError}
          </p>
        )}

        <div className="table-wrap">
          <table className="items-table">
            <caption className="sr-only">Items added to this document</caption>
            <thead>
              <tr>
                <th scope="col">S/N</th>
                <th scope="col">Description</th>
                {gold ? (
                  <>
                    <th scope="col" className="num">Weight (g)</th>
                    <th scope="col" className="num">Karat</th>
                    <th scope="col" className="num">Price / karat</th>
                    <th scope="col" className="num">Total</th>
                  </>
                ) : (
                  <>
                    <th scope="col" className="num">Qty</th>
                    <th scope="col" className="num">Price ({currency})</th>
                    <th scope="col" className="num">Total</th>
                  </>
                )}
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={gold ? 8 : 6} className="empty-row">
                    No items yet. Fill in the item above and tap Add item.
                  </td>
                </tr>
              )}
              {items.map((it, i) => (
                <tr key={i} className={editing === i ? 'is-editing' : ''}>
                  <td>{i + 1}</td>
                  <td>{it.description || <span className="muted">″ same as above</span>}</td>
                  {gold ? (
                    <>
                      <td className="num">{fmtG(it.quantity)}</td>
                      <td className="num">{it.karat}</td>
                      <td className="num">{plain(it.rate)}</td>
                      <td className="num">{plain(rowTotal(it))}</td>
                    </>
                  ) : (
                    <>
                      <td className="num">{it.unit ? `${it.quantity} ${it.unit}` : it.quantity}</td>
                      <td className="num">{plain(it.unitPrice)}</td>
                      <td className="num">{plain((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0))}</td>
                    </>
                  )}
                  <td className="row-actions">
                    <button type="button" className="icon-btn" aria-label={`Edit item ${i + 1}`} title="Edit" onClick={() => editRow(i)}>
                      <Icon name="edit" />
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Remove item ${i + 1}`} title="Remove" onClick={() => removeRow(i)}>
                      <Icon name="close" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>

      <fieldset>
        <legend>{docType === 'receipt' ? 'Payment' : 'Dates and discount'}</legend>
        <div className="grid">
          {docType === 'receipt' ? (
            <label>
              Payment method
              <select value={form.paymentMethod} onChange={set('paymentMethod')}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              {t.dateLabel}
              <input type="date" value={form.dueDate} min={form.date} onChange={set('dueDate')} />
            </label>
          )}
          <label>
            Date
            <input type="date" value={form.date} onChange={set('date')} required />
          </label>
          <label>
            Discount ({currency})
            <input type="number" min="0" step="any" value={form.discount} onChange={set('discount')} />
          </label>
          <label className="check span-2">
            <input
              type="checkbox"
              checked={form.vat}
              onChange={(e) => setForm((prev) => ({ ...prev, vat: e.target.checked }))}
            />
            Add VAT to this {t.noun}
          </label>
          {form.vat && (
            <label>
              VAT rate (%)
              <input type="number" inputMode="decimal" min="0" max="100" step="any" value={form.taxRate} onChange={set('taxRate')} />
            </label>
          )}
          <label className="span-2">
            Notes (optional)
            <textarea rows={2} maxLength={500} value={form.notes} onChange={set('notes')} />
          </label>
        </div>
      </fieldset>

      <div className="totals">
        {gold && items.length > 0 && (
          <div>
            <span>Total weight</span>
            <span>{fmtG(totalWeight)} g</span>
          </div>
        )}
        <div>
          <span>Subtotal</span>
          <span>{formatMoney(totals.subtotal, currency)}</span>
        </div>
        {totals.discount > 0 && (
          <div>
            <span>Discount</span>
            <span>-{formatMoney(totals.discount, currency)}</span>
          </div>
        )}
        {totals.tax > 0 && (
          <div>
            <span>VAT ({totals.taxRate}%)</span>
            <span>{formatMoney(totals.tax, currency)}</span>
          </div>
        )}
        <div className="grand">
          <span>{t.totalLabel}</span>
          <span>{formatMoney(totals.total, currency)}</span>
        </div>
        <p className="in-words">{amountInWords(totals.total, currency)}</p>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>
        <Icon name={t.icon} /> {busy ? 'Please wait…' : submitLabel}
      </button>
    </form>
  );
}
