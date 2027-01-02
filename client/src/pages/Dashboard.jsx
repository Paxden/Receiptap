import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { canShareFiles, sharePdfFile } from '../shareReceipt.js';
import api, { errorMessage } from '../api.js';
import SendDialog from '../components/SendDialog.jsx';
import { TableSkeleton, Skeleton } from '../components/Skeleton.jsx';
import { useToast } from '../toast.jsx';
import { formatDate, formatMoney, formatMoneyShort } from '../money.js';
import { DOC_TYPES, DOC_TYPE_KEYS, docConfig, pdfName } from '../docTypes.js';

// status as a plain coloured word under the amount
function statusWord(r) {
  if (r.status === 'void') return ['Void', 'bad'];
  if (r.convertedTo) return ['Paid', 'good'];
  if (r.paymentClaim?.at) return ['Payment claimed', 'warn'];
  if (r.sharedAt || r.emailedAt) return [r.sharedAt ? 'Shared' : 'Emailed', 'info'];
  return ['Issued', 'plain'];
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function monthKey(date) {
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? 'Earlier' : `${MONTH_NAMES[d.getMonth()]}, ${d.getFullYear()}`;
}

// Groups the page's documents under month headings, keeping the order the server gave.
function byMonth(list) {
  const groups = [];
  for (const r of list) {
    const key = monthKey(r.date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(r);
    else groups.push({ key, items: [r] });
  }
  return groups;
}

// One history row: customer and document on the left, amount and status on the right.
// Memoised: the list only re-renders the row whose data or busy state changed.
const DocRow = memo(function DocRow({ r, busy, onSend, onOpen }) {
  const noun = docConfig(r).noun;
  const [word, tone] = statusWord(r);
  return (
    <li className="tx-row">
      <Link
        to={`/receipts/${r._id}`}
        className="tx-main"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          onOpen(r._id);
        }}
      >
        <span className="tx-left">
          <strong className="tx-name">{r.customerName}</strong>
          <span className="tx-sub">
            {docConfig(r).label} <span className="code">{r.receiptNumber}</span> · {formatDate(r.date)}
          </span>
        </span>
        <span className="tx-right">
          <strong title={formatMoney(r.total, r.currency)}>{formatMoneyShort(r.total, r.currency)}</strong>
          <span className={`tx-status ${tone}`}>{word}</span>
        </span>
      </Link>
      {r.status !== 'void' && (
        <button
          type="button"
          className="tx-send"
          aria-label={`Send ${noun} ${r.receiptNumber}`}
          disabled={busy}
          onClick={() => onSend(r)}
        >
          <Icon name="share" size={16} />
        </button>
      )}
    </li>
  );
});

