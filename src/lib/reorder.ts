/**
 * Puts an old order back in the basket against today's menu.
 * Same rules as native-customer/…/data/Reorder.kt: change both together.
 */
export interface MenuOption {
  id: string;
  menu_item_id: string;
  group_name: string;
  option_name: string;
  price_delta: number;
  is_required: boolean;
  is_multi: boolean;
  sort_order: number;
}

export interface PastItem {
  menu_item_id: string | null;
  name: string;
  quantity: number;
  options: { group_name: string; option_name: string }[];
}

export interface ReorderLine<T> {
  item: T;
  quantity: number;
  options: MenuOption[];
}

export interface ReorderResult<T> {
  /** Ready for the basket. */
  lines: ReorderLine<T>[];
  /** Still on the menu, but a required choice is missing: the customer has to pick again. */
  picks: ReorderLine<T>[];
  /** Dishes that are no longer on the menu. */
  missing: string[];
  /** Dishes that lost an optional extra which no longer exists. */
  changed: string[];
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "Δώρο αναψυκτικό 330ml (με 30cm)" → "30cm": the option that must be picked first. */
const neededOption = (group: string): string | null => {
  const m = /\(με\s+([^)]+)\)\s*$/i.exec(group);
  return m ? m[1].trim().toLowerCase() : null;
};

const isCustomBuild = (name: string) => /φτιάξε|φτιαξε|δική σου|δικό σου/i.test(name);

/** Finds the options of a past order line among the options the dish has now. */
export function matchOptions(
  itemName: string,
  past: { group_name: string; option_name: string }[],
  current: MenuOption[],
): { options: MenuOption[]; complete: boolean; lost: boolean } {
  const all = [...current].sort((a, b) => a.sort_order - b.sort_order);
  const chosen: MenuOption[] = [];
  let lost = false;
  const free = (o: MenuOption) =>
    !chosen.includes(o) && (o.is_multi || !chosen.some((c) => c.group_name === o.group_name));

  const rest: typeof past = [];
  for (const p of past) {
    const hit = all.find((o) => same(o.group_name, p.group_name) && same(o.option_name, p.option_name) && free(o));
    if (hit) chosen.push(hit);
    else rest.push(p);
  }
  // Older orders wrote every pizza of an offer under "1η Πίτσα": give each the next free group.
  for (const p of rest) {
    const byName = all.filter((o) => same(o.option_name, p.option_name));
    const hit = byName.find(free);
    if (hit) chosen.push(hit);
    else if (byName.length === 0) lost = true;
  }

  // "… (με 30cm)" counts only together with 30cm.
  const applies = (o: MenuOption) => {
    const need = neededOption(o.group_name);
    return !need || chosen.some((c) => c.option_name.trim().toLowerCase() === need);
  };
  const groups = [...new Set(all.filter(applies).map((o) => o.group_name))];
  let options = chosen.filter(applies);
  let complete = true;
  const auto = new Set<string>();
  for (const g of groups) {
    const opts = all.filter((o) => o.group_name === g);
    if (!opts.some((o) => o.is_required)) continue;
    // A required group with one option (the crepe base) needs no choice.
    if (opts.length === 1) auto.add(g);
    if (options.some((o) => o.group_name === g)) continue;
    if (opts.length === 1) options.push(opts[0]);
    else complete = false;
  }
  if (isCustomBuild(itemName) && !options.some((o) => !auto.has(o.group_name))) complete = false;
  options = all.filter((o) => options.includes(o)).sort((a, b) => groups.indexOf(a.group_name) - groups.indexOf(b.group_name));
  return { options, complete, lost };
}

export function rebuildOrder<T extends { id: string; name: string }>(
  past: PastItem[],
  menu: T[],
  optionsByItem: Map<string, MenuOption[]>,
): ReorderResult<T> {
  const out: ReorderResult<T> = { lines: [], picks: [], missing: [], changed: [] };
  for (const p of past) {
    const baseName = p.name.replace(/\s*\([^)]*\)\s*$/, '');
    const item =
      menu.find((m) => m.id === p.menu_item_id) ??
      menu.find((m) => same(m.name, p.name)) ??
      menu.find((m) => same(m.name, baseName));
    if (!item) {
      out.missing.push(baseName || p.name);
      continue;
    }
    const quantity = Math.min(50, Math.max(1, Math.round(Number(p.quantity) || 1)));
    const { options, complete, lost } = matchOptions(item.name, p.options, optionsByItem.get(item.id) ?? []);
    if (!complete) {
      out.picks.push({ item, quantity, options });
      continue;
    }
    if (lost) out.changed.push(item.name);
    const key = options.map((o) => o.id).sort().join('|');
    const twin = out.lines.find((l) => l.item.id === item.id && l.options.map((o) => o.id).sort().join('|') === key);
    if (twin) twin.quantity += quantity;
    else out.lines.push({ item, quantity, options });
  }
  return out;
}
