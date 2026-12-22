import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { paidTotal } from '@/lib/money';
import { cn } from '@/lib/utils';

type Span = 'month' | '30d' | 'all';

/** Money overview for what Fresh2GO actually runs: card + cash, Stripe fees, stores, Fresh2GO's result. */
export default function AdminFinanceOverview({ onNavigate }: { onNavigate?: (id: string) => void }) {
  const [span, setSpan] = useState<Span>('month');

  const since = useMemo(() => {
    const now = new Date();
    if (span === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    if (span === '30d') return new Date(now.getTime() - 30 * 86400000).toISOString();
    return '2000-01-01T00:00:00Z';
  }, [span]);

  const data = useQuery({
    queryKey: ['admin-finance-overview', since],
    queryFn: async () => {
      const sb = supabase as any;
      const [orders, ledger, wallets, stores, settings, payouts] = await Promise.all([
        sb.from('orders')
          .select('id, store_id, status, payment_method, payment_status, total_amount, delivery_fee, tip_amount, discount_amount, platform_profit, stripe_fee, refunded_amount, created_at')
          .gte('created_at', since),
        sb.from('store_wallet_ledger').select('store_id, type, amount, created_at').gte('created_at', since),
        sb.from('store_wallets').select('store_id, available_balance'),
        sb.from('stores').select('id, name, stripe_account_id, stripe_payouts_enabled, is_active'),
        sb.from('platform_settings').select('store_auto_payouts_enabled, store_payout_interval_days, store_payout_statement_required, store_payout_schedule, store_payout_day').eq('id', 1).maybeSingle(),
        sb.from('store_payouts').select('store_id, amount, status, created_at').order('created_at', { ascending: false }).limit(50),
      ]);
      return {
        orders: (orders.data ?? []) as any[],
        ledger: (ledger.data ?? []) as any[],
        wallets: (wallets.data ?? []) as any[],
        stores: (stores.data ?? []) as any[],
        settings: settings.data as any,
        payouts: (payouts.data ?? []) as any[],
      };
    },
    refetchInterval: 60_000,
  });

  const m = useMemo(() => {
    const d = data.data;
    if (!d) return null;
    const delivered = d.orders.filter((o) => o.status === 'delivered');
    const card = delivered.filter((o) => o.payment_method !== 'cash');
    const cash = delivered.filter((o) => o.payment_method === 'cash');
    const sum = (xs: any[], f: (o: any) => number) => xs.reduce((s, o) => s + (Number(f(o)) || 0), 0);
    const cardSales = sum(card, paidTotal);
    const cashSales = sum(cash, paidTotal);
    // Stripe keeps its fee on every paid card order, also cancelled + refunded ones.
    const stripeFees = sum(d.orders.filter((o) => o.payment_method !== 'cash'), (o) => o.stripe_fee ?? 0);
    const refunds = sum(d.orders, (o) => o.refunded_amount ?? 0);
    const discounts = sum(delivered, (o) => o.discount_amount ?? 0);
    const commissions = sum(delivered, (o) => o.platform_profit ?? 0);
    const cardFeesFromStores = -sum(d.ledger.filter((l) => l.type === 'card_fee'), (l) => l.amount);
    const adRevenue = -sum(d.ledger.filter((l) => l.type === 'ad_charge' || l.type === 'ad_refund'), (l) => l.amount);
    const owed = sum(d.wallets, (w) => Math.max(0, Number(w.available_balance) || 0));
    const result = commissions + cardFeesFromStores + adRevenue - stripeFees - discounts;
    const storeName = new Map(d.stores.map((s) => [s.id, String(s.name ?? '').trim()]));
    const perStore = d.wallets
      .map((w) => ({ id: w.store_id, name: storeName.get(w.store_id) ?? '—', owed: Number(w.available_balance) || 0,
        connected: !!d.stores.find((s) => s.id === w.store_id)?.stripe_payouts_enabled }))
      .sort((a, b) => b.owed - a.owed);
    return { cardSales, cashSales, stripeFees, refunds, discounts, commissions, cardFeesFromStores, adRevenue, owed, result,
      cardCount: card.length, cashCount: cash.length, perStore, settings: d.settings, payouts: d.payouts, storeName };
  }, [data.data]);

  const eur = (n: number) => `€${n.toFixed(2)}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">Οικονομικά · σύνοψη</h2>
        <div className="flex gap-1 rounded-xl border border-border/60 bg-muted p-0.5">
          {([['month', 'Αυτός ο μήνας'], ['30d', '30 ημέρες'], ['all', 'Από την αρχή']] as const).map(([id, lbl]) => (
            <button key={id} onClick={() => setSpan(id)}
              className={cn('h-7 rounded-lg px-3 text-xs font-semibold', span === id ? 'bg-background shadow-sm' : 'text-muted-foreground')}>
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {!m ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Φόρτωση…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Πωλήσεις με κάρτα" value={eur(m.cardSales)} sub={`${m.cardCount} παραγγελίες`} />
            <Tile label="Πωλήσεις με μετρητά" value={eur(m.cashSales)} sub={`${m.cashCount} παραγγελίες · τα παίρνει το κατάστημα`} />
            <Tile label="Χρεώσεις Stripe" value={`−${eur(m.stripeFees)}`} sub="μαζί με όσες ακυρώθηκαν" tone="neg" />
            <Tile label="Οφείλονται σε καταστήματα" value={eur(m.owed)} sub="από πληρωμές με κάρτα" tone="warn" />
          </div>

          <div className="rounded-2xl border bg-card p-4">
            <p className="mb-2 text-sm font-bold">Αποτέλεσμα Fresh2GO</p>
            <Row label="Προμήθειες από καταστήματα" value={eur(m.commissions)} />
            <Row label="Χρεώσεις κάρτας που πλήρωσαν τα καταστήματα" value={eur(m.cardFeesFromStores)} />
            <Row label="Διαφημίσεις καταστημάτων" value={eur(m.adRevenue)} />
            <Row label="Χρεώσεις Stripe" value={`−${eur(m.stripeFees)}`} />
            <Row label="Εκπτώσεις που πλήρωσε η Fresh2GO (κωδικοί)" value={`−${eur(m.discounts)}`} />
            <div className="mt-2 flex items-center justify-between border-t pt-2">
              <span className="text-sm font-bold">Σύνολο</span>
              <span className={cn('text-base font-extrabold tabular-nums', m.result < 0 ? 'text-red-600' : 'text-emerald-600')}>
                {m.result < 0 ? '−' : ''}{eur(Math.abs(m.result))}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Επιστροφές χρημάτων στην περίοδο: {eur(m.refunds)} (επιστρέφονται από το κατάστημα ή τη Fresh2GO ανάλογα με την περίπτωση).
            </p>
          </div>

          <div className="rounded-2xl border bg-card p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-bold">Πληρωμές καταστημάτων</p>
              <button type="button" className="text-xs font-semibold text-primary" onClick={() => onNavigate?.('store_payables')}>Ρυθμίσεις →</button>
            </div>
            <p className="mb-2 text-xs text-muted-foreground">
              {m.settings?.store_auto_payouts_enabled
                ? (m.settings?.store_payout_schedule ?? 'semimonthly') === 'semimonthly'
                  ? 'Δύο φορές τον μήνα (1η και 16η).'
                  : m.settings?.store_payout_schedule === 'monthly'
                  ? `Αυτόματα μία φορά τον μήνα (από την ${m.settings?.store_payout_day ?? 1}η).`
                  : `Αυτόματα κάθε ${m.settings?.store_payout_interval_days ?? 10} ημέρες.`
                : 'Οι αυτόματες πληρωμές είναι απενεργοποιημένες.'}
            </p>
            {m.perStore.map((s) => (
              <div key={s.id} className="flex items-center justify-between border-t py-2 text-sm">
                <span className="font-medium">{s.name}</span>
                <span className="flex items-center gap-3">
                  <span className={cn('text-[11px]', s.connected ? 'text-emerald-600' : 'text-amber-600')}>
                    {s.connected ? 'τράπεζα συνδεδεμένη' : 'δεν έχει συνδέσει τράπεζα'}
                  </span>
                  <span className={cn('font-semibold tabular-nums', s.owed < 0 && 'text-amber-600')}>
                    {s.owed < 0 ? `οφείλει ${eur(Math.abs(s.owed))}` : eur(s.owed)}
                  </span>
                </span>
              </div>
            ))}
            {m.payouts.length > 0 && (
              <div className="mt-3">
                <p className="mb-1 text-xs font-semibold text-muted-foreground">Τελευταίες πληρωμές</p>
                {m.payouts.slice(0, 5).map((p, i) => (
                  <div key={i} className="flex justify-between text-xs py-1">
                    <span>{m.storeName.get(p.store_id) ?? '—'} · {new Date(p.created_at).toLocaleDateString('el-GR')}</span>
                    <span className="tabular-nums">{eur(Number(p.amount))} · {p.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'neg' | 'warn' }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-xl font-extrabold tabular-nums', tone === 'neg' && 'text-red-600', tone === 'warn' && 'text-amber-600')}>{value}</p>
      {sub && <p className="mt-1 text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}
