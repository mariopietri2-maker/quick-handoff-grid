import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Tag, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { TAG_COLORS, StoreTagPills } from '@/hooks/useStoreTags';
import { cn } from '@/lib/utils';

type TagRow = { id: string; label: string; color: string; active: boolean; ends_at: string | null; sort: number; store_tag_links: { store_id: string }[] };

/** Admin creates labels and picks which stores show them; customers see changes within ~2 minutes, no app update. */
export default function AdminStoreTags() {
  const [label, setLabel] = useState('');
  const [color, setColor] = useState('orange');

  const tags = useQuery({
    queryKey: ['admin-store-tags'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('store_tags')
        .select('id, label, color, active, ends_at, sort, store_tag_links(store_id)')
        .order('sort').order('created_at');
      return (data ?? []) as TagRow[];
    },
  });
  const stores = useQuery({
    queryKey: ['admin-tag-stores'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('stores').select('id, name').eq('is_active', true).order('name');
      return (data ?? []) as { id: string; name: string }[];
    },
  });

  const run = async (p: PromiseLike<{ error: any }>, ok?: string) => {
    const { error } = await p;
    if (error) toast.error(error.message); else { if (ok) toast.success(ok); void tags.refetch(); }
  };
  const create = async () => {
    const l = label.trim();
    if (!l) return toast.error('Γράψε το κείμενο της ετικέτας');
    await run((supabase as any).from('store_tags').insert({ label: l, color, sort: (tags.data?.length ?? 0) }), 'Η ετικέτα δημιουργήθηκε — διάλεξε καταστήματα');
    setLabel('');
  };
  const toggleStore = (t: TagRow, storeId: string, on: boolean) =>
    run(on
      ? (supabase as any).from('store_tag_links').insert({ tag_id: t.id, store_id: storeId })
      : (supabase as any).from('store_tag_links').delete().eq('tag_id', t.id).eq('store_id', storeId));
  const update = (t: TagRow, patch: Partial<TagRow>) => run((supabase as any).from('store_tags').update(patch).eq('id', t.id));
  const remove = (t: TagRow) => {
    if (!window.confirm(`Διαγραφή της ετικέτας «${t.label}» από όλα τα καταστήματα;`)) return;
    void run((supabase as any).from('store_tags').delete().eq('id', t.id), 'Διαγράφηκε');
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <div className="flex items-start gap-3">
          <span className="h-10 w-10 rounded-xl bg-primary/10 text-primary grid place-items-center"><Tag className="h-5 w-5" /></span>
          <div>
            <p className="font-heading font-bold">Ετικέτες καταστημάτων</p>
            <p className="text-sm text-muted-foreground">Π.χ. «Δωρεάν διανομή», «Χριστουγεννιάτικο μενού», «Top 10». Εμφανίζονται στις κάρτες καταστημάτων και στις διαφημίσεις μέσα σε 2 λεπτά — χωρίς ενημέρωση εφαρμογής.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input className="h-9 w-56" maxLength={28} placeholder="Κείμενο ετικέτας" value={label} onChange={(e) => setLabel(e.target.value)} />
          <div className="flex gap-1">
            {Object.entries(TAG_COLORS).map(([k, c]) => (
              <button
                key={k} type="button" title={c.name} aria-label={c.name}
                onClick={() => setColor(k)}
                className={cn('h-7 w-7 rounded-full border-2', color === k ? 'border-foreground' : 'border-transparent')}
                style={{ background: c.bg }}
              />
            ))}
          </div>
          {label.trim() && <StoreTagPills tags={[{ label: label.trim(), color }]} />}
          <Button size="sm" onClick={() => void create()}>Δημιουργία</Button>
        </div>

        {(tags.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Καμία ετικέτα ακόμα.</p>}
        <div className="divide-y divide-border">
          {(tags.data ?? []).map((t) => {
            const on = new Set(t.store_tag_links.map((l) => l.store_id));
            const expired = !!t.ends_at && new Date(t.ends_at).getTime() <= Date.now();
            return (
              <div key={t.id} className="py-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StoreTagPills tags={[{ label: t.label, color: t.color }]} />
                  <span className="text-xs text-muted-foreground">{on.size} {on.size === 1 ? 'κατάστημα' : 'καταστήματα'}</span>
                  {expired && <span className="text-xs text-amber-700">Έληξε</span>}
                  <label className="ml-auto flex items-center gap-1.5 text-xs">
                    Ορατή <Switch checked={t.active} onCheckedChange={(v) => void update(t, { active: v })} />
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    Λήγει
                    <Input
                      type="date" className="h-7 w-36 text-xs"
                      defaultValue={t.ends_at ? new Date(t.ends_at).toLocaleDateString('sv-SE', { timeZone: 'Europe/Athens' }) : ''}
                      key={t.ends_at ?? 'none'}
                      onChange={(e) => {
                        const v = e.target.value;
                        void update(t, { ends_at: v ? new Date(`${v}T23:59:59+02:00`).toISOString() : null });
                      }}
                    />
                  </label>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" aria-label="Διαγραφή" onClick={() => remove(t)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(stores.data ?? []).map((s) => (
                    <button
                      key={s.id} type="button"
                      onClick={() => void toggleStore(t, s.id, !on.has(s.id))}
                      className={cn('rounded-full border px-3 py-1 text-xs', on.has(s.id) ? 'border-primary bg-primary/10 font-semibold' : 'border-border text-muted-foreground')}
                    >
                      {on.has(s.id) ? '✓ ' : ''}{s.name.trim()}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
