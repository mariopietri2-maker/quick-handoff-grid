import { rememberStoreLogo } from './PrintOrderTicket';
import { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp, Eye, EyeOff, Ban, Clock, Volume2,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { fetchCommission } from '@/lib/store-terms';
import { useStoreAnalytics } from '@/hooks/useStoreAnalytics';
import { OrderQueue } from './OrderQueue';
import type { OrderWithItems } from '@/hooks/useOrders';

interface Props {
  storeId: string;
  storeName: string;
  orders: OrderWithItems[];
  onStatusUpdate: (orderId: string, newStatus: string, options?: { estimatedPrepTime?: number }) => Promise<boolean> | void;
  pendingIds?: string[] | Set<string>;
  /** Jump to another store tab (quick actions). */
  onNavigate?: (tab: string) => void;
}

const CARD = 'rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,.05),0_8px_24px_-12px_rgba(15,23,42,.12)]';


export default function StoreDashboard({
  storeId, storeName, orders, onStatusUpdate, pendingIds, onNavigate,
}: Props) {
  const analytics = useStoreAnalytics(storeId);
  const [revealMoney, setRevealMoney] = useState(false);
  const [busyModeLocal, setBusyModeLocal] = useState(false);
  const [fulfilmentMode, setFulfilmentMode] = useState<'platform' | 'store'>('platform');
  const [commissionPct, setCommissionPct] = useState(7);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [{ data }, pct] = await Promise.all([
        supabase.from('stores').select('busy_mode, fulfilment_mode, image_url').eq('id', storeId).maybeSingle(),
        fetchCommission(storeId),
      ]);
      if (cancelled || !data) return;
      setBusyModeLocal(!!(data as { busy_mode?: boolean }).busy_mode);
      setFulfilmentMode((data as { fulfilment_mode?: string }).fulfilment_mode === 'store' ? 'store' : 'platform');
      rememberStoreLogo(storeId, (data as { image_url?: string | null }).image_url);
      setCommissionPct(pct == null ? 7 : Number(pct));
    })();
    return () => { cancelled = true; };
  }, [storeId]);

  const { data: walletBal } = useQuery({
    queryKey: ['store-wallet-balance', storeId],
    queryFn: async () => {
      if (!storeId) return null;
      const { data } = await (supabase as any)
        .from('store_wallets')
        .select('available_balance')
        .eq('store_id', storeId)
        .maybeSingle();
      return data?.available_balance ?? null;
    },
    enabled: !!storeId,
  });

  const extCount = useMemo(
    () => orders.filter((o) => o.source && o.source !== 'in_app').length,
    [orders],
  );

  const onTime = useMemo(() => {
    const s = analytics.statusBreakdown ?? {};
    const delivered = s.delivered ?? 0;
    const cancelled = s.cancelled ?? 0;
    const resolved = delivered + cancelled;
    return { delivered, cancelled };
  }, [analytics.statusBreakdown]);

  const counts = useMemo(() => ({
    pending: orders.filter((o) => o.status === 'placed').length,
    active: orders.filter((o) => o.status === 'accepted' || o.status === 'preparing').length,
    ready: orders.filter((o) => o.status === 'ready').length,
  }), [orders]);

  const revenue = analytics.loading ? null : analytics.todayRevenue;
  const orderCount = analytics.loading ? null : analytics.todayOrders;

  const money = (n: number | null | undefined) => {
    if (typeof n !== 'number') return '—';
    if (!revealMoney) return '€ •••••';
    return `€${n.toFixed(0)}`;
  };
  const moneyFull = (n: number | null | undefined) => {
    if (typeof n !== 'number') return '—';
    if (!revealMoney) return '€ •••••';
    return `€${n.toFixed(2)}`;
  };

  return (
    <div className="space-y-3">
      {/* One counter row */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: 'Νέες', value: String(counts.pending), hot: counts.pending > 0 },
          { label: 'Σε εξέλιξη', value: String(counts.active) },
          { label: 'Έτοιμες', value: String(counts.ready) },
          { label: 'Σήμερα', value: revenue === null ? '—' : `€${revenue.toFixed(0)}` },
        ].map((t) => (
          <div
            key={t.label}
            className={cn(
              'rounded-xl border px-2 py-2 text-center',
              t.hot ? 'border-primary bg-primary/10 animate-pulse' : 'border-border bg-card',
            )}
          >
            <p className="text-[11px] font-semibold text-muted-foreground">{t.label}</p>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-foreground">{t.value}</p>
          </div>
        ))}
      </div>

      {/* Quick actions: the everyday jobs, one tap away */}
      {onNavigate && (
        <div className="grid grid-cols-3 gap-2">
          {[
            { tab: 'menu', label: 'Εξαντλήθηκε προϊόν', icon: Ban },
            { tab: 'hours', label: 'Ωράριο', icon: Clock },
            { tab: 'settings', label: 'Ήχος & ρυθμίσεις', icon: Volume2 },
          ].map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.tab}
                type="button"
                onClick={() => onNavigate(a.tab)}
                className={cn(CARD, 'flex items-center gap-2 px-3 py-3 text-left text-sm font-heading font-semibold hover:border-primary/50 active:scale-[0.99] transition')}
              >
                <Icon className="h-5 w-5 text-primary shrink-0" />
                <span className="leading-tight">{a.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Kitchen board */}
      <OrderQueue
        busyMode={busyModeLocal}
        onBusyModeChange={(b) => {
          setBusyModeLocal(b);
          void supabase.from('stores').update({ busy_mode: b }).eq('id', storeId);
        }}
        fulfilmentMode={fulfilmentMode}
        commissionPct={commissionPct}
        orders={orders}
        onStatusUpdate={onStatusUpdate}
        storeName={storeName}
        storeId={storeId}
        pendingIds={pendingIds}
      />

      {/* Today */}
      <div className="grid grid-cols-1 gap-3">
        <div className={cn(CARD, 'overflow-hidden')}>
          <div className="flex items-center gap-2 border-b border-border p-3">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-bold">Σήμερα</h3>
            <button
              type="button"
              onClick={() => setRevealMoney((r) => !r)}
              className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              title={revealMoney ? 'Απόκρυψη ποσών' : 'Εμφάνιση ποσών'}
            >
              {revealMoney ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
              {orderCount} παραγγελίες
            </span>
          </div>
          <div className="divide-y divide-border/70 text-[12.5px]">
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-muted-foreground">Έσοδα</span>
              <b className="tabular-nums">{moneyFull(revenue)}</b>
            </div>
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-muted-foreground">Μέσος χρόνος ετοιμασίας</span>
              <b className="tabular-nums">{analytics.avgPrepTime > 0 ? `${analytics.avgPrepTime}λ` : '—'}</b>
            </div>
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-muted-foreground">Ενεργές τώρα</span>
              <b className="tabular-nums">{orders.length}</b>
            </div>
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-muted-foreground">Εκτός πλατφόρμας (eFood/Wolt/Box)</span>
              <b className="tabular-nums">{extCount}</b>
            </div>
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-muted-foreground">Σε Πορτοφόλι</span>
              <b className="tabular-nums">{money(walletBal)}</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}