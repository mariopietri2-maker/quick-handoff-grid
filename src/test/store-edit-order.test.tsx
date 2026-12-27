import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const MENU = [
  { id: 'offer', name: '2 Πίτσες + ΔΩΡΟ Coca-Cola', price: 18.1, category: '! Προσφορές', is_available: true },
  { id: 'cola', name: 'Coca-Cola', price: 2, category: 'Ποτά', is_available: true },
];
let n = 0;
const o = (group_name: string, option_name: string, price_delta: number, is_required: boolean, is_multi = false) =>
  ({ id: `m${++n}`, menu_item_id: 'offer', group_name, option_name, price_delta, is_required, is_multi, sort_order: n });
const P1 = 'Επίλεξε 1η πίτσα', P2 = 'Επίλεξε 2η πίτσα', C1 = 'Πρόσθεσε τυριά (1η πίτσα)', C2 = 'Πρόσθεσε τυριά (2η πίτσα)';
const MODS = [
  ...[P1, P2].flatMap((g) => [o(g, 'μαργαρίτα', 0, true), o(g, 'prosciutto', 2, true)]),
  ...[C1, C2].map((g) => o(g, 'μοτσαρέλα', 1.2, false, true)),
];
const saved = { options: [] as { group_name: string; option_name: string }[] };
const rpc = vi.fn((..._args: unknown[]) => Promise.resolve({ data: { new_total: 1, refund: 0, customer_pays: 1 }, error: null }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    from: (table: string) => {
      const q: any = {};
      for (const k of ['select', 'eq', 'in', 'order']) q[k] = () => q;
      q.range = () => Promise.resolve({ data: MODS, error: null, count: MODS.length });
      q.then = (ok: any) =>
        Promise.resolve({
          data: table === 'menu_items' ? MENU : [{ id: 'l1', menu_item_id: 'offer', quantity: 1, order_item_modifiers: saved.options }],
          error: null,
        }).then(ok);
      return q;
    },
  },
}));
import StoreEditOrderDialog from '@/components/store/StoreEditOrderDialog';

const order = { id: 'o1', store_id: 's1', total_amount: 20.1, payment_method: 'cash' };
const pick = (group_name: string, option_name: string) => ({ group_name, option_name });
async function openDialog() {
  render(<StoreEditOrderDialog open onOpenChange={() => {}} order={order} />);
  fireEvent.click(await screen.findByText('Υλικά / επιλογές'));
}
const group = (title: string) => screen.getByText(title).parentElement as HTMLElement;
async function save() {
  fireEvent.click(screen.getByRole('button', { name: /Αποθήκευση/ }));
  await waitFor(() => expect(rpc).toHaveBeenCalled());
  return (rpc.mock.calls[0][1] as any).p_items[0].modifiers;
}

describe('store changes an accepted order', () => {
  beforeEach(() => { rpc.mockClear(); document.body.innerHTML = ''; });
  it('adds cheese to the 2nd pizza without touching the 1st', async () => {
    saved.options = [pick(P1, 'prosciutto'), pick(P2, 'μαργαρίτα'), pick(C1, 'μοτσαρέλα')];
    await openDialog();
    expect(screen.getAllByText('€21.30').length).toBeGreaterThan(0);
    fireEvent.click(within(group(C2)).getByText(/μοτσαρέλα/));
    expect(screen.getAllByText('€22.50').length).toBeGreaterThan(0);
    expect(await save()).toEqual([...saved.options, pick(C2, 'μοτσαρέλα')]);
  });
  it('changes one pizza of an older order that was saved under the wrong group', async () => {
    saved.options = [pick(P1, 'prosciutto'), pick(P1, 'μαργαρίτα')];
    await openDialog();
    fireEvent.click(within(group(P2)).getByText(/prosciutto/));
    expect(await save()).toEqual([pick(P1, 'prosciutto'), pick(P2, 'prosciutto')]);
  });
  it('keeps an option that has left the menu', async () => {
    saved.options = [pick(P1, 'prosciutto'), pick(P2, 'μαργαρίτα'), pick('Δώρο', 'Sprite 0.33L')];
    await openDialog();
    expect(await save()).toEqual(saved.options);
  });
});
