import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { ALLERGENS, allergenLabel, suggestAllergens } from '@/lib/allergens';
import { toast } from 'sonner';

export type AllergenDish = {
  id: string;
  name: string | null;
  category: string | null;
  description: string | null;
  allergens: string[] | null;
  allergens_confirmed_at?: string | null;
};

type Props = {
  items: AllergenDish[];
  /** Called after a save so the menu list shows the new values. */
  onSaved: (ids: string[], patch: { allergens: string[]; allergens_confirmed_at: string }) => void;
};

/** What we start from: the store's own answer, otherwise our suggestion; null = the store has to choose. */
function startingChoice(dish: AllergenDish): string[] | null {
  if (dish.allergens_confirmed_at) return dish.allergens ?? [];
  if (dish.allergens && dish.allergens.length > 0) return dish.allergens;
  const s = suggestAllergens(dish);
  return s.none ? [] : s.likely.length > 0 ? s.likely : null;
}

/**
 * Allergens for the whole menu in a few minutes: each dish comes with a suggestion from its own
 * ingredients, the store corrects it and saves a category at a time. Customers see them only then.
 */
export function AllergenReview({ items, onSaved }: Props) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, string[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => [...new Set(items.map((i) => i.category ?? 'Χωρίς Κατηγορία'))], [items]);
  const missing = items.filter((i) => !i.allergens_confirmed_at).length;
  const missingIn = (cat: string) => items.filter((i) => (i.category ?? 'Χωρίς Κατηγορία') === cat && !i.allergens_confirmed_at).length;
  const current = category ?? categories.find((c) => missingIn(c) > 0) ?? categories[0] ?? null;
  const dishes = items.filter((i) => (i.category ?? 'Χωρίς Κατηγορία') === current);
  const choiceOf = (d: AllergenDish): string[] | null => choices[d.id] ?? startingChoice(d);
  const undecided = dishes.filter((d) => choiceOf(d) === null).length;

  // A new category starts at its first dish, with its tab in view.
  const listRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({ top: 0 });
    tabRef.current?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [current, open]);

  if (items.length === 0) return null;

  const toggle = (d: AllergenDish, key: string) => {
    const now = choiceOf(d) ?? [];
    setChoices((p) => ({ ...p, [d.id]: now.includes(key) ? now.filter((a) => a !== key) : [...now, key] }));
  };

  const save = async () => {
    const ready = dishes.filter((d) => choiceOf(d) !== null);
    if (ready.length === 0) return;
    setSaving(true);
    const confirmedAt = new Date().toISOString();
    // One request per different answer, not one per dish.
    const groups = new Map<string, { allergens: string[]; ids: string[] }>();
    for (const d of ready) {
      const picked = choiceOf(d) ?? [];
      const allergens = ALLERGENS.map(([k]) => k).filter((k) => picked.includes(k));
      const g = groups.get(allergens.join()) ?? { allergens, ids: [] };
      g.ids.push(d.id);
      groups.set(allergens.join(), g);
    }
    for (const { allergens, ids } of groups.values()) {
      const patch = { allergens, allergens_confirmed_at: confirmedAt };
      const { error } = await (supabase as any).from('menu_items').update(patch).in('id', ids);
      if (error) {
        setSaving(false);
        toast.error('Δεν αποθηκεύτηκαν όλα. Δοκίμασε ξανά.');
        return;
      }
      onSaved(ids, patch);
    }
    setSaving(false);
    toast.success(`Αποθηκεύτηκαν ${ready.length} πιάτα`);
    if (undecided > 0) return;
    const next = categories.find((c) => c !== current && missingIn(c) > 0);
    if (next) setCategory(next);
    else setOpen(false);
  };

  return (
    <>
      {missing > 0 ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full flex items-center gap-3 rounded-xl border-2 border-amber-500/60 bg-amber-500/10 px-3 py-3 text-left"
        >
          <AlertTriangle className="h-6 w-6 shrink-0 text-amber-600" />
          <span className="min-w-0 flex-1">
            <span className="block font-heading font-extrabold text-sm text-foreground">
              Αλλεργιογόνα: λείπουν από {missing} {missing === 1 ? 'πιάτο' : 'πιάτα'}
            </span>
            <span className="block text-xs text-muted-foreground">
              Ο πελάτης πρέπει να τα βλέπει πριν παραγγείλει. Έχουμε έτοιμες προτάσεις από τα υλικά σου: έλεγξέ τες και αποθήκευσε.
            </span>
          </span>
          <span className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-heading font-bold text-white">Έλεγχος</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => { setCategory(categories[0] ?? null); setOpen(true); }}
          className="w-full flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left text-sm font-heading"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span className="flex-1">Αλλεργιογόνα: όλα τα πιάτα έτοιμα</span>
          <span className="text-xs text-muted-foreground">Αλλαγή</span>
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[92dvh] max-w-lg flex-col gap-0 p-0">
          <DialogHeader className="border-b border-border px-4 py-3 text-left">
            <DialogTitle className="font-heading">Αλλεργιογόνα</DialogTitle>
            <DialogDescription className="text-xs">
              {items.length - missing} από {items.length} πιάτα έτοιμα. Οι προτάσεις βγαίνουν από τα υλικά: διόρθωσε ό,τι δεν ισχύει.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-1.5 overflow-x-auto border-b border-border px-4 py-2">
            {categories.map((c) => (
              <button
                key={c}
                ref={c === current ? tabRef : undefined}
                type="button"
                onClick={() => setCategory(c)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-heading font-bold ${
                  c === current ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/50'
                }`}
              >
                {missingIn(c) === 0 ? '✓ ' : ''}{c.replace(/^!\s*/, '')}
              </button>
            ))}
          </div>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {dishes.map((d) => {
              const picked = choiceOf(d);
              const { check } = suggestAllergens(d);
              const showAll = expanded.has(d.id);
              const shown = ALLERGENS.filter(([k]) => showAll || (picked ?? []).includes(k) || check.includes(k));
              return (
                <div key={d.id} className={`rounded-xl border p-3 ${picked === null ? 'border-amber-500/60' : 'border-border'}`}>
                  <p className="font-heading font-bold text-sm">{d.name}</p>
                  {d.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{d.description}</p>}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {shown.map(([key, label]) => {
                      const on = (picked ?? []).includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle(d, key)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-heading font-semibold ${
                            on ? 'border-amber-500 bg-amber-500 text-white' : 'border-dashed border-border bg-muted/40'
                          }`}
                        >
                          {label}{!on && check.includes(key) ? ' ;' : ''}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      aria-pressed={picked !== null && picked.length === 0}
                      onClick={() => setChoices((p) => ({ ...p, [d.id]: [] }))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-heading font-semibold ${
                        picked !== null && picked.length === 0 ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-border bg-muted/40'
                      }`}
                    >
                      Κανένα
                    </button>
                    {!showAll && (
                      <button
                        type="button"
                        onClick={() => setExpanded((p) => new Set(p).add(d.id))}
                        className="rounded-full border border-border px-3 py-1.5 text-xs font-heading font-semibold text-primary"
                      >
                        + Άλλο
                      </button>
                    )}
                  </div>
                  {picked === null ? (
                    <p className="mt-2 text-xs font-semibold text-amber-700">Διάλεξε τι περιέχει, ή «Κανένα».</p>
                  ) : check.some((k) => !picked.includes(k)) ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Δες τη συσκευασία: {check.filter((k) => !picked.includes(k)).map(allergenLabel).join(', ')};
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="border-t border-border px-4 py-3">
            <Button className="w-full font-heading" disabled={saving || dishes.length === undecided} onClick={() => void save()}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Τα έλεγξα, αποθήκευση {dishes.length - undecided} {dishes.length - undecided === 1 ? 'πιάτου' : 'πιάτων'}
            </Button>
            {undecided > 0 && (
              <p className="mt-1.5 text-center text-xs text-muted-foreground">
                {undecided === 1 ? '1 πιάτο περιμένει' : `${undecided} πιάτα περιμένουν`} να διαλέξεις.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default AllergenReview;
