# ReceipTap: digital receipts for business owners

Business owners register with their logo and business details, write receipts for customers, and send them as PDFs. The logo and details appear on every receipt automatically.

**Stack:** MongoDB, Express 5, React 19 (Vite), Node. PDFs are generated on the server with PDFKit; receipts are shared with customers on WhatsApp (email sending is built in but optional).

## Features

- Register / sign in (JWT, bcrypt-hashed passwords)
- Upload a logo (PNG/JPG, max 1MB) at registration; change it later in Settings
- Business profile: name, address, phone, website, RC/Tax ID, currency, receipt number prefix, footer message
- Create receipts: customer, line items, discount, tax/VAT %, payment method, notes
- Live totals while typing (same maths as the PDF)
- Branded PDF preview, download, and one-tap sharing to the customer on WhatsApp (a private link to the PDF)
- Sequential receipt numbers per business (e.g. `AMK-00001`)
- Search, pagination, monthly / all-time sales on the dashboard
- Void a receipt instead of deleting it (stays on record, marked VOID, excluded from totals)

## Companies, signature and gold layout

- One account can own up to 10 companies. After sign-up a setup dialog asks for the first company (and offers to add more). Switch company from the top bar; New document asks which company, then the type.
- Each company has its own logo, drawn owner signature (with name and title), bank details, numbering, PDF theme and item layout. The API for this is `/api/businesses`; the active company is sent as the `X-Business-Id` header.
- A company set to "Gold and weighed goods" writes items as weight (g) x karat x price per karat, with total weight and a payment details block on the PDF. Customers can have a company and address.
- Guest mode still works as before (no account, no signature).
- Receipts, invoices and quotations. Numbers read `ZSR-2026-00001` (receipt prefix), `ZSI-2026-00001` (invoice) and `ZSQ-2026-00001` (quotation): the year is added for you and each count restarts every year.
- VAT is optional on each document (off by default, 7.5% unless you change it). The total is also printed in words.
- Quantity and unit cost may be 0.
- **Convert to receipt** on an invoice makes a receipt with the same customer, items and total (`POST /api/receipts/:id/convert`) and marks the invoice paid.
- `PDF_CREDIT` in `server/.env` changes the credit line on PDFs; leave it empty to print none.

## Run it (Windows PowerShell)

Requirements: Node 20+ and MongoDB (local install, or a free MongoDB Atlas connection string).

```powershell
npm install                          # root tools (concurrently)
npm run setup                        # installs server and client dependencies
Copy-Item server\.env.example server\.env
notepad server\.env                  # set JWT_SECRET (and MONGODB_URI if not local)
npm test                             # server tests
npm run lint
npm run dev                          # API on :5000, web app on http://localhost:5173
```

## Guest mode and password reset

- **Continue as guest** (on the sign-in and register pages): write a receipt with no account. Business details are remembered in the browser only, the server builds the PDF and keeps nothing, and the guest endpoint is rate limited (30 per hour per IP). Guests download the PDF and attach it in WhatsApp (phones can use Share PDF).
- **Forgot password**: emails a single-use link that expires in 1 hour. Only a hash of the token is stored, and the reply is the same whether or not the email is registered. It needs email set up (see Gmail setup); without it the request is accepted but nothing is sent. The link points at `APP_URL`, or the first entry of `CLIENT_URL` if `APP_URL` is not set.
- Registration asks for the password twice.

## Customer signature

On a receipt, **Ask customer to sign** sends a WhatsApp message with a link (`/sign/<token>` on the web app). The customer sees the items and total, draws a signature with a finger or mouse, and it is added to the receipt PDF. **Sign on this device** lets the customer sign on the owner's phone instead. A receipt can be signed once and is then locked; voided receipts cannot be signed. The signing link uses `APP_URL`, or the first `CLIENT_URL`. Signatures are small PNGs stored with the receipt and are never included in list responses.

## WhatsApp sharing

**Send PDF on WhatsApp** sends the receipt as a file, not a link.

- **Phones:** the share sheet opens with the PDF attached. Choose WhatsApp, then the customer.
- **Computers:** the PDF downloads and WhatsApp opens at the customer's chat (number taken from the receipt and converted using the business's country). Tap the paperclip and attach the PDF.
- The same button is the share icon on each row of the receipts list, so a receipt can be sent again any time.
- Under "Send a link instead" there is a link message and a Copy link button. Those use a short private link (`/r/<token>`) that needs no login. Set `PUBLIC_API_URL` if your API has a custom domain.

