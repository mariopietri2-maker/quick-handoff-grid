import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Crown, Image as ImageIcon, Sparkles, Loader2, Eye, MousePointerClick, ShoppingBag } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

type Product = 'top_list' | 'home_banner';
type AdRow = {
  id: string; product: 'top_list' | 'home_banner' | 'new_store'; starts_at: string; ends_at: string; days: number;
  price: number; headline: string | null; status: string; review_note: string | null; created_at: string;
};
type Stat = { ad_id: string; views: number; clicks: number; orders: number; sales: number };

const PRODUCTS: { id: Product; title: string; desc: string; icon: typeof Crown; durations: number[] }[] = [
  {
    id: 'top_list',
    title: 'Πρώτη θέση στη λίστα',
    desc: 'Το κατάστημά σου εμφανίζεται πρώτο στην αρχική, με την ένδειξη «Χορηγούμενο». Όσο είσαι κλειστός, εμφανίζεσαι πρώτος στα κλειστά καταστήματα.',
    icon: Crown,
    durations: [1, 3, 7, 14],
  },
  {
    id: 'home_banner',
    title: 'Banner στην αρχική',
    desc: 'Μεγάλη κάρτα με φωτογραφία και το μήνυμά σου (π.χ. «1+1 σε όλες τις πίτσες») στην κορυφή της αρχικής.',
    icon: ImageIcon,
    durations: [7, 14],
  },
];

const PRODUCT_LABEL: Record<string, string> = {
  top_list: 'Πρώτη θέση', home_banner: 'Banner αρχικής', new_store: 'Νέο κατάστημα (δωρεάν)',
};

const athensToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Athens' });
const fmt = (iso: string) => new Date(iso).toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Athens' });

