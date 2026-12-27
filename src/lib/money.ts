/**
 * Canonical money helpers for store partner / receipts / P&L.
 * Always: finite number, 2 decimal cents, never NaN on screen.
 */

export function parseMoney(v: unknown): number {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v).trim().replace(/€/g, '').replace(/\s/g, '').replace(',', '.');
  const n = Number(s.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** Banker-safe round to cents. */
export function roundMoney(n: number): number {
  return Math.round((parseMoney(n) + Number.EPSILON) * 100) / 100;
}

export function formatEuro(v: unknown): string {
  return `€${roundMoney(parseMoney(v)).toFixed(2)}`;
}

export function formatMoneyPlain(v: unknown): string {
  return roundMoney(parseMoney(v)).toFixed(2);
}

export function lineTotal(unitPrice: unknown, quantity: unknown): number {
  return roundMoney(parseMoney(unitPrice) * parseMoney(quantity));
}

export type MoneyItem = { unit_price?: unknown; quantity?: unknown; price?: unknown };

/** Sum of line items (qty × unit_price). */
export function itemsSubtotal(items: MoneyItem[] | null | undefined): number {
  if (!items?.length) return 0;
  let sum = 0;
  for (const i of items) {
    const unit = i.unit_price != null ? i.unit_price : i.price;
    sum = roundMoney(sum + lineTotal(unit, i.quantity ?? 1));
  }
  return sum;
}

export type OrderMoneyFields = {
  total_amount?: unknown;
  delivery_fee?: unknown;
  tip_amount?: unknown;
  store_charge?: unknown;
  order_items?: MoneyItem[] | null;
};

/**
 * Single source of truth for what the store UI/receipt should show.
 * place_order stores total_amount as the FOOD total (after discounts); the customer
 * pays total_amount + delivery_fee + tip (see create-payment-sheet). If total_amount
 * is missing/0 but items exist, the item sum is used.
 */
export function orderMoney(order: OrderMoneyFields): {
  itemsSum: number;
  deliveryFee: number;
  tip: number;
  storeCharge: number;
  /** Customer-facing grand total (what was charged / is to be collected) */
  total: number;
  /** Food subtotal (after discounts), never negative */
  subtotal: number;
} {
  const itemsSum = itemsSubtotal(order.order_items);
  const deliveryFee = Math.max(0, parseMoney(order.delivery_fee));
  const tip = Math.max(0, parseMoney(order.tip_amount));
  const storeCharge = Math.max(0, parseMoney(order.store_charge));
  const rawFood = parseMoney(order.total_amount);
  const subtotal = Math.max(0, roundMoney(rawFood > 0 ? rawFood : itemsSum));
  const total = roundMoney(subtotal + deliveryFee + tip);
  return { itemsSum, deliveryFee, tip, storeCharge, total, subtotal };
}

/**
 * Customer apps write extra lines into order.notes: "ΚΟΥΔΟΥΝΙ: …" and, for dishes with options,
 * "<item name>: 1η Πίτσα: X · 2η Πίτσα: Y". Split them so receipts can show the
 * choices under the item and the doorbell in the delivery block.
 * `choices` has one list per item, in the order of itemNames.
 */
export function splitOrderNotes(
  notes: unknown,
  itemNames: string[],
): { doorbell: string; choices: string[][]; rest: string[] } {
  const lines = String(notes ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const choices: string[][] = itemNames.map(() => []);
  const rest: string[] = [];
  let doorbell = '';
  const items = itemNames.map((n, index) => {
    const m = /\s*\(([^)]*)\)\s*$/.exec(n);
    return { index, base: (m ? n.slice(0, m.index) : n).trim(), picked: (m?.[1] ?? '').toLowerCase() };
  });
  for (const line of lines) {
    const bell = line.match(/^ΚΟΥΔΟΥΝΙ:\s*(.+)$/i);
    if (bell) { doorbell = bell[1].trim(); continue; }
    const sameDish = items.filter((it) => it.base && line.startsWith(it.base + ':'));
    if (sameDish.length === 0) { rest.push(line); continue; }
    const parts = line
      .slice(sameDish[0].base.length + 1)
      .split(/[·|]/)
      .map((x) => x.trim().replace(/^Note:/, 'Σημείωση:'))
      .filter(Boolean);
    // The same dish can be on the order twice (a 26cm and a 40cm): use the one these choices belong to.
    const names = parts
      .filter((c) => !c.startsWith('Σημείωση:'))
      .map((c) => c.slice(c.lastIndexOf(':') + 1).trim().toLowerCase());
    const waiting = sameDish.filter((it) => choices[it.index].length === 0);
    const hit = waiting.find((it) => names.every((x) => it.picked.includes(x))) ?? waiting[0] ?? sameDish[0];
    choices[hit.index].push(...parts);
  }
  return { doorbell, choices: choices.map(sortChoices), rest };
}

/** Kitchen order: 1st pizza, its extras, 2nd pizza, its extras, everything else, the note last. */
function sortChoices(list: string[]): string[] {
  const rank = (c: string) => {
    if (c.startsWith('Σημείωση:')) return 1000;
    const group = c.slice(0, Math.max(0, c.lastIndexOf(':')));
    const nth = /(\d+)η/.exec(group);
    return (nth ? Number(nth[1]) : 99) + (/^(πρόσθεσε|έξτρα|extra)/i.test(group) ? 0.5 : 0);
  };
  return [...list].sort((a, b) => rank(a) - rank(b));
}

/** What the customer paid for an order: food (after discount) + delivery fee + tip. */
export function paidTotal(o: { total_amount?: unknown; delivery_fee?: unknown; tip_amount?: unknown } | null | undefined): number {
  if (!o) return 0;
  const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0; };
  return Math.round((n(o.total_amount) + n(o.delivery_fee) + n(o.tip_amount)) * 100) / 100;
}