WhatsApp does not let a website put a file into a chat on its own: a link can only carry text. Delivering the file automatically with no tap from the owner needs the paid WhatsApp Business Cloud API (a Meta business account, a dedicated number and approved message templates).

## Gmail setup (email from your own Gmail, works on Render free)

Gmail SMTP does not work on Render's free tier (ports 465/587 are blocked), so the app uses the **Gmail API** over HTTPS instead. One-time setup, about 10 minutes:

1. Go to console.cloud.google.com, create a project, then **APIs & Services > Library > Gmail API > Enable**.
2. **OAuth consent screen**: choose External, fill the app name and your email. Under Audience click **Publish app** (status "In production"). If you leave it on "Testing", Google expires the refresh token after 7 days.
3. **Credentials > Create credentials > OAuth client ID > Web application**. Add `https://developers.google.com/oauthplayground` as an authorised redirect URI. Copy the client ID and secret.
4. Open developers.google.com/oauthplayground, click the gear icon, tick **Use your own OAuth credentials** and paste the ID and secret. In Step 1 enter the scope `https://www.googleapis.com/auth/gmail.send`, click Authorize and sign in with the Gmail account. Google shows an "unverified app" warning because it is your own app: Advanced > Continue. In Step 2 click **Exchange authorization code for tokens** and copy the **refresh token**.
5. Set on the server (Render > Environment): `GMAIL_USER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`.

Emails come from that Gmail address with the business's own email as Reply-To. A personal Gmail account can send roughly 500 emails a day. If Gmail is configured it is used first, then Brevo, then SMTP.

## Other email options

"Send to customer" needs one of two settings in `server/.env`. Without either, the app still works: owners download the PDF and send it themselves, and the app says email isn't set up.

