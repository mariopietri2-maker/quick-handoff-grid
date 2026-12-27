import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Trash2, Search } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { fetchMenuOptions, groupOptionsByItem } from '@/lib/menu-options';
import { matchOptions, type MenuOption as Mod } from '@/lib/reorder';

type MenuItem = { id: string; name: string; price: number; category: string | null; is_available: boolean | null };
type Opt = { group_name: string; option_name: string };
type Line = {
  key: string;
  menu_item_id: string;
  quantity: number;
  /** chosen options, by group and name ("mozzarella" can be on the 1st and on the 2nd pizza) */
  options: Opt[];
};

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  order: {
    id: string;
    store_id: string;
    total_amount: number | string | null;
    delivery_fee?: number | string | null;
    tip_amount?: number | string | null;
    discount_amount?: number | string | null;
    payment_method?: string | null;
  };
  onSaved?: () => void;
};

const money = (n: number) => `€${n.toFixed(2)}`;
const cleanCat = (c: string | null) => (c ?? '').replace(/^!\s*/, '').trim() || 'Άλλα';
/** Groups named "… (με 30cm)" only apply when that option is picked (free drink with 30cm). */
const needsOption = (g: string) => (/\(με\s+([^)]+)\)\s*$/i.exec(g)?.[1] ?? '').trim().toLowerCase() || null;
const lower = (v: string) => v.trim().toLowerCase();
const sameOption = (a: Opt, b: Opt) => lower(a.group_name) === lower(b.group_name) && lower(a.option_name) === lower(b.option_name);
/** Options of a saved order, in the groups the menu has now. Unknown ones stay as they were. */
const placeOptions = (name: string, saved: Opt[], list: Mod[]): Opt[] => {
  const known = saved.filter((o) => list.some((m) => lower(m.option_name) === lower(o.option_name)));
  const placed = matchOptions(name, known, list).options
    .filter((m) => known.some((o) => lower(o.option_name) === lower(m.option_name)))
    .map(({ group_name, option_name }) => ({ group_name, option_name }));
  return [...placed, ...saved.filter((o) => !known.includes(o))];
};
const groupTitle = (g: string) => g.replace(/\s*\(με\s+[^)]+\)\s*$/i, '').trim() || g;

/**
 * Store changes an accepted order: quantities, remove lines, change options
 * (ingredients, size), add items. Prices follow the menu; the server recalculates
 * and, for card orders, only allows a lower total (difference refunded to the card).
 */
