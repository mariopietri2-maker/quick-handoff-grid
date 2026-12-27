import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ImageOff, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ALLERGENS } from '@/lib/allergens';

type Dish = {
  id: string;
  name: string;
  price: number;
  category: string | null;
  description: string | null;
  image_url: string | null;
  allergens: string[] | null;
  updated_at: string;
  stores: { name: string } | null;
  menu_item_modifiers: { group_name: string; option_name: string; price_delta: number }[];
};

/** Dishes that stores added: nobody sees them until they are approved here. */
export default function AdminNewDishes() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['admin-new-dishes'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('menu_items')
        .select('id, name, price, category, description, image_url, allergens, updated_at, stores(name), menu_item_modifiers(group_name, option_name, price_delta)')
        .eq('approval_status', 'pending')
        .order('created_at');
      if (error) throw error;
      return (data ?? []) as Dish[];
    },
  });

  const review = async (d: Dish, approve: boolean) => {
    let note: string | null = null;
    if (!approve) {
      note = window.prompt(`Γιατί δεν εγκρίνεις το «${d.name}»; Το κατάστημα θα το δει.`);
      if (note === null) return;
    }
    setBusy(d.id);
    const { error } = await (supabase as any).rpc('admin_review_dish', {
      p_item_id: d.id, p_approve: approve, p_note: note, p_seen: d.updated_at,
    });
    setBusy(null);
    if (error) toast.error(error.message);
    else toast.success(approve ? `Το «${d.name}» είναι τώρα στο μενού` : 'Το κατάστημα θα δει τον λόγο');
    void qc.invalidateQueries({ queryKey: ['admin-new-dishes'] });
  };

  return (
    <div className="space-y-3">
      <div>
        <h2 className="font-heading text-lg font-bold">Νέα πιάτα</h2>
        <p className="text-sm text-muted-foreground">Τα πρόσθεσαν τα καταστήματα. Οι πελάτες τα βλέπουν μόνο αν τα εγκρίνεις.</p>
      </div>
      {error && <p className="text-sm text-destructive">Δεν φορτώθηκαν: {(error as Error).message}</p>}
      {!isLoading && !error && data.length === 0 && (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Κανένα πιάτο δεν περιμένει έγκριση.</CardContent></Card>
      )}
      {data.map((d) => {
        const groups = [...new Set(d.menu_item_modifiers.map((m) => m.group_name))];
        return (
          <Card key={d.id}>
            <CardContent className="space-y-3 p-3">
              <div className="flex gap-3">
                {d.image_url ? (
                  <img src={d.image_url} alt={d.name} className="h-24 w-24 shrink-0 rounded-lg object-cover" />
                ) : (
                  <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-lg bg-muted text-[11px] text-muted-foreground">
                    <ImageOff className="h-5 w-5" /> Χωρίς φωτό
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-muted-foreground">{d.stores?.name?.trim()} · {d.category ?? 'Χωρίς κατηγορία'}</p>
                  <p className="font-heading font-bold">{d.name}</p>
                  <p className="font-bold tabular-nums">€{Number(d.price).toFixed(2)}</p>
                  {d.description && <p className="text-sm text-muted-foreground">{d.description}</p>}
                </div>
              </div>
              {groups.map((g) => (
                <p key={g} className="text-xs text-muted-foreground">
                  <b>{g}:</b>{' '}
                  {d.menu_item_modifiers.filter((m) => m.group_name === g)
                    .map((m) => `${m.option_name}${Number(m.price_delta) ? ` +€${Number(m.price_delta).toFixed(2)}` : ''}`).join(', ')}
                </p>
              ))}
              {!!d.allergens?.length && (
                <p className="text-xs text-muted-foreground">
                  <b>Αλλεργιογόνα:</b> {ALLERGENS.filter(([k]) => d.allergens!.includes(k)).map(([, l]) => l).join(', ')}
                </p>
              )}
              <div className="flex gap-2">
                <Button className="min-h-11 flex-1" disabled={busy === d.id} onClick={() => void review(d, true)}>
                  <Check className="mr-1 h-4 w-4" /> Έγκριση
                </Button>
                <Button variant="outline" className="min-h-11 flex-1" disabled={busy === d.id} onClick={() => void review(d, false)}>
                  <X className="mr-1 h-4 w-4" /> Απόρριψη
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