/** Store buys paid placements in the customer app; the price comes off its next payout. */
export default function StoreAds({ storeId }: { storeId: string }) {
  const qc = useQueryClient();
  const [product, setProduct] = useState<Product>('top_list');
  const [days, setDays] = useState(7);
  const [start, setStart] = useState(athensToday());
  const [headline, setHeadline] = useState('');
  const [buying, setBuying] = useState(false);

  const settings = useQuery({
    queryKey: ['ad-prices'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('platform_settings').select('ad_prices, ad_auto_approve').eq('id', 1).maybeSingle();
      return data as { ad_prices: any; ad_auto_approve: boolean } | null;
    },
  });

  const ads = useQuery({
    queryKey: ['store-ads', storeId],
    queryFn: async () => {
      const { data } = await (supabase as any).from('store_ads')
        .select('id, product, starts_at, ends_at, days, price, headline, status, review_note, created_at')
        .eq('store_id', storeId).order('starts_at', { ascending: false }).limit(20);
      return (data ?? []) as AdRow[];
    },
  });

  const stats = useQuery({
    queryKey: ['store-ad-stats', storeId],
    queryFn: async () => {
      const { data } = await (supabase as any).rpc('store_ad_stats', { p_store_id: storeId });
      return new Map(((data ?? []) as Stat[]).map((s) => [s.ad_id, s]));
    },
    refetchInterval: 60_000,
  });

  const price = useMemo(() => {
    const p = settings.data?.ad_prices ?? {};
    if (product === 'home_banner') return Math.ceil(days / 7) * Number(p.home_banner?.week ?? 40);
    return Math.floor(days / 7) * Number(p.top_list?.week ?? 25) + (days % 7) * Number(p.top_list?.day ?? 5);
  }, [settings.data, product, days]);

  const def = PRODUCTS.find((p) => p.id === product)!;

  const buy = async () => {
    if (!window.confirm(`${def.title} για ${days} ${days === 1 ? 'ημέρα' : 'ημέρες'} από ${start.split('-').reverse().join('/')}: €${price.toFixed(2)}.\nΤο ποσό αφαιρείται από την επόμενη πληρωμή σου. Συνέχεια;`)) return;
    setBuying(true);
    const { error } = await (supabase as any).rpc('store_buy_ad', {
      p_store_id: storeId, p_product: product, p_start: start, p_days: days,
      p_headline: product === 'home_banner' ? headline : null,
    });
    setBuying(false);
    if (error) return toast.error(error.message);
    toast.success(settings.data?.ad_auto_approve ? 'Η προβολή κλείστηκε!' : 'Στάλθηκε! Θα ενεργοποιηθεί μόλις εγκριθεί.');
    setHeadline('');
    void qc.invalidateQueries({ queryKey: ['store-ads', storeId] });
  };

  const cancel = async (id: string) => {
    if (!window.confirm('Ακύρωση αυτής της προβολής; Αν έχει χρεωθεί, το ποσό επιστρέφεται.')) return;
    const { error } = await (supabase as any).rpc('store_cancel_ad', { p_ad_id: id });
    if (error) return toast.error(error.message);
    toast.success('Ακυρώθηκε');
    void qc.invalidateQueries({ queryKey: ['store-ads', storeId] });
  };

  const now = Date.now();
  const statusOf = (a: AdRow) => {
    if (a.status === 'pending') return { label: 'Περιμένει έγκριση', cls: 'text-amber-700 border-amber-500/40' };
    if (a.status === 'rejected') return { label: 'Απορρίφθηκε', cls: 'text-destructive border-destructive/40' };
    if (a.status === 'cancelled') return { label: 'Ακυρώθηκε', cls: 'text-muted-foreground' };
    if (new Date(a.ends_at).getTime() <= now) return { label: 'Ολοκληρώθηκε', cls: 'text-muted-foreground' };
    if (new Date(a.starts_at).getTime() > now) return { label: 'Προγραμματισμένη', cls: 'text-sky-700 border-sky-500/40' };
    return { label: 'Σε προβολή τώρα', cls: 'text-emerald-700 border-emerald-500/40 bg-emerald-500/10' };
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex items-start gap-3">
            <span className="h-10 w-10 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0"><Megaphone className="h-5 w-5" /></span>
            <div>
              <p className="font-heading font-bold">Προβολή στην εφαρμογή</p>
              <p className="text-sm text-muted-foreground">Φέρε περισσότερες παραγγελίες. Πληρώνεις από την επόμενη πληρωμή σου — χωρίς κάρτα.</p>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {PRODUCTS.map((p) => {
              const Icon = p.icon;
              const on = p.id === product;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { setProduct(p.id); setDays(p.durations.includes(days) ? days : p.durations[0]); }}
                  className={cn('text-left rounded-xl border p-3 transition-colors', on ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50')}
                >
                  <div className="flex items-center gap-2 font-heading font-semibold text-sm"><Icon className="h-4 w-4 text-primary" />{p.title}</div>
                  <p className="text-xs text-muted-foreground mt-1">{p.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Διάρκεια</span>
            {def.durations.map((d) => (
              <Button key={d} size="sm" variant={d === days ? 'default' : 'outline'} className="h-8" onClick={() => setDays(d)}>
                {d === 1 ? '1 ημέρα' : d % 7 === 0 ? `${d / 7} ${d === 7 ? 'εβδομάδα' : 'εβδομάδες'}` : `${d} ημέρες`}
              </Button>
            ))}
            <span className="text-sm text-muted-foreground ml-2">από</span>
            <Input type="date" className="h-8 w-40" value={start} min={athensToday()} onChange={(e) => setStart(e.target.value)} />
          </div>

          {product === 'home_banner' && (
            <Input
              placeholder="Μήνυμα banner (π.χ. 1+1 σε όλες τις πίτσες)"
              maxLength={60}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
            />
          )}

          <div className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2">
            <span className="text-sm">Κόστος <b className="text-lg tabular-nums">€{price.toFixed(2)}</b> <span className="text-xs text-muted-foreground">· αφαιρείται από την πληρωμή</span></span>
            <Button onClick={() => void buy()} disabled={buying} className="font-heading">
              {buying && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Κλείσε προβολή
            </Button>
          </div>
        </CardContent>
      </Card>

      {(ads.data?.length ?? 0) > 0 && (
        <Card>
          <CardContent className="p-4">
            <p className="font-heading font-bold mb-2">Οι προβολές μου</p>
            <div className="divide-y divide-border">
              {ads.data!.map((a) => {
                const st = statusOf(a);
                const s = stats.data?.get(a.id);
                const upcoming = (a.status === 'pending' || a.status === 'active') && new Date(a.starts_at).getTime() > now;
                return (
                  <div key={a.id} className="py-3 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {a.product === 'new_store' ? <Sparkles className="h-4 w-4 text-primary" /> : null}
                      <span className="font-medium text-sm">{PRODUCT_LABEL[a.product]}</span>
                      <span className="text-xs text-muted-foreground">{fmt(a.starts_at)} – {fmt(new Date(new Date(a.ends_at).getTime() - 1000).toISOString())}</span>
                      <Badge variant="outline" className={cn('text-[11px]', st.cls)}>{st.label}</Badge>
                      <span className="ml-auto text-sm font-semibold tabular-nums">{Number(a.price) > 0 ? `€${Number(a.price).toFixed(2)}` : 'Δωρεάν'}</span>
                    </div>
                    {a.headline && <p className="text-xs text-muted-foreground">«{a.headline}»</p>}
                    {a.status === 'rejected' && a.review_note && <p className="text-xs text-destructive">{a.review_note}</p>}
                    {s && (a.status === 'active') && (
                      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {s.views} προβολές</span>
                        <span className="flex items-center gap-1"><MousePointerClick className="h-3.5 w-3.5" /> {s.clicks} πατήματα</span>
                        <span className="flex items-center gap-1"><ShoppingBag className="h-3.5 w-3.5" /> {s.orders} παραγγελίες · €{Number(s.sales).toFixed(2)}</span>
                      </div>
                    )}
                    {upcoming && (
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive" onClick={() => void cancel(a.id)}>Ακύρωση</Button>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