export default function StoreEditOrderDialog({ open, onOpenChange, order, onSaved }: Props) {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [mods, setMods] = useState<Mod[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);

  const isCard = String(order.payment_method ?? '').toLowerCase() === 'card';
  const oldFood = Number(order.total_amount ?? 0);
  const extras = Number(order.delivery_fee ?? 0) + Number(order.tip_amount ?? 0);
  const hadDiscount = Number(order.discount_amount ?? 0) > 0;
  const discountRate = hadDiscount ? Number(order.discount_amount) / Math.max(0.01, oldFood + Number(order.discount_amount)) : 0;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setExpanded(null);
    setAdding(false);
    setSearch('');
    setReason('');
    (async () => {
      const [{ data: items }, { data: menuRows }] = await Promise.all([
        (supabase as any)
          .from('order_items')
          .select('id, menu_item_id, quantity, created_at, order_item_modifiers(group_name, option_name)')
          .eq('order_id', order.id)
          .order('created_at'),
        (supabase as any)
          .from('menu_items')
          .select('id, name, price, category, is_available')
          .eq('store_id', order.store_id)
          .order('category')
          .order('name'),
      ]);
      const menuList = (menuRows ?? []) as MenuItem[];
      const modRows = await fetchMenuOptions(menuList.map((m) => m.id));
      if (cancelled) return;
      const byItem = groupOptionsByItem(modRows);
      const nameOf = new Map(menuList.map((m) => [m.id, m.name]));
      setMenu(menuList);
      setMods(modRows);
      setLines(
        ((items ?? []) as any[])
          .filter((r) => r.menu_item_id)
          .map((r) => ({
            key: r.id,
            menu_item_id: r.menu_item_id,
            quantity: Number(r.quantity ?? 1),
            options: placeOptions(
              nameOf.get(r.menu_item_id) ?? '',
              (r.order_item_modifiers ?? []).map((m: any) => ({ group_name: String(m.group_name ?? ''), option_name: String(m.option_name ?? '') })),
              byItem.get(r.menu_item_id) ?? [],
            ),
          })),
      );
      setLoading(false);
    })().catch(() => {
      if (cancelled) return;
      setLoading(false);
      toast.error('Δεν φόρτωσε το μενού. Κλείσε το παράθυρο και δοκίμασε ξανά.');
    });
    return () => {
      cancelled = true;
    };
  }, [open, order.id, order.store_id]);

  const menuById = useMemo(() => new Map(menu.map((m) => [m.id, m])), [menu]);
  const modsByItem = useMemo(() => groupOptionsByItem(mods), [mods]);

  const unitPrice = (l: Line) => {
    const base = Number(menuById.get(l.menu_item_id)?.price ?? 0);
    const list = modsByItem.get(l.menu_item_id) ?? [];
    const extra = l.options.reduce((s, o) => {
      const hit = list.find((m) => sameOption(m, o)) ?? list.find((m) => lower(m.option_name) === lower(o.option_name));
      return s + Number(hit?.price_delta ?? 0);
    }, 0);
    return base + extra;
  };

  const newSub = lines.reduce((s, l) => s + unitPrice(l) * l.quantity, 0);
  const newFood = Math.round(Math.max(0, newSub * (1 - discountRate)) * 100) / 100;
  const diff = Math.round((newFood - oldFood) * 100) / 100;
  const blocked = isCard && diff > 0.004;

  const setQty = (key: string, q: number) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, quantity: Math.max(1, Math.min(50, q)) } : l)));
  const removeLine = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));

  const toggleOption = (key: string, m: Mod) =>
    setLines((ls) =>
      ls.map((l) => {
        if (l.key !== key) return l;
        const has = l.options.some((o) => sameOption(o, m));
        let opts = l.options;
        if (m.is_multi) {
          opts = has ? opts.filter((o) => !sameOption(o, m)) : [...opts, { group_name: m.group_name, option_name: m.option_name }];
        } else {
          opts = opts.filter((o) => o.group_name !== m.group_name);
          if (!has || m.is_required) opts = [...opts, { group_name: m.group_name, option_name: m.option_name }];
        }
        // Drop options from groups that no longer apply (e.g. free drink after leaving 30cm).
        const picked = new Set(opts.map((o) => o.option_name.toLowerCase()));
        opts = opts.filter((o) => {
          const need = needsOption(o.group_name);
          return !need || picked.has(need);
        });
        return { ...l, options: opts };
      }),
    );

  const addItem = (mi: MenuItem) => {
    const list = modsByItem.get(mi.id) ?? [];
    // Required single-choice groups start on their first option.
    const defaults: Line['options'] = [];
    const seen = new Set<string>();
    for (const m of list) {
      if (m.is_required && !m.is_multi && !needsOption(m.group_name) && !seen.has(m.group_name)) {
        seen.add(m.group_name);
        defaults.push({ group_name: m.group_name, option_name: m.option_name });
      }
    }
    const key = `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setLines((ls) => [...ls, { key, menu_item_id: mi.id, quantity: 1, options: defaults }]);
    setAdding(false);
    setSearch('');
    if (list.length) setExpanded(key);
  };

  const save = async () => {
    if (!lines.length) {
      toast.error('Η παραγγελία πρέπει να έχει τουλάχιστον ένα προϊόν. Για όλη την παραγγελία πάτα Ακύρωση.');
      return;
    }
    setSaving(true);
    try {
      const p_items = lines.map((l) => ({
        menu_item_id: l.menu_item_id,
        quantity: l.quantity,
        modifiers: l.options.map((o) => ({ group_name: o.group_name, option_name: o.option_name })),
      }));
      const { data, error } = await (supabase.rpc as any)('store_edit_order', {
        p_order_id: order.id,
        p_items,
        p_reason: reason.trim() || null,
      });
      if (error) throw error;
      const r = (data ?? {}) as { new_total?: number; refund?: number; customer_pays?: number };
      toast.success(
        Number(r.refund ?? 0) > 0
          ? `Αποθηκεύτηκε. Νέο σύνολο ${money(Number(r.customer_pays ?? 0))}, επιστροφή ${money(Number(r.refund))} στην κάρτα.`
          : `Αποθηκεύτηκε. Νέο σύνολο ${money(Number(r.customer_pays ?? 0))}.`,
      );
      onOpenChange(false);
      onSaved?.();
    } catch (e: any) {
      toast.error(e?.message ?? 'Δεν αποθηκεύτηκε');
    } finally {
      setSaving(false);
    }
  };

  const filteredMenu = menu.filter(
    (m) => m.is_available !== false && (!search.trim() || m.name.toLowerCase().includes(search.trim().toLowerCase())),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Αλλαγή παραγγελίας</DialogTitle>
          <DialogDescription>
            Άλλαξε ποσότητες, υλικά ή πρόσθεσε προϊόντα. Η τιμή υπολογίζεται από το μενού.
            {isCard && ' Πληρωμή με κάρτα: μπορείς μόνο να μειώσεις το ποσό, η διαφορά επιστρέφεται στην κάρτα.'}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Φόρτωση…</p>
        ) : (
          <div className="space-y-2">
            {lines.map((l) => {
              const mi = menuById.get(l.menu_item_id);
              const list = modsByItem.get(l.menu_item_id) ?? [];
              const picked = new Set(l.options.map((o) => o.option_name.toLowerCase()));
              const groups = [...new Set(list.map((m) => m.group_name))].filter((g) => {
                const need = needsOption(g);
                return !need || picked.has(need);
              });
              return (
                <div key={l.key} className="rounded-lg border border-border p-2">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm truncate">{mi?.name ?? 'Προϊόν'}</p>
                      {l.options.length > 0 && (
                        <p className="text-xs text-muted-foreground truncate">{l.options.map((o) => o.option_name).join(', ')}</p>
                      )}
                    </div>
                    <span className="tabular-nums text-sm font-semibold w-16 text-right">{money(unitPrice(l) * l.quantity)}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <Button type="button" size="icon" variant="outline" className="h-8 w-8" onClick={() => setQty(l.key, l.quantity - 1)} disabled={l.quantity <= 1}>
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="w-7 text-center font-bold tabular-nums">{l.quantity}</span>
                    <Button type="button" size="icon" variant="outline" className="h-8 w-8" onClick={() => setQty(l.key, l.quantity + 1)}>
                      <Plus className="h-4 w-4" />
                    </Button>
                    {list.length > 0 && (
                      <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => setExpanded(expanded === l.key ? null : l.key)}>
                        {expanded === l.key ? 'Κλείσιμο' : 'Υλικά / επιλογές'}
                      </Button>
                    )}
                    <Button type="button" size="icon" variant="ghost" className="h-8 w-8 ml-auto text-destructive" onClick={() => removeLine(l.key)} title="Αφαίρεση">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {expanded === l.key && (
                    <div className="mt-2 space-y-2">
                      {groups.map((g) => (
                        <div key={g}>
                          <p className="text-[11px] font-bold uppercase text-muted-foreground mb-1">{groupTitle(g)}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {list
                              .filter((m) => m.group_name === g)
                              .map((m) => {
                                const on = l.options.some((o) => sameOption(o, m));
                                return (
                                  <button
                                    key={m.option_name}
                                    type="button"
                                    onClick={() => toggleOption(l.key, m)}
                                    className={cn(
                                      'rounded-full border px-2.5 py-1 text-xs',
                                      on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background',
                                    )}
                                  >
                                    {m.option_name}
                                    {Number(m.price_delta) !== 0 && ` +${Number(m.price_delta).toFixed(2)}`}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {adding ? (
              <div className="rounded-lg border border-border p-2 space-y-2">
                <div className="relative">
                  <Search className="h-4 w-4 absolute left-2 top-2.5 text-muted-foreground" />
                  <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Αναζήτηση στο μενού" className="pl-8" />
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-border">
                  {filteredMenu.map((m) => (
                    <button key={m.id} type="button" onClick={() => addItem(m)} className="w-full flex items-center justify-between gap-2 py-2 text-left text-sm hover:bg-muted/50 px-1">
                      <span className="min-w-0">
                        <span className="block truncate">{m.name}</span>
                        <span className="block text-[11px] text-muted-foreground">{cleanCat(m.category)}</span>
                      </span>
                      <span className="tabular-nums">{money(Number(m.price))}</span>
                    </button>
                  ))}
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>Άκυρο</Button>
              </div>
            ) : (
              <Button type="button" variant="outline" className="w-full" onClick={() => setAdding(true)}>
                <Plus className="h-4 w-4 mr-1" /> Προσθήκη προϊόντος
              </Button>
            )}

            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Αιτία (π.χ. τελείωσε η μοτσαρέλα) — τη βλέπει ο πελάτης" />

            <div className="rounded-lg bg-muted/50 p-3 text-sm space-y-1">
              <div className="flex justify-between"><span>Πριν</span><span className="tabular-nums">{money(oldFood + extras)}</span></div>
              <div className="flex justify-between font-bold"><span>Τώρα</span><span className="tabular-nums">{money(newFood + extras)}</span></div>
              {hadDiscount && <p className="text-xs text-muted-foreground">Η έκπτωση του κωδικού υπολογίζεται ξανά στο νέο ποσό.</p>}
              {diff < -0.004 && isCard && <p className="text-xs text-emerald-700">Επιστρέφονται {money(-diff)} στην κάρτα του πελάτη.</p>}
              {diff < -0.004 && !isCard && <p className="text-xs">Ο πελάτης πληρώνει {money(-diff)} λιγότερα σε μετρητά.</p>}
              {diff > 0.004 && !isCard && <p className="text-xs">Ο πελάτης πληρώνει {money(diff)} περισσότερα σε μετρητά.</p>}
              {blocked && <p className="text-xs text-destructive font-semibold">Πληρωμή με κάρτα: δεν γίνεται να αυξηθεί το ποσό.</p>}
            </div>

            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Άκυρο</Button>
              <Button type="button" className="flex-1 font-bold" disabled={saving || blocked || !lines.length} onClick={() => void save()}>
                {saving ? '…' : 'Αποθήκευση'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
