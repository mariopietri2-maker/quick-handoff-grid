import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, PlayCircle, FlaskConical } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

type RunResult = { store: string; status: string; amount?: number; error?: string };

const STATUS_LABEL: Record<string, string> = {
  paid: 'Πληρώθηκε',
  would_pay: 'Θα πληρωθεί',
  failed: 'Απέτυχε',
  below_minimum: 'Κάτω από το ελάχιστο',
  onboarding_incomplete: 'Δεν έχει συνδέσει τράπεζα',
  waiting_for_stripe_funds: 'Αναμονή χρημάτων στη Stripe',
  already_paid_this_week: 'Πληρώθηκε ήδη αυτή την εβδομάδα',
  account_error: 'Σφάλμα λογαριασμού Stripe',
};

/** Automatic weekly store payouts (Stripe Connect): on/off, minimum, status, history, run now. */
export default function AdminStorePayouts() {
  const qc = useQueryClient();
  const [running, setRunning] = useState<null | 'dry' | 'real'>(null);
  const [lastRun, setLastRun] = useState<RunResult[] | null>(null);

  const settings = useQuery({
    queryKey: ['payout-settings'],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('platform_settings')
        .select('store_auto_payouts_enabled, store_payout_min')
        .eq('id', 1)
        .maybeSingle();
      return data as { store_auto_payouts_enabled: boolean; store_payout_min: number } | null;
    },
  });

  const stores = useQuery({
    queryKey: ['payout-stores'],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('stores')
        .select('id, name, stripe_account_id, stripe_payouts_enabled')
        .eq('is_active', true)
        .order('name');
      return (data ?? []) as { id: string; name: string; stripe_account_id: string | null; stripe_payouts_enabled: boolean }[];
    },
  });

  const history = useQuery({
    queryKey: ['payout-history'],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('store_payouts')
        .select('id, amount, status, created_at, error, stores(name)')
        .order('created_at', { ascending: false })
        .limit(10);
      return (data ?? []) as { id: string; amount: number; status: string; created_at: string; error: string | null; stores: { name: string } | null }[];
    },
  });

  const save = async (patch: Partial<{ store_auto_payouts_enabled: boolean; store_payout_min: number }>) => {
    const { error } = await (supabase as any).from('platform_settings').update(patch).eq('id', 1);
    if (error) toast.error(error.message);
    else void qc.invalidateQueries({ queryKey: ['payout-settings'] });
  };

  const run = async (dry: boolean) => {
    setRunning(dry ? 'dry' : 'real');
    try {
      const { data, error } = await supabase.functions.invoke('store-payouts', { body: { dry_run: dry } });
      if (error) throw error;
      setLastRun((data?.results ?? []) as RunResult[]);
      if (!dry) {
        void qc.invalidateQueries({ queryKey: ['payout-history'] });
        toast.success('Η πληρωμή ολοκληρώθηκε — δες τα αποτελέσματα');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Αποτυχία');
    } finally {
      setRunning(null);
    }
  };

  const enabled = !!settings.data?.store_auto_payouts_enabled;

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-heading font-bold">Αυτόματες πληρωμές καταστημάτων (Stripe)</p>
            <p className="text-sm text-muted-foreground">
              Κάθε Δευτέρα 11:13 μεταφέρεται το υπόλοιπο κάθε καταστήματος στον λογαριασμό του.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-heading">{enabled ? 'Ενεργές' : 'Ανενεργές'}</span>
            <Switch checked={enabled} onCheckedChange={(v) => void save({ store_auto_payouts_enabled: v })} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Ελάχιστο ποσό πληρωμής €</span>
          <Input
            type="number"
            min={1}
            step={1}
            className="h-8 w-24"
            defaultValue={settings.data?.store_payout_min ?? 10}
            key={settings.data?.store_payout_min ?? 'min'}
            onBlur={(e) => {
              const v = Math.max(1, Number(e.target.value) || 10);
              if (v !== Number(settings.data?.store_payout_min)) void save({ store_payout_min: v });
            }}
          />
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void run(true)} disabled={running !== null}>
              {running === 'dry' ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <FlaskConical className="h-4 w-4 mr-1.5" />}
              Δοκιμή (χωρίς πληρωμή)
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (window.confirm('Να σταλούν τώρα τα χρήματα σε όλα τα συνδεδεμένα καταστήματα;')) void run(false);
              }}
              disabled={running !== null}
            >
              {running === 'real' ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <PlayCircle className="h-4 w-4 mr-1.5" />}
              Πληρωμή τώρα
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-border divide-y divide-border text-sm">
          {(stores.data ?? []).map((s) => (
            <div key={s.id} className="flex items-center justify-between px-3 py-2">
              <span className="font-medium">{s.name}</span>
              {s.stripe_payouts_enabled ? (
                <Badge className="bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15">Συνδεδεμένο</Badge>
              ) : s.stripe_account_id ? (
                <Badge variant="outline" className="text-amber-700 border-amber-500/40">Ημιτελής σύνδεση</Badge>
              ) : (
                <Badge variant="outline">Χωρίς τράπεζα</Badge>
              )}
            </div>
          ))}
        </div>

        {lastRun && (
          <div className="rounded-lg bg-muted/40 p-3 text-sm space-y-1">
            <p className="font-semibold">Αποτέλεσμα</p>
            {lastRun.length === 0 && <p className="text-muted-foreground">Κανένα συνδεδεμένο κατάστημα.</p>}
            {lastRun.map((r, i) => (
              <p key={i}>
                {r.store}: {STATUS_LABEL[r.status] ?? r.status}
                {typeof r.amount === 'number' ? ` · €${r.amount.toFixed(2)}` : ''}
                {r.error ? ` · ${r.error}` : ''}
              </p>
            ))}
          </div>
        )}

        {(history.data?.length ?? 0) > 0 && (
          <div className="rounded-lg border border-border divide-y divide-border text-sm">
            {history.data!.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="text-muted-foreground w-24">{new Date(p.created_at).toLocaleDateString('el-GR')}</span>
                <span className="flex-1 truncate">{p.stores?.name ?? '—'}</span>
                <span className={p.status === 'paid' ? 'text-emerald-700' : p.status === 'failed' ? 'text-destructive' : 'text-amber-700'}>
                  {STATUS_LABEL[p.status] ?? p.status}
                </span>
                <b className="tabular-nums w-20 text-right">€{Number(p.amount).toFixed(2)}</b>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
