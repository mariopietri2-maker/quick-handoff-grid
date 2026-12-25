import { Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { escapeHtml } from '@/lib/escape-html';
import { formatOrderNumber } from '@/lib/order-number';
import type { OrderWithItems } from '@/hooks/useOrders';
import { getPrinterPrefs } from '@/lib/printer-prefs';
import { getPrinterState, sendToActivePrinter } from '@/lib/printer-devices';
import {
  buildOrderEscPos,
  COPY_LABELS,
  NOT_FISCAL_LINE,
  receiptFacts,
  type PrintOrderExtras,
} from '@/lib/print-order-escpos';
import { formatMoneyPlain, lineTotal, orderMoney, splitOrderNotes } from '@/lib/money';

export type { PrintOrderExtras };

function money(n: number | null | undefined) {
  return formatMoneyPlain(n).replace('.', ',');
}

// Store logo for the top of the receipt, remembered when the store app loads the store.
const storeLogos = new Map<string, string>();
export function rememberStoreLogo(storeId: string | null | undefined, url: string | null | undefined) {
  if (storeId && url) storeLogos.set(storeId, url);
}

/** Professional 80mm kitchen / delivery receipt for Fresh2GO.GR. */
export function printOrderTicket(
  order: OrderWithItems,
  storeName: string,
  extras: PrintOrderExtras = {},
  storeId?: string | null,
): boolean {
  const prefs = getPrinterPrefs(storeId);
  const paperWidth: 58 | 80 = prefs.paperWidth === 58 ? 58 : 80;
  const narrow = paperWidth === 58;
  const pageMm = paperWidth;
  // Printable area: 58mm rolls print ~48mm wide, 80mm rolls ~72mm. Wider pages get cut on the right.
  const bodyMm = narrow ? 48 : 72;
  const win = window.open('', 'PRINT', narrow ? 'height=760,width=360' : 'height=760,width=480');
  if (!win) return false;
  const e = escapeHtml;
  const orderNo = formatOrderNumber(order);
  const logoUrl = storeId ? storeLogos.get(storeId) ?? null : null;
  const orderNoPlain = formatOrderNumber(order, { hash: false });
  const created = new Date(order.created_at).toLocaleString('el-GR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const om = orderMoney(order);
  const displayTotal = om.total;
  const subtotal = om.subtotal;
  const { isPickup, isCash, payText, discount, prepMinutes: readyMin, scheduled } = receiptFacts(order);
  const itemList = order.order_items ?? [];
  const noteParts = splitOrderNotes(order.notes, itemList.map((i) => String(i.name ?? '')));
  const byOrdinal = (a: string, b: string) => (parseInt(a, 10) || 99) - (parseInt(b, 10) || 99);
  const itemsHtml = itemList
    .map((i, idx) => {
      const qty = Number(i.quantity) || 0;
      const unit = Number((i as any).unit_price ?? (i as any).price ?? 0) || 0;
      const line = lineTotal(i.unit_price ?? (i as any).price, i.quantity);
      const unitHint =
        qty > 1 && unit > 0
          ? `<span class="unit">${money(unit)}&#8364; × ${qty}</span>`
          : '';
      const mods = Array.isArray((i as any).modifiers)
        ? ((i as any).modifiers as { option_name?: string; group_name?: string; price_delta?: number }[])
        : Array.isArray((i as any).order_item_modifiers)
          ? ((i as any).order_item_modifiers as { option_name?: string; group_name?: string; price_delta?: number }[])
          : [];
      const modHtml = mods
        .map((m) => {
          const label = [m.group_name, m.option_name].filter(Boolean).join(': ') || m.option_name || '';
          const delta = Number(m.price_delta) || 0;
          if (!label) return '';
          return `<div class="mod">+ ${e(String(label))}${delta ? ` (${money(delta)}&#8364;)` : ''}</div>`;
        })
        .join('');
      const note = String((i as any).notes ?? (i as any).note ?? '').trim();
      const choices = (noteParts.itemChoices[String(i.name ?? '')] ?? []).slice().sort(byOrdinal);
      const shownName = choices.length ? String(i.name ?? '').replace(/\s*\([^)]*\)\s*$/, '') : String(i.name ?? 'Προϊόν');
      const choicesHtml = choices.map((c) => `<div class="mod">• ${e(c)}</div>`).join('');
      return `
        <div class="item">
          <div class="row-main">
            <span class="name"><span class="qty">${qty}×</span> ${e(shownName)}</span>
            <span class="price">${money(line)}&#8364;</span>
          </div>
          ${unitHint ? `<div class="row-sub">${unitHint}</div>` : ''}
          ${choicesHtml}
          ${modHtml}
          ${note ? `<div class="item-note">※ ${e(note)}</div>` : ''}
        </div>`;
    })
    .join('');

  const recipientName = extras.customerName ? String(extras.customerName).trim() : '';
  const recipientPhone = (extras.customerPhone || (order as any).customer_phone)
    ? String(extras.customerPhone || (order as any).customer_phone).trim()
    : '';
  const doorbell = noteParts.doorbell;
  const otherNotes = noteParts.rest.join(' · ');
  const recipientAddr = order.delivery_address ? String(order.delivery_address).trim() : '';
  const addrLines = recipientAddr.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean);
  const hasRecipient = !!(recipientName || recipientPhone || recipientAddr);
  const copies = prefs.printCopies === 2 ? 2 : 1;
  const compact = prefs.compactTotals !== false;
  const showDelivery = !compact || om.deliveryFee > 0;
  const showTip = !compact || om.tip > 0;
  const largeType = prefs.largeType !== false;

  const hasFiscal = !!(extras.fiscal && (extras.fiscal.mark || extras.fiscal.uid || extras.fiscal.number));
  const ticketHtml = (copyLabel: string) => `
    <section class="ticket">
      ${copyLabel ? `<div class="copy-banner">${copyLabel}</div>` : ''}
      <div class="pay-top${isCash ? ' cash' : ''}">${isCash ? `ΜΕΤΡΗΤΑ · ΕΙΣΠΡΑΞΗ ${money(displayTotal)}&#8364;` : e(payText)}</div>
      <div class="title">ΔΕΛΤΙΟ ΠΑΡΑΓΓΕΛΙΑΣ</div>
      ${hasFiscal ? '' : `<div class="not-legal">${NOT_FISCAL_LINE}</div>`}
      <div class="brand">FRESH2GO.GR</div>
      ${logoUrl ? `<div class="logo"><img src="${e(logoUrl)}" alt="" /></div>` : ''}
      <div class="store">${e(storeName || 'Κατάστημα')}</div>
      <div class="when">${e(created)}</div>
      ${readyMin ? `<div class="prep">Ετοιμασία ~${readyMin}'</div>` : ''}
      ${scheduled ? `<div class="rule">ΠΡΟΓΡΑΜΜΑΤΙΣΜΕΝΗ ΓΙΑ ${e(scheduled)}</div>` : ''}
      <div class="ticket-no" style="margin-top:8px"><div class="num">${e(orderNo)}</div></div>
      <hr />
      ${itemsHtml || '<div class="item"><div class="row-main"><span class="name">(χωρίς είδη)</span></div></div>'}
      <hr />
      <div class="totals">
        <div class="row"><span>Υποσύνολο</span><span>${money(subtotal + discount)}&#8364;</span></div>
        ${discount > 0 ? `<div class="row"><span>Έκπτωση</span><span>-${money(discount)}&#8364;</span></div>` : ''}
        ${showDelivery ? `<div class="row"><span>Παράδοση</span><span>${money(om.deliveryFee)}&#8364;</span></div>` : ''}
        ${showTip ? `<div class="row"><span>Φιλοδώρημα</span><span>${money(om.tip)}&#8364;</span></div>` : ''}
        <div class="row total"><span>ΣΥΝΟΛΟ</span><span>${money(displayTotal)}&#8364;</span></div>
      </div>
      <hr />
      ${
        otherNotes
          ? `<div class="note"><strong>ΣΗΜΕΙΩΣΗ: </strong>${e(otherNotes)}</div>`
          : ''
      }
      <div class="deliver">
        <div class="rule">${isPickup ? 'ΠΑΡΑΛΑΒΗ' : 'ΠΑΡΑΔΟΣΗ'}</div>
        ${isPickup ? '<div class="val">Ο πελάτης την παραλαμβάνει από το κατάστημα</div>' : ''}
        <div class="lbl">ΟΝΟΜΑ</div>
        <div class="val">${recipientName ? e(recipientName) : '—'}</div>
        ${isPickup ? '' : `<div class="lbl">ΔΙΕΥΘΥΝΣΗ</div><div class="val">${recipientAddr ? e(recipientAddr) : 'ΧΩΡΙΣ ΔΙΕΥΘΥΝΣΗ'}</div>`}
        <div class="lbl">ΤΗΛΕΦΩΝΟ</div>
        <div class="phone">${recipientPhone ? e(recipientPhone) : 'ΧΩΡΙΣ ΤΗΛΕΦΩΝΟ'}</div>
        ${doorbell && !isPickup ? `<div class="lbl">ΚΟΥΔΟΥΝΙ</div><div class="val">${e(doorbell)}</div>` : ''}
      </div>
      <div class="thanks">
        <div>Ευχαριστούμε</div>
        <div class="brand2">Fresh2GO.GR</div>
        <div class="ref">REF ${e(orderNoPlain)}</div>
      </div>
      ${
        extras.fiscal && (extras.fiscal.mark || extras.fiscal.uid || extras.fiscal.number)
          ? `<div class="fiscal">
               <div>ΤΙΜΟΛΟΓΙΟ${extras.fiscal.number ? ` № ${e(String(extras.fiscal.number))}` : ''}</div>
               ${extras.fiscal.mark ? `<div class="fmark">ΜΑΡΚ ${e(String(extras.fiscal.mark))}</div>` : ''}
               ${extras.fiscal.uid ? `<div class="fmark">UID ${e(String(extras.fiscal.uid))}</div>` : ''}
               ${extras.fiscal.qrUrl ? `<img src="${e(String(extras.fiscal.qrUrl))}" alt="myDATA QR" />` : ''}
             </div>`
          : ''
      }
    </section>`;

  const html = `
    <!doctype html>
    <html lang="el">
    <head>
      <title>Παραγγελία ${e(orderNo)} — Fresh2GO.GR</title>
      <meta charset="utf-8" />
      <style>
        .ticket + .ticket { break-before: page; page-break-before: always; }
        @page { size: ${pageMm}mm auto; margin: ${narrow ? '1.5mm' : '2mm'}; }
        * { box-sizing: border-box; }
        body {
          font-family: Arial, "Segoe UI", "Noto Sans", "DejaVu Sans", sans-serif;
          color: #000;
          padding: 2px 0 8px;
          overflow-wrap: anywhere;
          max-width: ${bodyMm}mm; width: ${bodyMm}mm;
          margin: 0 auto;
          font-size: ${largeType ? (narrow ? 12 : 13) : (narrow ? 11 : 12)}px;
          line-height: 1.25;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .title {
          text-align: center;
          font-size: 13px;
          font-weight: 900;
          letter-spacing: 0.04em;
          margin: 0 0 2px;
          text-transform: uppercase;
        }
        .not-legal {
          text-align: center;
          font-size: 9px;
          font-weight: 700;
          margin: 0 0 6px;
        }
        .logo { text-align: center; margin: 4px 0 2px; }
        .logo img { max-width: 60%; max-height: 22mm; object-fit: contain; filter: grayscale(1) contrast(1.4); }
        .brand {
          text-align: center;
          letter-spacing: 0.18em;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          color: #000;
          margin: 0 0 2px;
        }
        .store {
          text-align: center;
          font-size: 13px;
          font-weight: 800;
          letter-spacing: 0.02em;
          color: #000;
          margin: 0 0 4px;
        }
        .meta {
          display: flex;
          justify-content: space-between;
          border-top: 1px solid #222;
          border-bottom: 1px solid #222;
          padding: 4px 0;
          margin-bottom: 4px;
          color: #333;
          font-size: 10px;
        }
        .ticket-no {
          text-align: center;
          border: 2px solid #000;
          border-radius: 8px;
          padding: 6px 6px 5px;
          margin: 0 0 10px;
        }
        .ticket-no .label {
          font-size: 9px;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          margin-bottom: 2px;
        }
        .ticket-no .num {
          font-size: ${largeType ? (narrow ? 26 : 30) : (narrow ? 24 : 28)}px;
          font-weight: 900;
          letter-spacing: 0.04em;
          line-height: 1;
        }
        .badge-row {
          display: flex;
          gap: 8px;
          justify-content: center;
          flex-wrap: wrap;
          margin-bottom: 8px;
        }
        .badge {
          border: 1.5px solid #000;
          border-radius: 20px;
          padding: 3px 10px;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.04em;
          background: #fff;
          color: #000;
        }
        .badge.fill { background: #000; color: #fff; }
        hr {
          border: none;
          border-top: 1px dashed #444;
          margin: 8px 0;
        }
        .section-label {
          text-align: center;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.16em;
          text-transform: uppercase;
          margin: 8px 0 6px;
          color: #000;
        }
        .item { margin: 0 0 8px; page-break-inside: avoid; }
        .item .row-main {
          display: flex;
          align-items: flex-start;
          gap: 4px;
          width: 100%;
        }
        .item .qty {
          font-weight: 900;
          font-size: 13px;
        }
        .item .name {
          flex: 1 1 auto;
          font-weight: 700;
          font-size: 12px;
          /* Wrap between words only; the page-wide "anywhere" rule split names mid-word. */
          overflow-wrap: break-word;
          word-break: normal;
          hyphens: none;
          min-width: 0;
        }
        .item .price {
          flex: 0 0 auto;
          font-weight: 900;
          font-size: 13px;
          white-space: nowrap;
          text-align: right;
        }
        .item .row-sub {
          text-align: right;
          font-size: 10px;
          color: #333;
          margin-top: 1px;
        }
        .item .unit { font-weight: 600; }

        .idx {
          font-weight: 900;
          font-size: 11px;
          color: #000;
        }
        .mod {
          margin-left: 1em;
          font-size: 10px;
          font-weight: 600;
          color: #222;
        }
        .item-note {
          margin-left: 1em;
          font-size: 10px;
          font-weight: 800;
          color: #000;
        }
        .copy-banner {
          text-align: center;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 0.2em;
          border: 1px dashed #000;
          padding: 4px;
          margin: 0 0 8px;
        }
        .cash-top {
          text-align: center;
          font-weight: 900;
          font-size: 12px;
          border: 2px solid #000;
          padding: 6px;
          margin: 0 0 8px;
          background: #000;
          color: #fff;
        }
        .fulfill {
          text-align: center;
          font-weight: 900;
          font-size: 12px;
          letter-spacing: 0.12em;
          margin: 0 0 6px;
        }

        .tot-row { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; padding: 2px 2px; font-weight: 700; font-size: 12px; width: 100%; box-sizing: border-box; }
        .tot-row .lab { flex: 1 1 auto; min-width: 0; text-align: left; }
        .tot-row .val { flex: 0 0 auto; font-weight: 900; white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
        .tot-grand { border-top: 2px solid #000; margin-top: 4px; padding-top: 4px; font-size: 14px; font-weight: 900; }
        .tot-grand .val { font-size: 15px; }
        .block {
          margin: 8px auto 0;
          width: 100%;
          max-width: 100%;
          box-sizing: border-box;
          font-size: 12px;
          text-align: center !important;
          border: 2px solid #000;
          border-radius: 6px;
          padding: 8px 6px 10px;
          background: #fff;
        }
        .block * { text-align: center !important; }
        .block strong {
          display: block;
          width: 100%;
          text-align: center !important;
          font-size: 11px;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          margin: 0 0 10px;
          padding-bottom: 8px;
          border-bottom: 2px solid #000;
          font-weight: 900;
        }
        .block .line {
          display: block;
          width: 100%;
          text-align: center !important;
          font-weight: 900;
          font-size: 18px;
          line-height: 1.3;
          margin: 0 auto 4px;
        }
        .block .sub {
          display: block;
          width: 100%;
          text-align: center !important;
          font-size: 14px;
          font-weight: 800;
          margin: 4px auto 0;
          letter-spacing: 0.04em;
        }
        .block .addr-label {
          display: block;
          width: 100%;
          margin: 10px auto 6px;
          background: #fff;
          color: #000;
          border-top: 2px solid #000;
          border-bottom: 2px solid #000;
          font-size: 11px;
          font-weight: 900;
          letter-spacing: 0.1em;
          padding: 3px 2px;
          text-align: center !important;
        }
        .block .addr {
          display: block;
          width: 100%;
          text-align: center !important;
          font-weight: 900;
          font-size: 13px;
          line-height: 1.25;
          margin: 2px auto 4px;
          padding: 0 4px;
          letter-spacing: 0;
          word-break: break-word;
          overflow-wrap: anywhere;
        }
        .driver { border-width: 2px; margin-top: 10px; }
        .driver strong { font-size: 14px; letter-spacing: 0.08em; }
        .block .phone {
          display: block;
          width: 100%;
          text-align: center !important;
          font-size: 13px;
          font-weight: 900;
          line-height: 1.2;
          margin: 1px auto 0;
          letter-spacing: 0.03em;
        }
        .notes {
          background: #000;
          color: #fff;
          border-radius: 6px;
          text-align: center;
          letter-spacing: 0.04em;
          padding: 6px;
          margin-top: 8px;
          font-size: 11px;
          font-weight: 700;
        }
        .note {
          background: #f3f3f3;
          border: 1px solid #000;
          border-radius: 6px;
          padding: 6px;
          margin-top: 8px;
          font-size: 11px;
          font-weight: 600;
          color: #000;
        }
        .barcode {
          text-align: center;
          margin-top: 12px;
          color: #444;
          font-size: 9px;
          letter-spacing: 2px;
        }
        .footer {
          text-align: center;
          margin-top: 12px;
          font-size: 9px;
          color: #333;
          border-top: 1px solid #222;
          padding-top: 8px;
        }
        .footer .ref {
          font-size: 8px;
          color: #666;
          margin-top: 4px;
          word-break: break-all;
        }
        .fiscal {
          margin-top: 10px;
          border: 2px solid #000;
          border-radius: 6px;
          padding: 6px;
          text-align: center;
          font-size: 10px;
          font-weight: 700;
        }
        .fiscal .fmark {
          font-size: 8px;
          color: #333;
          word-break: break-all;
          margin-top: 4px;
          font-weight: 600;
        }
        .fiscal img { max-width: 120px; margin: 6px auto 0; display: block; }
      
        .pay-top { text-align:center; font-weight:900; font-size:14px; letter-spacing:0.04em; margin:0 auto 6px; width:100%; border:2px solid #000; border-radius:6px; padding:4px 2px; }
        .pay-top.cash { background:#000; color:#fff; }
        .when, .prep, .title, .brand, .store, .pay-top, .pay-mid, .ticket-no { text-align:center !important; margin-left:auto; margin-right:auto; } .when, .prep { font-size:11px; font-weight:700; margin:0 auto; }
        .pay-mid { text-align:center; font-weight:900; font-size:12px; margin:4px 0 2px; letter-spacing:0.06em; }
        .totals { width:100%; } .totals .row { display:flex; justify-content:space-between; align-items:baseline; gap:6px; font-weight:700; padding:1px 0; width:100%; }
        .totals .row span:last-child { white-space:nowrap; font-variant-numeric:tabular-nums; }
        .totals .total { font-weight:900; font-size:16px; margin-top:4px; border-top:1px solid #000; padding-top:3px; }
        .rule { text-align:center; font-weight:900; letter-spacing:0.12em; border-top:2px solid #000; border-bottom:2px solid #000; padding:3px 0; margin:8px 0 6px; }
        .deliver { text-align:center; }
        .deliver .lbl { font-size:10px; font-weight:800; letter-spacing:0.14em; margin-top:6px; border-top:1px solid #000; border-bottom:1px solid #000; padding:2px 0; }
        .deliver .val { font-weight:900; font-size:13px; margin:2px 0; }
        .deliver .phone { font-weight:900; font-size:16px; letter-spacing:0.04em; margin:2px 0 4px; }
        .thanks { text-align:center; margin-top:10px; font-weight:800; }
        .thanks .brand2 { letter-spacing:0.12em; font-weight:700; }
        .thanks .ref { font-size:11px; font-weight:700; margin-top:2px; }
      </style>
    </head>
    <body>
      ${(copies === 2 ? [...COPY_LABELS] : ['']).map(ticketHtml).join('')}
      <script>
        window.onload = function () {
          window.print();
          setTimeout(function () { window.close(); }, 400);
        };
      </script>
    </body>
    </html>
  `;
  win.document.write(html);
  win.document.close();
  return true;
}

export async function printOrderSafe(
  order: OrderWithItems,
  storeName: string,
  extras: PrintOrderExtras = {},
  storeId?: string | null,
): Promise<{ direct: boolean }> {
  // Ensure customer phone is present (profiles.phone) for kitchen tickets
  let resolved: PrintOrderExtras = { ...extras };
  try {
    const orderPhone = String((order as any).customer_phone ?? '').trim();
    if (orderPhone && !String(resolved.customerPhone ?? '').trim()) {
      resolved = { ...resolved, customerPhone: orderPhone };
    }
    const needPhone = !String(resolved.customerPhone ?? '').trim();
    const needName = !String(resolved.customerName ?? '').trim();
    const cid = (order as any).customer_id as string | undefined;
    if (cid && (needPhone || needName)) {
      const { supabase } = await import('@/integrations/supabase/client');
      // Store cannot read profiles directly (RLS). Use the order-scoped contact function.
      const { data: contact } = await supabase.rpc('store_order_contact' as any, { p_order_id: (order as any).id });
      const row = Array.isArray(contact) ? contact[0] : contact;
      if (row) {
        if (needPhone && row.phone) resolved = { ...resolved, customerPhone: String(row.phone) };
        if (needName && row.full_name) resolved = { ...resolved, customerName: String(row.full_name) };
      }
      if (needPhone && !resolved.customerPhone) {
        const { data } = await supabase
          .from('profiles')
          .select('full_name, phone')
          .eq('user_id', cid)
          .maybeSingle();
        if (data) {
          if (needPhone && data.phone) resolved = { ...resolved, customerPhone: String(data.phone) };
          if (needName && data.full_name) resolved = { ...resolved, customerName: String(data.full_name) };
        }
      }
    }
  } catch {
    /* non-fatal */
  }
  extras = resolved;
  const prefs = getPrinterPrefs(storeId);
  const st = getPrinterState();
  if (prefs.enabled && prefs.mode === 'direct' && st.status === 'connected') {
    const width = prefs.paperWidth === 58 ? 58 : 80;
    const labels: readonly string[] = prefs.printCopies === 2 ? COPY_LABELS : [''];
    for (let i = 0; i < labels.length; i += 1) {
      if (i > 0) await new Promise((r) => setTimeout(r, 400));
      await sendToActivePrinter(buildOrderEscPos(order, storeName, extras, width, labels[i]));
    }
    return { direct: true };
  }
  if (!printOrderTicket(order, storeName, extras, storeId)) {
    throw new Error('Ο browser μπλόκαρε το παράθυρο εκτύπωσης');
  }
  return { direct: false };
}

export function PrintTicketButton({
  order,
  storeName,
  extras,
  storeId,
  driverCode,
}: {
  order: OrderWithItems;
  storeName: string;
  extras?: PrintOrderExtras;
  storeId?: string | null;
  driverCode?: string | null;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={(e) => {
        e.stopPropagation();
        const merged = { ...(extras ?? {}), ...(driverCode ? { driverCode } : {}) };
        void printOrderSafe(order, storeName, merged, storeId).catch((err) => {
          toast.error(err instanceof Error ? err.message : 'Η εκτύπωση απέτυχε');
        });
      }}
      className="h-8 text-xs"
    >
      <Printer className="h-3.5 w-3.5 mr-1" />
      Εκτύπωση
    </Button>
  );
}