export default function Dashboard() {
  const toast = useToast();
  const navigate = useNavigate();
  const openDoc = useCallback((id) => navigate(`/receipts/${id}`), [navigate]);
  const [stats, setStats] = useState(null);
  const [data, setData] = useState({ receipts: [], total: 0, pages: 1 });
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [sending, setSending] = useState(null); // the document whose send dialog is open
  const busyRef = useRef(false); // one share or email at a time, even on a fast double tap

  // totals and the list load at the same time; each request is cancelled if the page changes first
  useEffect(() => {
    const ctrl = new AbortController();
    api
      .get('/receipts/stats', { signal: ctrl.signal })
      .then((res) => setStats(res.data))
      .catch(() => {});
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(
      () => {
        setLoading(true);
        api
          .get('/receipts', { params: { q, page, type }, signal: ctrl.signal })
          .then((res) => {
            setData(res.data);
            setError('');
            setLoading(false);
          })
          .catch((err) => {
            if (ctrl.signal.aborted) return; // a newer search replaced this one
            setError(errorMessage(err));
            setLoading(false);
          });
      },
      q ? 300 : 0, // wait for a pause in typing before searching
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, page, type]);

  // alert: customers who tapped "I have paid" are waiting for confirmation
  const alerted = useRef(false);
  useEffect(() => {
    if (alerted.current) return;
    const waiting = data.receipts.filter((r) => r.paymentClaim?.at && !r.convertedTo).length;
    if (!waiting) return;
    alerted.current = true;
    toast.info(`${waiting} ${waiting === 1 ? 'customer says they have' : 'customers say they have'} paid. Open the invoice to confirm.`);
  }, [data.receipts, toast]);

  const patch = useCallback(
    (id, fields) => setData((d) => ({ ...d, receipts: d.receipts.map((r) => (r._id === id ? { ...r, ...fields } : r)) })),
    [],
  );

  // Send the PDF from the list. Phones get the share sheet with the file attached; computers get the PDF
  // downloaded and WhatsApp opened at the customer's chat. The fallback tab is opened inside the tap.
  const shareWhatsApp = useCallback(
    async (r) => {
      if (busyRef.current) return;
      busyRef.current = true;
      const tab = canShareFiles() ? null : window.open('', '_blank');
      setBusyId(r._id);
      try {
        const [{ data: share }, pdf] = await Promise.all([
          api.get(`/receipts/${r._id}/share`),
          api.get(`/receipts/${r._id}/pdf`, { responseType: 'blob' }),
        ]);
        const result = await sharePdfFile({
          blob: pdf.data,
          filename: pdfName(r),
          text: share.fileMessage,
          fallbackUrl: share.fileWhatsappUrl,
          tab,
        });
        if (result !== 'cancelled') {
          patch(r._id, { sharedAt: new Date().toISOString() }); // show "Shared" now, tell the server in the background
          api.post(`/receipts/${r._id}/shared`).catch(() => {});
        }
        if (result === 'downloaded') toast.info('PDF downloaded. In the WhatsApp chat that opened, tap the paperclip and attach it.');
      } catch (err) {
        tab?.close();
        toast.error(errorMessage(err));
      } finally {
        busyRef.current = false;
        setBusyId(null);
      }
    },
    [patch, toast],
  );

  const emailReceipt = useCallback(
    async (r) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusyId(r._id);
      try {
        const { data: res } = await api.post(`/receipts/${r._id}/send`);
        patch(r._id, { emailedAt: res.receipt.emailedAt, emailedTo: res.receipt.emailedTo });
        toast.success(res.message);
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        busyRef.current = false;
        setBusyId(null);
      }
    },
    [patch, toast],
  );

  const closeSend = useCallback(() => setSending(null), []);
  const convert = useCallback(
    async (r, paymentMethod) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusyId(r._id);
      try {
        const { data: res } = await api.post(`/receipts/${r._id}/convert`, { paymentMethod });
        toast.success(`Receipt ${res.receipt.receiptNumber} created.`);
        setSending(null);
        navigate(`/receipts/${res.receipt._id}`);
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        busyRef.current = false;
        setBusyId(null);
      }
    },
    [navigate, toast],
  );

  return (
    <>
      {sending && (
        <SendDialog
          doc={sending}
          busy={busyId === sending._id}
          onClose={closeSend}
          onWhatsApp={(r) => {
            setSending(null);
            shareWhatsApp(r);
          }}
          onEmail={(r) => {
            setSending(null);
            emailReceipt(r);
          }}
          onConvert={convert}
        />
      )}
      <div className="page-head">
        <h1>Documents</h1>
        <Link to="/documents/new" className="btn">
          <Icon name="plus" /> New document
        </Link>
      </div>

      {!stats && (
        <div className="stats" aria-hidden="true">
          {[0, 1].map((i) => (
            <div key={i} className="card stat stat-skeleton">
              <Skeleton width="40%" height={14} />
              <Skeleton width="60%" height={28} />
              <Skeleton width="30%" height={14} />
            </div>
          ))}
        </div>
      )}
      {stats && (
        <div className="stats">
          <div className="card stat">
            <span className="muted">This month</span>
            <strong title={formatMoney(stats.thisMonth.total, stats.currency)}>{formatMoneyShort(stats.thisMonth.total, stats.currency, 1e9)}</strong>
            <span className="muted">{stats.thisMonth.count} receipts</span>
          </div>
          <div className="card stat">
            <span className="muted">All time</span>
            <strong title={formatMoney(stats.allTime.total, stats.currency)}>{formatMoneyShort(stats.allTime.total, stats.currency, 1e9)}</strong>
            <span className="muted">{stats.allTime.count} receipts</span>
          </div>
        </div>
      )}

      <div className="card">
        <div className="chips" role="group" aria-label="Filter by type">
          {[['', 'All'], ...DOC_TYPE_KEYS.map((k) => [k, DOC_TYPES[k].plural])].map(([key, label]) => (
            <button
              key={key || 'all'}
              type="button"
              className={`chip${type === key ? ' is-on' : ''}`}
              aria-pressed={type === key}
              onClick={() => {
                setType(key);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="search-box">
        <Icon name="search" className="search-icon" />
        <input
          className="search"
          aria-label="Search documents"
          placeholder="Search by customer, email or number"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {loading && data.receipts.length === 0 && <TableSkeleton />}
        {!loading && data.receipts.length === 0 && !error && (
          <p className="muted center pad">
            {q || type ? 'Nothing matches your search.' : 'No documents yet. Create your first one.'}
          </p>
        )}
        {data.receipts.length > 0 && (
          <div className={`tx-list${loading ? ' is-loading' : ''}`}>
            {byMonth(data.receipts).map((g) => (
              <section key={g.key} aria-label={g.key}>
                <h2 className="tx-month">{g.key}</h2>
                <ul className="tx-group">
                  {g.items.map((r) => (
                    <DocRow key={r._id} r={r} busy={busyId === r._id} onSend={setSending} onOpen={openDoc} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {data.pages > 1 && (
          <div className="pager">
            <button className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <Icon name="prev" /> Previous
            </button>
            <span className="muted">
              Page {data.page || page} of {data.pages}
            </span>
            <button className="btn btn-secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
              Next <Icon name="next" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
