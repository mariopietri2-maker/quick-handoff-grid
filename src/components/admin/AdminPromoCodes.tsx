import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

type PromoRow = {
  id: string;
  code: string;
  is_active: boolean;
  discount_type: string;
  discount_value: number;
  free_delivery: boolean | null;
  once_per_customer: boolean | null;
  min_order_amount: number | null;
  current_uses: number | null;
  max_uses: number | null;
  store_id: string | null;
  stores: { name: string | null } | null;
};

type PromoCard = { code?: string; enabled?: boolean } & Record<string, unknown>;

/** Discount codes: turn each on/off. Turning a code on/off also shows/hides its card in the customer app. */
export default function AdminPromoCodes() {
  const qc = useQueryClient();
  const codes = useQuery({
    queryKey: ['admin-promo-codes'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('promo_codes')
        .select('id, code, is_active, discount_type, discount_value, free_delivery, once_per_customer, min_order_amount, current_uses, max_uses, store_id, stores(name)')
        .order('is_active', { ascending: false })
        .order('code');
      if (error) throw error;
      return (data ?? []) as PromoRow[];
    },
  });

  const toggle = async (row: PromoRow, on: boolean) => {
    const { error } = await (supabase as any).from('promo_codes').update({ is_active: on }).eq('id', row.id);
    if (error) { toast.error(error.message); return; }
    // Keep the customer-app card for this code in step with the code.
    const { data: cfg } = await (supabase as any).from('customer_app_config').select('published_config').eq('id', true).maybeSingle();
    const promos = (cfg?.published_config?.promos ?? []) as PromoCard[];
    if (promos.some((p) => (p.code ?? '').toUpperCase() === row.code.toUpperCase())) {
      const next = promos.map((p) => ((p.code ?? '').toUpperCase() === row.code.toUpperCase() ? { ...p, enabled: on } : p));
      await (supabase as any)
        .from('customer_app_config')
        .update({ published_config: { ...cfg.published_config, promos: next } })
        .eq('id', true);
    }
    await (supabase.rpc as any)('log_admin_action', {
      p_action: on ? 'promo_on' : 'promo_off',
      p_target_type: 'promo_code',
      p_target_id: row.id,
      p_description: `${row.code} ${on ? 'ενεργός' : 'ανενεργός'}`,
    }).catch(() => {});
    toast.success(`${row.code}: ${on ? 'ενεργός' : 'ανενεργός'}`);
    void qc.invalidateQueries({ queryKey: ['admin-promo-codes'] });
  };

  const describe = (r: PromoRow) => {
    const parts: string[] = [];
    if (Number(r.discount_value) > 0) {
      parts.push(r.discount_type === 'percentage' ? `-${Number(r.discount_value)}%` : `-€${Number(r.discount_value).toFixed(2)}`);
    }
    if (r.free_delivery) parts.push('δωρεάν παράδοση');
    if (Number(r.min_order_amount ?? 0) > 0) parts.push(`ελάχ. €${Number(r.min_order_amount).toFixed(2)}`);
    if (r.once_per_customer) parts.push('1 φορά ανά πελάτη');
    if (r.max_uses) parts.push(`έως ${r.max_uses} χρήσεις`);
    return parts.join(' · ') || '—';
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div>
          <p className="font-heading font-bold">Κωδικοί έκπτωσης</p>
          <p className="text-sm text-muted-foreground">
            Άναψε ή σβήσε κάθε κωδικό. Όταν σβήνει ένας κωδικός κρύβεται και η κάρτα του στην εφαρμογή.
            Κωδικοί χωρίς κατάστημα τους πληρώνει η Fresh2GO. Δεν ισχύουν μαζί με προσφορές.
          </p>
        </div>
        <div className="rounded-lg border border-border divide-y divide-border text-sm">
          {(codes.data ?? []).map((r) => (
            <div key={r.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold">{r.code}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {r.store_id ? `πληρώνει: ${r.stores?.name ?? 'κατάστημα'}` : 'πληρώνει: Fresh2GO'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">
                  {describe(r)} · χρησιμοποιήθηκε {Number(r.current_uses ?? 0)} φορές
                </p>
              </div>
              <span className={r.is_active ? 'text-emerald-700 text-xs font-semibold' : 'text-muted-foreground text-xs'}>
                {r.is_active ? 'Ενεργός' : 'Ανενεργός'}
              </span>
              <Switch checked={r.is_active} onCheckedChange={(v) => void toggle(r, v)} />
            </div>
          ))}
          {codes.isLoading && <p className="px-3 py-2 text-muted-foreground">Φόρτωση…</p>}
        </div>
      </CardContent>
    </Card>
  );
}
