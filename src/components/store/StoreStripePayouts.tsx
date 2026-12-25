import { reportError } from '@/lib/report-error';

const IBAN_ONLY = true;
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, CheckCircle2, ExternalLink, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

type Status = { connected: boolean; payouts_enabled: boolean; details_submitted: boolean; requirements_due?: number };

/** Store connects its bank account once (Stripe-hosted form); Fresh2GO then pays it every 10 days. */
export default function StoreStripePayouts({ storeId }: { storeId: string }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<null | 'onboard' | 'dashboard'>(null);

  const method = useQuery({
    queryKey: ['store-payout-method', storeId],
    queryFn: async () => {
      const { data } = await (supabase as any).from('stores').select('payout_method').eq('id', storeId).maybeSingle();
      return (data?.payout_method ?? 'stripe') as 'stripe' | 'manual';
    },
  });
  const manual = method.data === 'manual';

  const status = useQuery({
    enabled: method.isSuccess && !manual,
    queryKey: ['store-stripe-status', storeId],
    queryFn: async (): Promise<Status> => {
      const { data, error } = await supabase.functions.invoke('store-connect', { body: { store_id: storeId, action: 'status' } });
      if (error) throw error;
      return data as Status;
    },
  });

  const payouts = useQuery({
    queryKey: ['store-payouts', storeId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('store_payouts')
        .select('id, amount, status, created_at, error')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false })
        .limit(5);
      return (data ?? []) as { id: string; amount: number; status: string; created_at: string; error: string | null }[];
    },
  });

  // Back from Stripe's form → refresh status.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('stripe');
    if (p) void qc.invalidateQueries({ queryKey: ['store-stripe-status', storeId] });
  }, [qc, storeId]);

  const open = async (action: 'onboard' | 'dashboard') => {
    setBusy(action);
    try {
      const { data, error } = await supabase.functions.invoke('store-connect', { body: { store_id: storeId, action } });
      if (error) {
        // Show Stripe's real reason instead of "non-2xx status code", and keep it for support.
        let body: { error?: string; hint?: string } | null = null;
        try { body = await (error as { context?: Response }).context?.json(); } catch { /* no body */ }
        const reason = body?.hint || body?.error || error.message;
        void reportError('store_connect_failed', `${action}: ${body?.error ?? error.message}`);
        throw new Error(reason);
      }
      if (data?.url) window.location.href = data.url;
      else throw new Error(data?.hint || data?.error || 'Αποτυχία');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Αποτυχία');
      setBusy(null);
    }
  };

  const s = status.data;
  const ready = !!s?.payouts_enabled;

  if (method.isLoading) return null;
  // For now every store is paid by bank transfer: the store only writes its IBAN.
  // (Stripe Connect onboarding below stays in the code for later.)
  if (manual || IBAN_ONLY) return <ManualPayoutCard storeId={storeId} payouts={payouts.data ?? []} />;

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start gap-3">
          <span className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${ready ? 'bg-emerald-500/15 text-emerald-700' : 'bg-primary/10 text-primary'}`}>
            {ready ? <CheckCircle2 className="h-5 w-5" /> : <Banknote className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-heading font-bold">Πληρωμές στον λογαριασμό σου</p>
            <p className="text-sm text-muted-foreground">
              {status.isLoading
                ? 'Έλεγχος…'
                : ready
                  ? 'Συνδεδεμένο. Τα χρήματα από παραγγελίες με κάρτα μεταφέρονται αυτόματα δύο φορές τον μήνα (1η και 16η).'
                  : s?.connected
                    ? 'Η σύνδεση δεν ολοκληρώθηκε. Συνέχισε τη φόρμα της Stripe για να ενεργοποιηθούν οι πληρωμές.'
                    : 'Σύνδεσε τον τραπεζικό σου λογαριασμό μέσω Stripe για να πληρώνεσαι αυτόματα δύο φορές τον μήνα (1η και 16η).'}
            </p>
          </div>
        </div>

        {status.isError && (
          <p className="text-xs text-destructive flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5" /> Δεν ήταν δυνατός ο έλεγχος της Stripe. Δοκίμασε ξανά αργότερα.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {!ready && (
            <Button onClick={() => void open('onboard')} disabled={busy !== null} className="font-heading">
              {busy === 'onboard' ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Banknote className="h-4 w-4 mr-2" />}
              {s?.connected ? 'Συνέχεια σύνδεσης' : 'Σύνδεση τραπεζικού λογαριασμού'}
            </Button>
          )}
          {s?.connected && (
            <Button variant="outline" onClick={() => void open('dashboard')} disabled={busy !== null} className="font-heading">
              {busy === 'dashboard' ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ExternalLink className="h-4 w-4 mr-2" />}
              Οι πληρωμές μου στη Stripe
            </Button>
          )}
        </div>

          {(payouts.data?.length ?? 0) > 0 && <PayoutList payouts={payouts.data!} />}
      </CardContent>
    </Card>
  );
}

type PayoutRow = { id: string; amount: number; status: string; created_at: string; error: string | null };

function PayoutList({ payouts }: { payouts: PayoutRow[] }) {
  return (
          <div className="rounded-lg border border-border divide-y divide-border text-sm">
            {payouts.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-3 py-2">
                <span className="text-muted-foreground">{new Date(p.created_at).toLocaleDateString('el-GR')}</span>
                <span className={p.status === 'paid' ? 'text-emerald-700' : p.status === 'failed' ? 'text-destructive' : 'text-amber-700'}>
                  {p.status === 'paid' ? 'Πληρώθηκε' : p.status === 'failed' ? 'Απέτυχε (επιστράφηκε στο υπόλοιπο)' : 'Σε εξέλιξη'}
                </span>
                <b className="tabular-nums">€{Number(p.amount).toFixed(2)}</b>
              </div>
            ))}
          </div>
  );
}

/** Store paid by bank transfer: it saves the IBAN once; Fresh2GO sends the money monthly. */
function ManualPayoutCard({ storeId, payouts }: { storeId: string; payouts: PayoutRow[] }) {
  const qc = useQueryClient();
  const bank = useQuery({
    queryKey: ['store-bank-details', storeId],
    queryFn: async () => {
      // The full IBAN never comes back to the store's device — only the masked form.
      const { data } = await (supabase as any).rpc('store_bank_masked', { p_store_id: storeId });
      const row = Array.isArray(data) ? data[0] : data;
      return (row ?? null) as { beneficiary: string; iban_masked: string } | null;
    },
  });
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [iban, setIban] = useState('');
  const [saving, setSaving] = useState(false);
  const showForm = editing || (bank.isSuccess && !bank.data);

  const save = async () => {
    const clean = iban.replace(/\s+/g, '').toUpperCase();
    if (name.trim().length < 2) return toast.error('Γράψε το όνομα του δικαιούχου');
    if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(clean)) return toast.error('Το IBAN δεν είναι σωστό');
    setSaving(true);
    const { error } = await (supabase as any).rpc('store_save_bank_details', { p_store_id: storeId, p_beneficiary: name.trim(), p_iban: clean });
    setSaving(false);
    if (error) return toast.error(error.message);
    setIban('');
    toast.success('Αποθηκεύτηκε');
    setEditing(false);
    void qc.invalidateQueries({ queryKey: ['store-bank-details', storeId] });
  };

  const masked = bank.data?.iban_masked ?? '';

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start gap-3">
          <span className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${bank.data ? 'bg-emerald-500/15 text-emerald-700' : 'bg-primary/10 text-primary'}`}>
            {bank.data ? <CheckCircle2 className="h-5 w-5" /> : <Banknote className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-heading font-bold">Πληρωμές στον λογαριασμό σου</p>
            <p className="text-sm text-muted-foreground">
              Η Fresh2GO σού στέλνει τα χρήματα από παραγγελίες με κάρτα με τραπεζική μεταφορά, δύο φορές τον μήνα (1η και 16η).
            </p>
          </div>
        </div>

        {showForm ? (
          <div className="space-y-2">
            <Input placeholder="Δικαιούχος (όπως στην τράπεζα)" value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder={bank.data ? 'Νέο IBAN (γράψ’ το ολόκληρο)' : 'IBAN (GR…)'} value={iban} onChange={(e) => setIban(e.target.value)} autoCapitalize="characters" />
            <div className="flex gap-2">
              <Button onClick={() => void save()} disabled={saving} className="font-heading">
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Αποθήκευση
              </Button>
              {bank.data && <Button variant="outline" onClick={() => setEditing(false)}>Άκυρο</Button>}
            </div>
          </div>
        ) : bank.data ? (
          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
            <span>{bank.data.beneficiary} · <span className="tabular-nums">{masked}</span></span>
            <Button size="sm" variant="ghost" onClick={() => { setName(bank.data!.beneficiary); setIban(''); setEditing(true); }}>Αλλαγή</Button>
          </div>
        ) : null}

        {payouts.length > 0 && <PayoutList payouts={payouts} />}
      </CardContent>
    </Card>
  );
}
