import { supabase } from '@/integrations/supabase/client';
import type { MenuOption } from '@/lib/reorder';

/**
 * Every option (sizes, extras) of these dishes. The database sends a limited number of rows per
 * request (1000) and one menu can have more (Mama Mia: 1700), so read on until all are here.
 * Throws when a request fails: a half list would hide required choices.
 */
export async function fetchMenuOptions(menuItemIds: string[], onlyRequired = false): Promise<MenuOption[]> {
  if (menuItemIds.length === 0) return [];
  const all: MenuOption[] = [];
  for (;;) {
    let query = (supabase as any)
      .from('menu_item_modifiers')
      .select('id, menu_item_id, group_name, option_name, price_delta, is_required, is_multi, sort_order', { count: 'exact' })
      .in('menu_item_id', menuItemIds);
    if (onlyRequired) query = query.eq('is_required', true);
    const { data, error, count } = await query.order('sort_order').order('id').range(all.length, all.length + 999);
    if (error) throw error;
    const rows = (data ?? []) as MenuOption[];
    all.push(...rows.map((r) => ({ ...r, price_delta: Number(r.price_delta) || 0 })));
    if (rows.length === 0 || (count != null && all.length >= count)) return all;
  }
}

export function groupOptionsByItem(rows: MenuOption[]): Map<string, MenuOption[]> {
  const map = new Map<string, MenuOption[]>();
  for (const r of rows) {
    const list = map.get(r.menu_item_id);
    if (list) list.push(r);
    else map.set(r.menu_item_id, [r]);
  }
  return map;
}
