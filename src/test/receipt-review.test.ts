import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeCp737 } from '@/lib/escpos';
import { buildOrderEscPos, receiptFacts } from '@/lib/print-order-escpos';
import { printOrderTicket } from '@/components/store/PrintOrderTicket';
import { setPrinterPrefs } from '@/lib/printer-prefs';
import { loadPrinted, savePrinted } from '@/lib/printed-orders';

const order = {
  id: 'o1', store_order_number: 41, created_at: '2026-12-22T12:00:00Z',
  total_amount: 19.8, discount_amount: 2.2, delivery_fee: 0, tip_amount: 1,
  estimated_prep_time: 25, payment_method: 'card', payment_status: 'paid',
  fulfilment: 'pickup', scheduled_for: '2026-12-22T18:30:00Z',
  delivery_address: 'Παραλαβή από το κατάστημα', notes: 'Χωρίς κρεμμύδι',
  order_items: [{ name: 'Προϊόν Σπέσιαλ', quantity: 2, unit_price: 11 }],
};
const direct = (o: object, copy = '') =>
  buildOrderEscPos(o as never, 'Store', { customerName: 'Δοκιμή', customerPhone: '6900000000' }, 58, copy)
    .map((c) => String.fromCharCode(...c)).join('');
const enc = (s: string) => String.fromCharCode(...encodeCp737(s));

let html = '';
const browser = (o: object) => {
  printOrderTicket(o as never, 'Store', { customerName: 'Δοκιμή', customerPhone: '6900000000' }, 's1');
  return html.split('<body>')[1];
};

beforeEach(() => {
  localStorage.clear();
  html = '';
  vi.spyOn(window, 'open').mockReturnValue({ document: { write: (h: string) => { html = h; }, close() {} } } as never);
});
afterEach(() => vi.restoreAllMocks());

describe('receipt content, both print modes', () => {
  it('marks pickup and delivery orders correctly', () => {
    expect(direct(order)).toContain(enc('ΠΑΡΑΛΑΒΗ'));
    expect(direct(order)).not.toContain(enc('ΠΑΡΑΔΟΣΗ'));
    expect(browser(order)).toContain('ΠΑΡΑΛΑΒΗ');
    expect(html).not.toContain('ΠΑΡΑΔΟΣΗ');
    const d = { ...order, fulfilment: 'delivery', delivery_address: 'Οδός 1' };
    expect(direct(d)).toContain(enc('ΠΑΡΑΔΟΣΗ'));
    expect(browser(d)).toContain('Οδός 1');
  });
  it('shows scheduled time, prep time, discount and the non-fiscal line', () => {
    const a = direct(order);
    expect(a).toContain(enc('ΠΡΟΓΡΑΜΜΑΤΙΣΜΕΝΗ ΓΙΑ'));
    expect(a).toContain(enc(receiptFacts(order).scheduled));
    expect(a).toContain(enc("Ετοιμασία ~25'"));
    expect(a).toMatch(/22,00/);
    expect(a).toContain('-2,20');
    expect(a).toContain('20,80');
    expect(a).toContain(enc('Δεν αποτελεί φορολογικό'));
    const b = browser(order);
    for (const t of ['ΠΡΟΓΡΑΜΜΑΤΙΣΜΕΝΗ ΓΙΑ', 'Έκπτωση', '-2,20', '20,80', 'Δεν αποτελεί φορολογικό παραστατικό']) expect(b).toContain(t);
  });
  it('only says paid when the payment is confirmed', () => {
    expect(receiptFacts(order).payText).toBe('ΚΑΡΤΑ · ΠΛΗΡΩΜΕΝΗ');
    const p = { ...order, payment_status: 'pending' };
    expect(direct(p)).not.toContain(enc('ΠΛΗΡΩΜΕΝΗ'));
    expect(browser(p)).toContain('ΕΛΕΓΞΕ ΠΛΗΡΩΜΗ');
  });
  it('never prints question marks for Greek text', () => {
    expect(direct(order)).not.toContain('?');
    expect([...encodeCp737('ϊϋΐΰΪΫ·•«»–—…×')]).not.toContain(0x3f);
  });
  it('names each of the two copies', () => {
    setPrinterPrefs({ printCopies: 2 }, 's1');
    const b = browser(order);
    expect(b.match(/class="ticket"/g)).toHaveLength(2);
    expect(b).toContain('ΑΝΤΙΓΡΑΦΟ ΚΟΥΖΙΝΑΣ');
    expect(b).toContain('ΑΝΤΙΓΡΑΦΟ ΠΕΛΑΤΗ');
    expect(direct(order, 'ΑΝΤΙΓΡΑΦΟ ΠΕΛΑΤΗ')).toContain(enc('ΑΝΤΙΓΡΑΦΟ ΠΕΛΑΤΗ'));
  });
  it('remembers printed orders across reloads', () => {
    savePrinted(new Set(['a', 'b']));
    expect([...loadPrinted()]).toEqual(['a', 'b']);
  });
});
