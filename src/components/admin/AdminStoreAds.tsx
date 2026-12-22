import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Megaphone, Check, X, Gift } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import AdminStoreTags from './AdminStoreTags';

type Ad = {
  id: string; store_id: string; product: string; starts_at: string; ends_at: string; days: number; price: number;
  headline: string | null; status: string; created_at: string; stores: { name: string } | null;
};
const LABEL: Record<string, string> = { top_list: 'Πρώτη θέση', home_banner: 'Banner αρχικής', new_store: 'Νέο κατάστημα' };
const fmt = (iso: string) => new Date(iso).toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Athens' });

/** Admin: approve store ad purchases, set prices and slots, give free placements, see results. */
export default function AdminStoreAds() {
  const [grantStore, setGrantStore] = useState('');

  const settings = useQuery({
    queryKey: ['admin-ad-settings'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('platform_settings')
        .select('ad_prices, ad_slots, ad_auto_approve, ad_new_store_days').eq('id', 1).maybeSingle();
      return data as { ad_prices: any; ad_slots: any; ad_auto_approve: boolean; ad_new_store_days: number } | null;
    },
  });
  const ads = useQuery({
    queryKey: ['admin-store-ads'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('store_ads')
        .select('id, store_id, product, starts_at, ends_at, days, price, headline, status, created_at, stores(name)')
        .order('created_at', { ascending: false }).limit(100);
      return (data ?? []) as Ad[];
    },
    refetchInterval: 30_000,
  });
  const stores = useQuery({
    queryKey: ['admin-ad-stores'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('stores').select('id, name').eq('is_active', true).order('name');
      return (data ?? []) as { id: string; name: string }[];
    },
  });
  const stats = useQuery({
    queryKey: ['admin-ad-stats', (stores.data ?? []).map((s) => s.id).join(',')],
    enabled: !!stores.data,
    queryFn: async () => {
      const all = await Promise.all((stores.data ?? []).map((s) => (supabase as any).rpc('store_ad_stats', { p_store_id: s.id })));
      const m = new Map<string, { views: number; clicks: number; orders: number; sales: number }>();
      all.forEach((r: any) => (r.data ?? []).forEach((x: any) => m.set(x.ad_id, x)));
      return m;
    },
  });

  const save = async (patch: Record<string, unknown>) => {
    const { error } = await (supabase as any).from('platform_settings').update(patch).eq('id', 1);
    if (error) toast.error(error.message); else { toast.success('Αποθηκεύτηκε'); void settings.refetch(); }
  };
  const review = async (id: string, approve: boolean) => {
    const note = approve ? null : window.prompt('Λόγος απόρριψης (το βλέπει το κατάστημα)', '') ?? null;
    if (!approve && note === null) return;
    const { error } = await (supabase as any).rpc('admin_review_ad', { p_ad_id: id, p_approve: approve, p_note: note });
    if (error) toast.error(error.message); else { toast.success(approve ? 'Εγκρίθηκε και χρεώθηκε' : 'Απορρίφθηκε'); void ads.refetch(); }
  };
  const cancel = async (id: string) => {
    if (!window.confirm('Διακοπή αυτής της προβολής; Το ποσό επιστρέφεται στο κατάστημα.')) return;
    const { error } = await (supabase as any).rpc('store_cancel_ad', { p_ad_id: id });
    if (error) toast.error(error.message); else { toast.success('Διακόπηκε'); void ads.refetch(); }
  };
  const grant = async (product: string, days: number) => {
    if (!grantStore) return toast.error('Διάλεξε κατάστημα');
    const { error } = await (supabase as any).rpc('admin_grant_ad', { p_store_id: grantStore, p_product: product, p_days: days });
    if (error) toast.error(error.message); else { toast.success('Δόθηκε δωρεάν προβολή'); void ads.refetch(); }
  };

  const p = settings.data?.ad_prices ?? {};
  const slots = settings.data?.ad_slots ?? {};
  const pending = (ads.data ?? []).filter((a) => a.status === 'pending');
  const now = Date.now();
  const revenue = (ads.data ?? []).filter((a) => a.status === 'active').reduce((s, a) => s + Number(a.price), 0);

  const num = (val: unknown, onSave: (n: number) => void, w = 'w-20') => (
    <Input
      type="number" min={0} step={1} className={cn('h-8', w)}
      defaultValue={String(val ?? '')} key={String(val)}
      onBlur={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n >= 0 && n !== Number(val)) onSave(n); }}
    />
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="h-10 w-10 rounded-xl bg-primary/10 text-primary grid place-items-center"><Megaphone className="h-5 w-5" /></span>
              <div>
                <p className="font-heading font-bold">Διαφημίσεις καταστημάτων</p>
                <p className="text-sm text-muted-foreground">Τα καταστήματα αγοράζουν από την εφαρμογή τους → «Προβολή». Η χρέωση αφαιρείται από την πληρωμή τους.</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Έσοδα (εγκεκριμένες)</p>
              <p className="text-lg font-extrabold tabular-nums">€{revenue.toFixed(2)}</p>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 text-sm">
            <div className="rounded-lg border p-3 space-y-2">
              <p className="font-semibold">Πρώτη θέση λίστας</p>
              <div className="flex flex-wrap items-center gap-2">€/ημέρα {num(p.top_list?.day ?? 5, (n) => save({ ad_prices: { ...p, top_list: { ...p.top_list, day: n } } }))}
                €/εβδομάδα {num(p.top_list?.week ?? 25, (n) => save({ ad_prices: { ...p, top_list: { ...p.top_list, week: n } } }))}</div>
              <div className="flex items-center gap-2">Μέγιστα καταστήματα ταυτόχρονα {num(slots.top_list ?? 2, (n) => save({ ad_slots: { ...slots, top_list: n } }), 'w-16')}</div>
            </div>
            <div className="rounded-lg border p-3 space-y-2">
              <p className="font-semibold">Banner αρχικής</p>
              <div className="flex items-center gap-2">€/εβδομάδα {num(p.home_banner?.week ?? 40, (n) => save({ ad_prices: { ...p, home_banner: { week: n } } }))}</div>
              <div className="flex items-center gap-2">Μέγιστα banner ταυτόχρονα {num(slots.home_banner ?? 3, (n) => save({ ad_slots: { ...slots, home_banner: n } }), 'w-16')}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              <Switch checked={!!settings.data?.ad_auto_approve} onCheckedChange={(v) => void save({ ad_auto_approve: v })} />
              Αυτόματη έγκριση
            </label>
            <span className="flex items-center gap-2">Δωρεάν προβολή νέου καταστήματος {num(settings.data?.ad_new_store_days ?? 14, (n) => save({ ad_new_store_days: Math.min(60, Math.round(n)) }), 'w-16')} ημέρες</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Gift className="h-4 w-4 text-primary" />
            <select className="h-8 rounded-md border border-input bg-background px-2 text-sm" value={grantStore} onChange={(e) => setGrantStore(e.target.value)}>
              <option value="">Δώρο σε κατάστημα…</option>
              {(stores.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <Button size="sm" variant="outline" onClick={() => void grant('top_list', 7)}>1 εβδ. πρώτη θέση</Button>
            <Button size="sm" variant="outline" onClick={() => void grant('home_banner', 7)}>1 εβδ. banner</Button>
          </div>
        </CardContent>
      </Card>

      <AdminStoreTags />

      {pending.length > 0 && (
        <Card className="border-amber-500/40">
          <CardContent className="p-4">
            <p className="font-heading font-bold mb-2">Περιμένουν έγκριση ({pending.length})</p>
            {pending.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-2 border-t py-2 text-sm">
                <span className="font-medium">{a.stores?.name?.trim()}</span>
                <span>{LABEL[a.product]}</span>
                <span className="text-muted-foreground">{fmt(a.starts_at)} · {a.days} ημ.</span>
                {a.headline && <span className="text-muted-foreground">«{a.headline}»</span>}
                <b className="tabular-nums">€{Number(a.price).toFixed(2)}</b>
                <span className="ml-auto flex gap-1">
                  <Button size="sm" className="h-7" onClick={() => void review(a.id, true)}><Check className="h-3.5 w-3.5 mr-1" />Έγκριση</Button>
                  <Button size="sm" variant="outline" className="h-7" onClick={() => void review(a.id, false)}><X className="h-3.5 w-3.5 mr-1" />Απόρριψη</Button>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-4">
          <p className="font-heading font-bold mb-2">Όλες οι προβολές</p>
          {(ads.data ?? []).filter((a) => a.status !== 'pending').length === 0 && <p className="text-sm text-muted-foreground">Καμία ακόμα.</p>}
          {(ads.data ?? []).filter((a) => a.status !== 'pending').map((a) => {
            const live = a.status === 'active' && new Date(a.starts_at).getTime() <= now && new Date(a.ends_at).getTime() > now;
            const ended = a.status === 'active' && new Date(a.ends_at).getTime() <= now;
            const s = stats.data?.get(a.id);
            return (
              <div key={a.id} className="flex flex-wrap items-center gap-2 border-t py-2 text-sm">
                <span className="font-medium">{a.stores?.name?.trim()}</span>
                <span>{LABEL[a.product]}</span>
                <span className="text-muted-foreground">{fmt(a.starts_at)} – {fmt(new Date(new Date(a.ends_at).getTime() - 1000).toISOString())}</span>
                <Badge variant="outline" className={cn('text-[11px]', live && 'text-emerald-700 border-emerald-500/40')}>
                  {live ? 'Σε προβολή' : ended ? 'Ολοκληρώθηκε' : a.status === 'active' ? 'Προγραμματισμένη' : a.status === 'rejected' ? 'Απορρίφθηκε' : 'Ακυρώθηκε'}
                </Badge>
                {s && <span className="text-xs text-muted-foreground">{s.views} προβολές · {s.clicks} πατήματα · {s.orders} παραγγελίες</span>}
                <b className="ml-auto tabular-nums">{Number(a.price) > 0 ? `€${Number(a.price).toFixed(2)}` : 'Δωρεάν'}</b>
                {a.status === 'active' && !ended && (
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive" onClick={() => void cancel(a.id)}>Διακοπή</Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