**Option A: Brevo HTTP API (recommended, and the only one that works on Render's free tier).** Render blocks SMTP ports on free web services, but the Brevo API runs over HTTPS.

1. Create a free account at brevo.com (the free plan allows 300 emails a day).
2. Settings > SMTP & API > API keys > generate a key. Put it in `BREVO_API_KEY`.
3. Senders, Domains & Dedicated IPs > Senders > add the email address you want receipts to come from and verify it by clicking the link Brevo emails you.
4. Put that same address in `MAIL_FROM`.

**Option B: SMTP** (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`): fine locally, on a VPS or a paid Render instance. Gmail needs an App Password.

If `BREVO_API_KEY` is set it is used; otherwise SMTP is used. Either way the email comes from your address with the business's own email as **Reply-To**, so customers' replies go to the business owner, and the PDF is attached.

## Project layout

```
server/src
  models/       Business.js, Receipt.js
  routes/       auth.js, business.js, receipts.js
  middleware/   auth (JWT), upload (logo), errors
  utils/        pdf.js (receipt layout), mailer.js, money.js, validation
server/test     node:test unit tests (maths, validation, PDF generation)
client/src
  pages/        Login, Register, Dashboard, NewReceipt, ReceiptView, Settings
  components/   BusinessForm (shared by Register and Settings)
```

## API summary

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | JSON `{ name, email, password, confirmPassword }`, creates the account only |
| POST | `/api/auth/login` | JSON `{ email, password }` |
| GET / POST / PUT | `/api/businesses`, `/api/businesses/:id` | companies (multipart, `signature` PNG data URL, `removeSignature`, `removeLogo`) |
| GET | `/api/receipts` | list (`?q=&page=`) |
| GET | `/api/receipts/stats` | this month / all-time totals |
| POST | `/api/receipts` | create |
| GET | `/api/receipts/:id/pdf` | the PDF |
| POST | `/api/auth/forgot` | `{ email }` sends a reset link |
| POST | `/api/auth/reset` | `{ token, password, confirmPassword }` |
| POST | `/api/guest/receipt` | multipart business + `receipt` JSON, returns a PDF, nothing stored |
| POST | `/api/receipts/:id/signature` | signature drawn on the owner's device |
| GET | `/api/public/sign/:token`, POST same | customer signing page data / submit signature |
| GET | `/r/:token` | short public link to the PDF |
| GET | `/api/receipts/:id/share` | share link + WhatsApp URL |
| POST | `/api/receipts/:id/shared` | record that it was shared |
| GET | `/api/public/receipts/:token/receipt.pdf` | public PDF by token |
| POST | `/api/receipts/:id/send` | email the PDF (`{ email }` optional override) |
| POST | `/api/receipts/:id/void` | void |

## Design

The look is documented in [`DESIGN.md`](DESIGN.md): cream `#f0e8d8` (60%), navy `#1b3350` (30%), red `#f03a2a` (10%), Bricolage Grotesque + Hanken Grotesk (self-hosted, no external font requests). All colours are CSS variables at the top of `client/src/styles.css`. Brand red is used for graphics only; text-bearing red uses a darker shade (`--red-deep`) so it passes WCAG AA.

## Deploying (one server, simplest)

```powershell
npm run build                                  # builds client/dist
$env:NODE_ENV = "production"                   # PowerShell; on Linux: NODE_ENV=production
npm start                                      # serves the API and the web app on PORT (default 5000)
```

In production mode the server also serves `client/dist` (with long-lived caching for hashed assets), adds strict security headers, trusts one proxy hop for correct rate limiting, refuses to start with a placeholder `JWT_SECRET`, and shuts down cleanly on SIGTERM. Set `CLIENT_URL` to your public site URL.

## Deploying (split: static site + API)

- Build the client with `npm run build` (output in `client/dist`) and host it on any static host (Netlify, Vercel, Cloudflare Pages). Set `VITE_API_URL` to your API's `/api` URL at build time.
- Host `server/` on Render, Railway, Fly.io or a VPS. Set `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL` (your web app's URL, for CORS) and the `GMAIL_*` settings (see Gmail setup).
- Logos are stored in MongoDB, so no persistent disk is needed.

## Good to know

- Money is printed as a currency code (`NGN 15,000.00`) rather than the ₦ symbol, because the standard PDF fonts can't draw it. Embedding a font that includes ₦ (for example Noto Sans) in `server/src/utils/pdf.js` would allow the symbol.
- A receipt's PDF is regenerated from the business's current details each time, so editing Settings changes how older receipts print. If you need receipts frozen exactly as issued, snapshot the business details onto each receipt at creation.

## Ideas for next steps

Customer address book, PDF templates/colours per business, staff accounts, password reset by email, subscription plans, CSV export for accountants.

## Documents and styles

- Receipts, invoices and quotations share one list. Each type has its own number sequence and prefix (Settings).
- Invoices have a due date and quotations a "valid until" date. Only receipts count towards the dashboard totals.
- Three PDF styles (Classic, Modern, Minimal) are picked in Settings and applied to every document.
- Older receipts have no `docType` and are treated as receipts. No migration is needed.
- The landing page is the public `/` route; signed-in owners are sent to `/documents`.
- "Powered by Quanby Nig Ltd" appears in the app, on the landing page and at the foot of every PDF.

## Speed notes

Done: skeleton screens, request cancelling and double-tap guards, debounced search, paginated and column-limited
list queries (`select` + `lean`), indexes for the list and totals, Mongo pool size (`DB_POOL_SIZE`), gzip and
Brotli (`compression`), long-lived cache headers for hashed assets (Express and `client/vercel.json`), page-level
code splitting, memoised list rows, lazy PDF preview, self-hosted variable fonts, timeouts on every email call,
slow-request log (`SLOW_REQUEST_MS`, default 800 ms), optimistic "Shared" badge, toasts for action results.

Not needed yet: Redis cache and background queue (no hot reads, email is user-triggered), virtual lists (pages are
15 rows), streaming (no AI output), third-party scripts (none), load balancing (the API is stateless apart from the
in-memory rate limiter, so add Redis for that before running several instances).

Do on the hosts: put the Render service in the same region as the Atlas cluster, keep the API warm if cold starts
matter, and turn on Vercel Speed Insights for real-user numbers.


## Plans, customers and VAT

- **Free** (every new account): 1 receipt, 1 invoice and 1 quotation a day across your companies (the day runs midnight to midnight, Lagos time), the Classic style, one company, no saved customers.
- **Pro**: unlimited documents, the Classic, Modern and Minimal styles and customer management.
- **Enterprise**: Pro plus the Banner and Side panel styles, several companies and no "Powered by" line on documents. Team members are listed as coming soon.
- There is no online payment yet, so plans are changed by hand. From `server/`: `npm run set-plan -- you@example.com pro` (or `free`, `enterprise`) and `npm run set-plan -- --list`. Run it where `MONGODB_URI` is set.
- Every existing account starts on Free. Move your own account to Pro or Enterprise with the command above.
- "Request upgrade" on the Plans page opens WhatsApp or email. Set `VITE_CONTACT_WHATSAPP` (digits with country code, e.g. 2348030000000) and/or `VITE_CONTACT_EMAIL` on the client host.
- **Customers** (Pro and Enterprise only; the server refuses them on Free) are saved per company (Customers page). Picking one fills in a document; tick "Save this customer" to add a new one while writing. Each customer shows payments received (receipts), invoices and quotations, for all time or one year or month.

## After sign-up

Sign up, then: an "account is ready" card, **Choose your plan**, then company setup in five steps (Company, Signature, Payments, Style, Numbering). Every step has **Save and continue** and **Skip**; the first save creates the company (number prefixes come from its name, editable under Numbering). Skipped steps stay in Settings, and the dashboard works with no company yet (a banner asks for the details).

Choosing **Free** starts at once. Choosing **Pro** or **Enterprise** saves a request (`requestedPlan` on the user) and opens a WhatsApp or email message; the account stays on Free until you switch it by hand. `npm run set-plan -- --list` (in `server`) also lists people waiting for a plan, and `set-plan` clears the request.

## Customer payment ("I have paid")

There is no payment gateway yet. For an invoice, **Send pay link on WhatsApp** (invoice page) sends `/pay/<token>`: the customer sees the amount and the company's bank details and taps **I have paid** (payment method, optional reference and note). The invoice then shows **Payment claimed** in the list, the owner sees a toast on the Documents page and, when email is set up, an email to the company's email address. The owner checks their account and taps **Confirm and make receipt** (the normal invoice-to-receipt conversion) or **Not received** (clears the claim). One claim at a time; voided or paid invoices refuse new ones. Paystack can later confirm payments automatically on the same flow.

## Document styles by plan

Free: Classic. Pro: Classic, Modern, Minimal. Enterprise: those plus Banner and Side panel.

## Landing page sections

The landing page (`/`) has pricing, FAQ, contact and newsletter sections, with a nav that jumps to them.

- **Newsletter** (`POST /api/site/newsletter`): stores the email in `Subscriber` (one row per address; repeat sign-ups answer the same, so nobody can check who is on the list). Export the list from MongoDB when you want to send an email.
- **Contact form** (`POST /api/site/contact`): saves the message in `ContactMessage` first, then emails it to `CONTACT_EMAIL` if that is set on the server and email sending is configured (same Gmail/Brevo/SMTP settings as receipts). Reply-To is the visitor, so you can just reply. A failed email never loses the message.
- Both forms have a hidden honeypot field and strict rate limits (10 sign-ups and 5 messages per hour per IP).
- Server setting: `CONTACT_EMAIL` (where contact messages are sent).
- Client settings (Vercel): `VITE_CONTACT_WHATSAPP` (defaults to 2348131250804), `VITE_CONTACT_EMAIL` (optional, shown in Contact), `VITE_PRO_PRICE` (optional, for example `NGN 3,000 a month`; without it the Pro card says "Ask us for the price").

## Admin dashboard

Open `/admin` (an **Admin** button shows in the top bar when you are an admin). Only the emails in `ADMIN_EMAILS` can open it; leave it empty and nobody can.

- Set `ADMIN_EMAILS=admin@receiptap.app` (comma separated for more than one) in `server/.env` and on Render, then redeploy. Register that email at `/register` first (on the live site do it before anyone else can), then sign in with it.
- **Layout**: a sidebar on computers; on phones a menu bar at the top with a button that opens the same menu as a drawer. Each section has its own address (`/admin/users`, `/admin/companies`, and so on).
- **Overview**: users, companies, documents, active users (7 and 30 days), invoices paid, payment claims waiting, newsletter and contact messages; a sign-up-to-paying funnel; sign-ups and documents per day (7 to 90 days); plan split; busiest companies.
- **Users**: search, filter by plan or "Waiting for upgrade", change a plan with **Grant** (the upgrade request is cleared), **Suspend** or **Reactivate** (a suspended person is signed out and cannot sign in), and **Download list** as a CSV.
- **Companies**: every company with its owner, plan, document count and last document.
- **Newsletter**: sign-ups, with a CSV download of everyone.
- **Messages**: contact form messages; mark each as handled.
- **Activity**: every plan change and suspension, with who did it.
- The dashboard never shows passwords, signatures, logos or what is written on a document. Admin accounts cannot be suspended from here, and neither can your own.
- `npm run set-plan` still works if you prefer the terminal.
