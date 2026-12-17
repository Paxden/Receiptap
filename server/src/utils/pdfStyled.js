// The two designed styles (Pro and Enterprise): "banner" (a coloured title bar with a grey details panel)
// and "panel" (a dark side panel with the customer and payment details). They share one flow:
// header, items, totals, amount in words, notes, signatures, footer.
import { amountInWords } from './words.js';

const ORANGE = '#d2693c';
const STYLES = {
  banner: { accent: ORANGE, ink: '#222428', muted: '#6b6f76', line: '#d9dbde', grey: '#eceeef', grey2: '#f6f7f7', dark: '#16171a' },
  panel: { accent: ORANGE, ink: '#222428', muted: '#6b6f76', line: '#d9dbde', grey: '#eceeef', grey2: '#f6f7f7', dark: '#26282d', soft: '#b9bcc4' },
};

export const STYLED_THEMES = Object.keys(STYLES);

export function renderStyled(doc, key, c) {
  const T = STYLES[key];
  const { business, receipt, cfg, money, formatDate, num, round2, creditLine, drawLogo, detailLines, M, PAGE_W } = c;
  const RIGHT = PAGE_W - M;
  const H = doc.page.height;
  const gold = receipt.itemMode === 'gold';
  const pageBottom = () => H - 120;
  const isPanel = key === 'panel';

  // content area: the panel style keeps everything right of the side panel on page one
  const PANEL_W = 205;
  const area = { x: isPanel ? PANEL_W + 30 : M, w: 0 };
  area.w = RIGHT - area.x;
  const firstPage = { ...area };
  const laterPage = { x: M, w: RIGHT - M };
  let L = firstPage;

  const bank = [
    business.bankName && ['Bank', business.bankName],
    business.accountNumber && ['Account number', business.accountNumber],
    business.accountName && ['Account name', business.accountName],
  ].filter(Boolean);
  const showBank = bank.length > 0 && receipt.docType !== 'receipt';
  const sideValue = cfg.dateLabel ? (receipt.dueDate ? formatDate(receipt.dueDate) : null) : receipt.paymentMethod;
  const sideLabel = cfg.dateLabel || 'PAYMENT METHOD';
  const customerLines = [receipt.customerCompany, receipt.customerEmail, receipt.customerPhone, receipt.customerAddress].filter(Boolean);
  const details = detailLines(business);

  let y;

  // ---------------- header ----------------
  if (!isPanel) {
    const logoSize = 56;
    const hasLogo = Boolean(drawLogo(doc, business, M, 34, logoSize));
    const nameX = hasLogo ? M + logoSize + 14 : M;
    doc.font('Helvetica-Bold').fontSize(16).fillColor(T.ink).text(business.businessName, nameX, 40, { width: 230 });
    doc.font('Helvetica').fontSize(8.5).fillColor(T.muted);
    details.forEach((line, i) => doc.text(line, 350, 34 + i * 11.5, { width: RIGHT - 350, align: 'right' }));
    // banner
    const bannerY = 108;
    doc.rect(M, bannerY, RIGHT - M, 64).fill(T.accent);
    doc.font('Helvetica-Bold').fontSize(34).fillColor('#ffffff').text(cfg.title, M + 18, bannerY + 14, { width: 300 });
    doc.font('Helvetica').fontSize(9.5).fillColor('#ffffff');
    doc.text(`DATE:  ${formatDate(receipt.date)}`, 350, bannerY + 20, { width: RIGHT - 350 - 16, align: 'right' });
    doc.font('Helvetica-Bold').text(`NO:  ${receipt.receiptNumber}`, 350, bannerY + 35, { width: RIGHT - 350 - 16, align: 'right' });
    // grey panel: customer and payment
    const panelY = bannerY + 64;
    const left = [receipt.customerName, ...customerLines];
    const right = [];
    if (sideValue) right.push([sideLabel, sideValue]);
    const bankLines = showBank ? bank.map(([a, b]) => `${a}: ${b}`) : [];
    const panelH = Math.max(66, 30 + left.length * 12.5, 30 + (right.length ? 14 : 0) + bankLines.length * 12.5 + 14);
    doc.rect(M, panelY, RIGHT - M, panelH).fill(T.grey);
    doc.font('Helvetica-Bold').fontSize(10).fillColor(T.ink).text(cfg.toLabel, M + 18, panelY + 12);
    doc.font('Helvetica-Bold').fontSize(9.5).text(receipt.customerName, M + 18, panelY + 28, { width: 220 });
    doc.font('Helvetica').fontSize(8.5).fillColor(T.muted);
    customerLines.forEach((line) => doc.text(line, M + 18, undefined, { width: 220 }));
    let ry = panelY + 12;
    if (right.length) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor(T.ink).text(sideLabel, 320, ry, { width: RIGHT - 320 - 14 });
      doc.font('Helvetica').fontSize(9).fillColor(T.ink).text(sideValue, 320, doc.y + 2, { width: RIGHT - 320 - 14 });
      ry = doc.y + 6;
    }
    doc.font('Helvetica').fontSize(8.5).fillColor(T.muted);
    bankLines.forEach((line) => {
      doc.text(line, 320, ry, { width: RIGHT - 320 - 14 });
      ry = doc.y;
    });
    y = panelY + panelH + 18;
  } else {
    // dark side panel with a curved lower edge
    const R = 90;
    const panelH = Math.max(600, 60 + 40 + details.length * 11 + 200 + (customerLines.length + bank.length) * 12);
    doc.save();
    doc.moveTo(0, 0).lineTo(PANEL_W, 0).lineTo(PANEL_W, panelH - R).quadraticCurveTo(PANEL_W, panelH, PANEL_W - R, panelH).lineTo(0, panelH).closePath().fill(T.dark);
    doc.restore();
    // ring in the top right corner
    doc.save();
    doc.circle(PAGE_W - 8, 8, 50).lineWidth(16).strokeColor(T.accent).stroke();
    doc.restore();
    let py = 40;
    const logoSize = 52;
    if (business.logoData && business.logoData.length) {
      doc.roundedRect(24, py, logoSize + 8, logoSize + 8, 8).fill('#f4f1ea');
      drawLogo(doc, business, 28, py + 4, logoSize);
      py += logoSize + 24;
    }
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#ffffff').text(business.businessName, 24, py, { width: PANEL_W - 44 });
    doc.font('Helvetica').fontSize(8).fillColor(T.soft);
    details.forEach((line) => doc.text(line, 24, undefined, { width: PANEL_W - 44 }));
    py = doc.y + 26;
    doc.font('Helvetica').fontSize(9).fillColor(T.soft).text(`${cfg.toLabel}:`, 24, py);
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#ffffff').text(receipt.customerName, 24, doc.y + 3, { width: PANEL_W - 44 });
    doc.font('Helvetica').fontSize(8.5).fillColor(T.soft);
    customerLines.forEach((line) => doc.text(line, 24, undefined, { width: PANEL_W - 44 }));
    py = doc.y + 14;
    doc.rect(24, py, 36, 2).fill(T.accent);
    py += 16;
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#ffffff').text(showBank ? 'Payment details' : sideLabel === 'PAYMENT METHOD' ? 'Payment method' : 'Payment details', 24, py);
    doc.font('Helvetica').fontSize(8.5).fillColor(T.soft);
    if (showBank) bank.forEach(([a, b]) => doc.text(`${a}: ${b}`, 24, undefined, { width: PANEL_W - 44 }));
    else if (receipt.paymentMethod && !cfg.dateLabel) doc.text(receipt.paymentMethod, 24, undefined, { width: PANEL_W - 44 });
    if (cfg.dateLabel && sideValue) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#ffffff').text(sideLabel === 'DUE DATE' ? 'Due date' : 'Valid until', 24, doc.y + 10);
      doc.font('Helvetica').fontSize(8.5).fillColor(T.soft).text(sideValue, 24, undefined, { width: PANEL_W - 44 });
    }
    // title and total due, right of the panel
    doc.font('Helvetica-Bold').fontSize(34).fillColor(T.ink).text(cfg.title, L.x, 46, { width: L.w - 60 });
    doc.font('Helvetica').fontSize(9.5).fillColor(T.muted);
    doc.text(`No: ${receipt.receiptNumber}     Date: ${formatDate(receipt.date)}`, L.x, 90, { width: L.w });
    doc.font('Helvetica').fontSize(10).fillColor(T.muted).text(`${cfg.totalLabel}`, L.x, 118);
    doc.font('Helvetica-Bold').fontSize(20).fillColor(T.ink).text(money(receipt.total), L.x, doc.y + 2, { width: L.w });
    y = 178;
  }

  // ---------------- items ----------------
  const cols = () => {
    if (isPanel) {
      const x = L.x;
      const amtW = gold ? 96 : 84;
      return [
        ['#', x + 8, 22, 'left'],
        ['PRODUCT & SERVICES', x + 40, L.w - 40 - amtW - 8, 'left'],
        ['AMOUNT', x + L.w - amtW - 8, amtW, 'right'],
      ];
    }
    return gold
      ? [['ITEM DESCRIPTION', M + 8, 165, 'left'], ['WEIGHT (G)', 222, 58, 'right'], ['KARAT', 284, 42, 'right'], ['PRICE / KARAT', 330, 80, 'right'], ['TOTAL', 414, RIGHT - 414 - 8, 'right']]
      : [['ITEM DESCRIPTION', M + 8, 205, 'left'], ['PRICE', 290, 82, 'right'], ['QTY', 378, 50, 'right'], ['TOTAL', 432, RIGHT - 432 - 8, 'right']];
  };
  const tableHeader = (ty) => {
    const cs = cols();
    if (isPanel) {
      doc.roundedRect(L.x, ty, L.w, 24, 6).fill(T.accent);
    } else {
      doc.rect(M, ty, RIGHT - M, 24).fill(T.accent);
      doc.rect(M, ty, cs[1][1] - 6 - M, 24).fill(T.dark);
    }
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff');
    cs.forEach(([label, x, w, align]) => doc.text(label, x, ty + 8, { width: w, align }));
    return ty + 24;
  };
  const newPage = () => {
    doc.addPage();
    L = laterPage;
    return M;
  };

  y = tableHeader(y);
  let n = 0;
  let previous = null;
  for (const item of receipt.items) {
    const text = gold && previous === item.description ? '' : item.description;
    previous = item.description;
    n += 1;
    const cs = cols();
    let sub = '';
    if (isPanel) {
      sub = gold
        ? `${num(item.quantity)} g  x  ${num(item.karat)}K  @ ${num(item.rate)}`
        : `${item.unit ? `${item.quantity} ${item.unit}` : item.quantity}  x  ${money(item.unitPrice)}`;
    }
    doc.font('Helvetica-Bold').fontSize(9.5);
    const dw = cs[isPanel ? 1 : 0][2];
    const h = Math.max(doc.heightOfString(text || ' ', { width: dw }) + (isPanel ? 12 : 0), 14) + 14;
    if (y + h > pageBottom()) {
      y = newPage();
      y = tableHeader(y);
    }
    const cs2 = cols();
    if (isPanel) {
      doc.rect(L.x, y, 30, h).fill(T.grey);
      doc.font('Helvetica').fontSize(9).fillColor(T.muted).text(String(n).padStart(2, '0'), cs2[0][1] - 2, y + (h - 9) / 2, { width: 24, align: 'left' });
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(T.ink).text(text, cs2[1][1], y + 7, { width: cs2[1][2] });
      doc.font('Helvetica').fontSize(8).fillColor(T.muted).text(sub, cs2[1][1], doc.y + 1, { width: cs2[1][2] });
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(T.ink).text(money(round2(item.quantity * item.unitPrice)), cs2[2][1], y + (h - 10) / 2, { width: cs2[2][2], align: 'right' });
      doc.moveTo(L.x + 30, y + h).lineTo(L.x + L.w, y + h).lineWidth(0.6).strokeColor(T.line).stroke();
    } else {
      doc.rect(M, y, RIGHT - M, h).fill(n % 2 === 1 ? T.grey : T.grey2);
      const ty = y + (h - 10) / 2;
      doc.font('Helvetica-Bold').fontSize(9).fillColor(T.ink);
      if (gold) {
        doc.text(text, cs2[0][1], ty, { width: cs2[0][2] });
        doc.font('Helvetica').text(num(item.quantity), cs2[1][1], ty, { width: cs2[1][2], align: 'right' });
        doc.text(num(item.karat), cs2[2][1], ty, { width: cs2[2][2], align: 'right' });
        doc.text(num(item.rate), cs2[3][1], ty, { width: cs2[3][2], align: 'right' });
        doc.text(num(item.quantity * item.unitPrice), cs2[4][1], ty, { width: cs2[4][2], align: 'right' });
      } else {
        doc.text(item.description, cs2[0][1], ty, { width: cs2[0][2] });
        doc.font('Helvetica').text(money(item.unitPrice), cs2[1][1], ty, { width: cs2[1][2], align: 'right' });
        doc.text(item.unit ? `${item.quantity} ${item.unit}` : String(item.quantity), cs2[2][1], ty, { width: cs2[2][2], align: 'right' });
        doc.text(money(round2(item.quantity * item.unitPrice)), cs2[3][1], ty, { width: cs2[3][2], align: 'right' });
      }
    }
    y += h;
  }

  // ---------------- totals ----------------
  if (y + 120 > pageBottom()) y = newPage();
  y += 14;
  if (gold) {
    const grams = receipt.items.reduce((sum, i) => sum + Number(i.quantity), 0);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(T.muted).text('TOTAL WEIGHT', L.x, y);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(T.ink).text(`${num(grams)} g`, L.x, y + 11);
  }
  const rows = [['Subtotal', money(receipt.subtotal)]];
  if (receipt.discount > 0) rows.push(['Discount', `-${money(receipt.discount)}`]);
  if (receipt.taxRate > 0) rows.push([`${receipt.vat ? 'VAT' : 'Tax'} (${receipt.taxRate}%)`, money(receipt.tax)]);
  const TX = L.x + L.w - 230;
  for (const [label, value] of rows) {
    doc.font('Helvetica').fontSize(9.5).fillColor(T.muted).text(label, TX, y, { width: 90 });
    doc.fillColor(T.ink).text(value, TX + 90, y, { width: 140 - (isPanel ? 0 : 8), align: 'right' });
    y += 17;
  }
  y += 4;
  if (isPanel) {
    doc.roundedRect(TX, y, 230, 30, 6).fill(T.accent);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#ffffff').text(cfg.totalLabel, TX + 12, y + 10, { width: 100 });
    doc.text(money(receipt.total), TX + 90, y + 10, { width: 130, align: 'right' });
    y += 44;
  } else {
    doc.rect(M, y, RIGHT - M, 44).fill(T.accent);
    doc.font('Helvetica-Bold').fontSize(15).fillColor('#ffffff');
    doc.text(`${cfg.totalLabel} - ${money(receipt.total)}`, M + 18, y + 14, { width: RIGHT - M - 36 });
    y += 54;
  }

  // ---------------- words, notes ----------------
  const words = amountInWords(receipt.total, receipt.currency);
  doc.font('Helvetica-Oblique').fontSize(9);
  const wh = doc.heightOfString(words, { width: L.w });
  if (y + wh + 30 > pageBottom()) y = newPage();
  doc.font('Helvetica-Bold').fontSize(8).fillColor(T.muted).text('AMOUNT IN WORDS', L.x, y);
  doc.font('Helvetica-Oblique').fontSize(9).fillColor(T.ink).text(words, L.x, y + 12, { width: L.w });
  y += wh + 22;

  if (receipt.notes) {
    doc.font('Helvetica').fontSize(9);
    const h = doc.heightOfString(receipt.notes, { width: Math.min(L.w, 320) });
    if (y + h + 30 > pageBottom()) y = newPage();
    doc.font('Helvetica-Bold').fontSize(isPanel ? 10 : 9).fillColor(T.ink).text(isPanel ? 'Terms & Condition:' : 'NOTES', L.x, y);
    doc.font('Helvetica').fontSize(9).fillColor(T.muted).text(receipt.notes, L.x, y + 14, { width: Math.min(L.w, 320) });
    y += h + 22;
  }

  // ---------------- signatures ----------------
  const ownerSig = business.signatureData && business.signatureData.length ? business.signatureData : null;
  const hasOwner = Boolean(ownerSig || business.ownerName);
  const hasCustomer = Boolean(receipt.signatureData && receipt.signatureData.length);
  if (hasOwner || hasCustomer) {
    if (y + 90 > H - 112) y = newPage();
    const bw = Math.min(190, (L.w - 20) / 2);
    const block = (x, label, image, name, extra) => {
      doc.font('Helvetica-Bold').fontSize(8).fillColor(T.muted).text(label, x, y, { width: bw });
      if (image) {
        try {
          doc.image(image, x, y + 12, { fit: [bw - 10, 44] });
        } catch {
          // unreadable image: leave the line empty
        }
      }
      doc.moveTo(x, y + 58).lineTo(x + bw, y + 58).lineWidth(0.75).strokeColor(T.line).stroke();
      if (name) doc.font('Helvetica-Bold').fontSize(9).fillColor(T.ink).text(name, x, y + 63, { width: bw });
      if (extra) doc.font('Helvetica').fontSize(8).fillColor(T.muted).text(extra, x, undefined, { width: bw });
    };
    if (hasOwner) block(L.x, 'AUTHORISED SIGNATURE', ownerSig, business.ownerName, business.signatoryTitle);
    if (hasCustomer) block(L.x + L.w - bw, cfg.signLabel, receipt.signatureData, receipt.customerName, receipt.signedAt ? formatDate(receipt.signedAt) : '');
    y += 92;
  }

  // ---------------- footer ----------------
  if (y - 36 > H - 120) newPage();
  doc.page.margins.bottom = 0; // the footer sits inside the bottom margin; do not start a new page for it
  const footer = business.footerNote || 'Thank you for your business!';
  if (!isPanel) {
    doc.font('Helvetica-Bold').fontSize(10).fillColor(T.ink).text(footer.toUpperCase(), M, H - 112, { width: RIGHT - M });
    const bar = [business.email, business.website, [business.address, business.city].filter(Boolean).join(', ')].filter(Boolean);
    doc.rect(M, H - 88, RIGHT - M, 28).fill(T.accent);
    if (bar.length) {
      const bw = (RIGHT - M - 20) / bar.length;
      doc.font('Helvetica').fontSize(8).fillColor('#ffffff');
      bar.forEach((t, i) => doc.text(t, M + 10 + i * bw, H - 78, { width: bw - 6, align: bar.length === 1 ? 'center' : 'left', lineBreak: false, ellipsis: true }));
    }
  } else {
    doc.moveTo(M, H - 84).lineTo(RIGHT, H - 84).lineWidth(0.6).strokeColor(T.line).stroke();
    doc.font('Helvetica').fontSize(9).fillColor(T.muted).text(footer, M, H - 74, { width: RIGHT - M, align: 'center' });
  }
  if (creditLine) {
    doc.font('Helvetica').fontSize(7.5).fillColor(T.muted).opacity(0.8);
    doc.text(creditLine, M, H - (isPanel ? 54 : 46), { width: RIGHT - M, align: 'center' });
    doc.opacity(1);
  }
}
