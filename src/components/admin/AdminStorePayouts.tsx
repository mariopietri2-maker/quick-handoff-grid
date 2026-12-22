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
  already_paid_this_week: 'Πληρώθηκε ήδη',
  already_paid_today: 'Πληρώθηκε ήδη σήμερα',
  not_due: 'Δεν έχουν περάσει ακόμα οι ημέρες',
  manual: 'Πληρώνεται με μεταφορά από εσένα',
  manual_due: 'Πρέπει να πληρωθεί με μεταφορά',
  account_error: 'Σφάλμα λογαριασμού Stripe',
  held_no_statement: 'Σε αναμονή — δεν εκδόθηκε παραστατικό Epsilon',
};

/** Automatic store payouts every N days (Stripe Connect): on/off, interval, minimum, status, history, run now. */
export default function AdminStorePayouts() {
  const qc = useQueryClient();
  const [running, setRunning] = useState<null | 'dry' | 'real'>(null);
  const [lastRun, setLastRun] = useState<RunResult[] | null>(null);

  const settings = useQuery({
    queryKey: ['payout-settings'],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('platform_settings')
        .select('store_auto_payouts_enabled, store_payout_min, store_payout_statement_required, store_payout_interval_days, store_payout_schedule, store_payout_day')
        .eq('id', 1)
        .maybeSingle();
      return data as { store_auto_payouts_enabled: boolean; store_payout_min: number; store_payout_statement_required: boolean; store_payout_interval_days: number; store_payout_schedule: string; store_payout_day: number } | null;
    },
  });

  const stores = useQuery({
    queryKey: ['payout-stores'],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('stores')
        .select('id, name, stripe_account_id, stripe_payouts_enabled, payout_statement_required, payout_method')
        .eq('is_active', true)
        .order('name');
      const rows = (data ?? []) as { id: string; name: string; stripe_account_id: string | null; stripe_payouts_enabled: boolean; payout_statement_required: boolean; payout_method: 'stripe' | 'manual' }[];
      const ids = rows.map((r) => r.id);
      const [w, b] = await Promise.all([
        (supabase as any).from('store_wallets').select('store_id, available_balance').in('store_id', ids),
        (supabase as any).from('store_bank_details').select('store_id, beneficiary, iban').in('store_id', ids),
      ]);
      return rows.map((r) => ({
        ...r,
        owed: Number((w.data ?? []).find((x: any) => x.store_id === r.id)?.available_balance ?? 0),
        bank: ((b.data ?? []).find((x: any) => x.store_id === r.id) ?? null) as { beneficiary: string; iban: string } | null,
      }));
    },
  });

  const history = useQuery({
    queryKey: ['payout-history'],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('store_payouts')
        .select('id, amount, status, created_at, error, method, reference, stores(name)')
        .order('created_at', { ascending: false })
        .limit(10);
      return (data ?? []) as { id: string; amount: number; status: string; created_at: string; error: string | null; stores: { name: string } | null }[];
    },
  });

  const statements = useQuery({
    queryKey: ['payout-statements'],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('store_payout_statements')
        .select('id, period_key, amount, status, number, fiscal_mark, error, payout_id, totals, created_at, stores(name)')
        .order('created_at', { ascending: false })
        .limit(10);
      return (data ?? []) as {
        id: string; period_key: string; amount: number; status: string; number: string | null; fiscal_mark: string | null;
        error: string | null; payout_id: string | null; totals: { food?: number; tips?: number; charges?: number } | null;
        created_at: string; stores: { name: string } | null;
      }[];
    },
  });

  const save = async (patch: Partial<{ store_auto_payouts_enabled: boolean; store_payout_min: number; store_payout_statement_required: boolean; store_payout_interval_days: number; store_payout_schedule: string; store_payout_day: number }>) => {
    const { error } = await (supabase as any).from('platform_settings').update(patch).eq('id', 1);
    if (error) toast.error(error.message);
    else void qc.invalidateQueries({ queryKey: ['payout-settings'] });
  };

  const run = async (dry: boolean) => {
    setRunning(dry ? 'dry' : 'real');
    try {
      const { data, error } = await supabase.functions.invoke('store-payouts', { body: { dry_run: dry, force: true } });
      if (error) throw error;
      setLastRun((data?.results ?? []) as RunResult[]);
      void qc.invalidateQueries({ queryKey: ['payout-statements'] });
      if (!dry) {
        void qc.invalidateQueries({ queryKey: ['payout-history'] });
        void qc.invalidateQueries({ queryKey: ['payout-statements'] });
        toast.success('Η πληρωμή ολοκληρώθηκε — δες τα αποτελέσματα');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Αποτυχία');
    } finally {
      setRunning(null);
    }
  };

  const recordManual = async (storeId: string, name: string, owed: number) => {
    const raw = window.prompt(`Πόσα έστειλες στο ${name.trim()}; (οφείλονται €${owed.toFixed(2)})`, owed.toFixed(2));
    if (raw == null) return;
    const amount = Math.round(Number(raw.replace(',', '.')) * 100) / 100;
    if (!(amount > 0)) return toast.error('Λάθος ποσό');
    const reference = window.prompt('Αριθμός συναλλαγής / σημείωση (προαιρετικό)', '') ?? '';
    if (!window.confirm(`Να καταχωριστεί πληρωμή €${amount.toFixed(2)} στο ${name.trim()}; Το υπόλοιπο που οφείλεται θα μειωθεί.`)) return;
    const { error } = await (supabase as any).rpc('admin_record_manual_payout', { p_store_id: storeId, p_amount: amount, p_reference: reference });
    if (error) return toast.error(error.message);
    toast.success('Η πληρωμή καταχωρίστηκε');
    void stores.refetch();
    void history.refetch();
  };

  const enabled = !!settings.data?.store_auto_payouts_enabled;
  const schedule = settings.data?.store_payout_schedule ?? 'semimonthly';
  const monthly = schedule === 'monthly';

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-heading font-bold">Αυτόματες πληρωμές καταστημάτων (Stripe)</p>
            <p className="text-sm text-muted-foreground">
              {schedule === 'semimonthly'
                ? 'Δύο φορές τον μήνα (1η και 16η) μεταφέρεται αυτόματα το υπόλοιπο κάθε'
                : monthly
                ? `Μία φορά τον μήνα (από την ${settings.data?.store_payout_day ?? 1}η) μεταφέρεται αυτόματα το υπόλοιπο κάθε`
                : `Κάθε ${settings.data?.store_payout_interval_days ?? 10} ημέρες μεταφέρεται αυτόματα το υπόλοιπο κάθε`}
              καταστήματος στον τραπεζικό του λογαριασμό (ελέγχεται κάθε πρωί στις 11:13). Το κατάστημα συνδέει
              μόνο του την τράπεζά του από την εφαρμογή καταστήματος → Ρυθμίσεις.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-heading">{enabled ? 'Ενεργές' : 'Ανενεργές'}</span>
            <Switch checked={enabled} onCheckedChange={(v) => void save({ store_auto_payouts_enabled: v })} />
          </div>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border p-3">
          <div className="min-w-0">
            <p className="font-heading font-semibold text-sm">Παραστατικό Epsilon πριν την πληρωμή</p>
            <p className="text-xs text-muted-foreground">
              Πριν σταλούν χρήματα, εκδίδεται μέσω Epsilon Digital η εκκαθάριση της περιόδου (πωλήσεις, φιλοδωρήματα,
              χρεώσεις). Αν δεν εκδοθεί, η πληρωμή του καταστήματος μένει σε αναμονή και έρχεται ειδοποίηση.
            </p>
          </div>
          <Switch
            checked={settings.data?.store_payout_statement_required !== false}
            onCheckedChange={(v) => void save({ store_payout_statement_required: v })}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            className="h-8 rounded-md border border-input bg-background px-2 text-sm"
            value={schedule}
            onChange={(e) => void save({ store_payout_schedule: e.target.value })}
          >
            <option value="semimonthly">Δύο φορές τον μήνα (1η και 16η)</option>
            <option value="monthly">Μηνιαία πληρωμή</option>
            <option value="interval">Πληρωμή κάθε N ημέρες</option>
          </select>
          {monthly ? (<>
          <span className="text-sm text-muted-foreground">την</span>
          <Input
            type="number"
            min={1}
            max={28}
            step={1}
            className="h-8 w-16"
            defaultValue={settings.data?.store_payout_day ?? 1}
            key={`day-${settings.data?.store_payout_day ?? 1}`}
            onBlur={(e) => {
              const v = Math.min(28, Math.max(1, Math.round(Number(e.target.value) || 1)));
              if (v !== Number(settings.data?.store_payout_day)) void save({ store_payout_day: v });
            }}
          />
          <span className="text-sm text-muted-foreground mr-3">του μήνα</span>
          </>) : schedule === 'semimonthly' ? null : (<>
          <Input
            type="number"
            min={1}
            max={60}
            step={1}
            className="h-8 w-20"
            defaultValue={settings.data?.store_payout_interval_days ?? 10}
            key={`days-${settings.data?.store_payout_interval_days ?? 10}`}
            onBlur={(e) => {
              const v = Math.min(60, Math.max(1, Math.round(Number(e.target.value) || 10)));
              if (v !== Number(settings.data?.store_payout_interval_days)) void save({ store_payout_interval_days: v });
            }}
          />
          <span className="text-sm text-muted-foreground mr-3">ημέρες</span>
          </>)}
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
            <div key={s.id} className="px-3 py-2 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium flex-1">{s.name}</span>
              <label className="mr-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                Epsilon πρώτα
                <Switch
                  checked={s.payout_statement_required !== false}
                  onCheckedChange={async (v) => {
                    const { error } = await (supabase as any).from('stores').update({ payout_statement_required: v }).eq('id', s.id);
                    if (error) toast.error(error.message); else void stores.refetch();
                  }}
                />
              </label>
              {s.stripe_payouts_enabled ? (
                <Badge className="bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15">Συνδεδεμένο</Badge>
              ) : s.stripe_account_id ? (
                <Badge variant="outline" className="text-amber-700 border-amber-500/40">Ημιτελής σύνδεση</Badge>
              ) : (
                <Badge variant="outline">Χωρίς τράπεζα</Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                className="h-7 rounded-md border border-input bg-background px-2 text-xs"
                value={s.payout_method}
                onChange={async (e) => {
                  const { error } = await (supabase as any).from('stores').update({ payout_method: e.target.value }).eq('id', s.id);
                  if (error) toast.error(error.message); else void stores.refetch();
                }}
              >
                <option value="stripe">Αυτόματα μέσω Stripe</option>
                <option value="manual">Τραπεζική μεταφορά από εμένα</option>
              </select>
              {s.owed < 0 ? (
                <span className="text-amber-700">Οφείλει στη Fresh2GO <b className="tabular-nums">€{Math.abs(s.owed).toFixed(2)}</b> (μετρητά) · αφαιρείται από τις επόμενες πληρωμές με κάρτα</span>
              ) : (
                <span className="text-muted-foreground">Οφείλονται <b className="text-foreground tabular-nums">€{s.owed.toFixed(2)}</b></span>
              )}
              {s.payout_method === 'manual' && (
                s.bank ? (
                  <button
                    type="button"
                    className="rounded-md border border-border px-2 py-1 font-mono hover:bg-muted"
                    title="Αντιγραφή IBAN"
                    onClick={() => { void navigator.clipboard?.writeText(s.bank!.iban); toast.success('Το IBAN αντιγράφηκε'); }}
                  >
                    {s.bank.beneficiary} · {s.bank.iban.replace(/(.{4})/g, '$1 ').trim()}
                  </button>
                ) : (
                  <span className="text-amber-700">Δεν έχει δώσει IBAN ακόμα (εφαρμογή καταστήματος → Ρυθμίσεις)</span>
                )
              )}
              <Button
                size="sm"
                variant="outline"
                className="ml-auto h-7 text-xs"
                disabled={s.owed <= 0}
                onClick={() => void recordManual(s.id, s.name, s.owed)}
              >
                Καταχώριση πληρωμής που έκανα
              </Button>
            </div>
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

        {(statements.data?.length ?? 0) > 0 && (
          <div className="rounded-lg border border-border divide-y divide-border text-sm">
            <p className="px-3 py-2 font-semibold">Παραστατικά πληρωμών (Epsilon)</p>
            {statements.data!.map((st) => (
              <div key={st.id} className="px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground w-24">{st.period_key}</span>
                  <span className="flex-1 truncate">{st.stores?.name ?? '—'}</span>
                  <span className={st.status === 'issued' ? 'text-emerald-700' : st.status === 'failed' ? 'text-destructive' : 'text-amber-700'}>
                    {st.status === 'issued' ? `Εκδόθηκε${st.number ? ` · ${st.number}` : ''}` : st.status === 'failed' ? 'Απέτυχε' : 'Σε αναμονή'}
                  </span>
                  <b className="tabular-nums w-20 text-right">€{Number(st.amount).toFixed(2)}</b>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Πωλήσεις €{Number(st.totals?.food ?? 0).toFixed(2)} · Φιλοδωρήματα €{Number(st.totals?.tips ?? 0).toFixed(2)}
                  {Number(st.totals?.charges ?? 0) !== 0 ? ` · Χρεώσεις €${Number(st.totals?.charges).toFixed(2)}` : ''}
                  {st.fiscal_mark ? ` · ΜΑΡΚ ${st.fiscal_mark}` : ''}
                  {st.payout_id ? ' · πληρώθηκε' : ''}
                  {st.error ? ` · ${st.error}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}

        {(history.data?.length ?? 0) > 0 && (
          <div className="rounded-lg border border-border divide-y divide-border text-sm">
            {history.data!.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="text-muted-foreground w-24">{new Date(p.created_at).toLocaleDateString('el-GR')}</span>
                <span className="flex-1 truncate">{p.stores?.name ?? '—'}{(p as any).method === 'manual' ? ' · τράπεζα' : ''}{(p as any).reference ? ` · ${(p as any).reference}` : ''}</span>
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
