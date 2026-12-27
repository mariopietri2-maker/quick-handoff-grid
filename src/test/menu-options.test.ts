import { beforeEach, describe, expect, it, vi } from 'vitest';

const total = { rows: 1700, cap: 1000, fail: false, calls: 0 };
vi.mock('@/integrations/supabase/client', () => {
  const chain: any = {};
  for (const k of ['from', 'select', 'in', 'eq', 'order']) chain[k] = () => chain;
  chain.range = (from: number, to: number) => {
    total.calls++;
    if (total.fail && total.calls > 1) return Promise.resolve({ data: null, error: new Error('offline'), count: null });
    const end = Math.min(total.rows, to + 1, from + total.cap);
    const data = Array.from({ length: Math.max(0, end - from) }, (_, i) => ({ id: `m${from + i}`, menu_item_id: `d${(from + i) % 3}`, price_delta: '0.50' }));
    return Promise.resolve({ data, error: null, count: total.rows });
  };
  return { supabase: chain };
});
import { fetchMenuOptions, groupOptionsByItem } from '@/lib/menu-options';

describe('menu options', () => {
  beforeEach(() => Object.assign(total, { rows: 1700, cap: 1000, fail: false, calls: 0 }));
  it('reads a menu with more than 1000 options completely', async () => {
    const rows = await fetchMenuOptions(['d0', 'd1', 'd2']);
    expect(rows).toHaveLength(1700);
    expect(new Set(rows.map((r) => r.id)).size).toBe(1700);
    expect(rows[0].price_delta).toBe(0.5);
    expect(total.calls).toBe(2);
    expect([...groupOptionsByItem(rows).values()].reduce((n, l) => n + l.length, 0)).toBe(1700);
  });
  it('also works when the server sends smaller pages, and asks once for a small menu', async () => {
    total.cap = 400;
    expect(await fetchMenuOptions(['d0'])).toHaveLength(1700);
    Object.assign(total, { rows: 85, cap: 1000, calls: 0 });
    expect(await fetchMenuOptions(['d0'])).toHaveLength(85);
    expect(total.calls).toBe(1);
  });
  it('fails instead of returning half a menu', async () => {
    total.fail = true;
    await expect(fetchMenuOptions(['d0'])).rejects.toThrow('offline');
  });
  it('does not ask for nothing', async () => {
    expect(await fetchMenuOptions([])).toEqual([]);
    expect(total.calls).toBe(0);
  });
});
