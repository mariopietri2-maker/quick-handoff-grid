import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { openRealtimeChannel } from '@/lib/realtime-channel';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Loader2, Phone, Store as StoreIcon, User } from 'lucide-react';
import { cn } from '@/lib/utils';

const STATUS: Record<string, string> = {
  pending: 'Αναμονή πληρωμής',
  placed: 'Νέα',
  accepted: 'Αποδεκτή',
  preparing: 'Ετοιμάζεται',
  ready: 'Έτοιμη',
  picked_up: 'Στον δρόμο',
  delivered: 'Παραδόθηκε',
  cancelled: 'Ακυρώθηκε',
};

const eur = (n: unknown) => `€${Number(n ?? 0).toFixed(2)}`;
const orderNo = (o: any) => (o?.store_order_number != null ? `#${String(o.store_order_number).padStart(4, '0')}` : `#${String(o?.id ?? '').slice(0, 6)}`);

function charged(o: any): number {
  if (o?.paid_amount_cents != null) return Number(o.paid_amount_cents) / 100;
  return Number(o?.total_amount ?? 0) + Number(o?.delivery_fee ?? 0) + Number(o?.tip_amount ?? 0);
}

/**
 * Everything support needs beside a chat: the order (items, money, status),
 * who to call, and the two actions that fix most problems — refund and cancel.
 */
export function ChatOrderPanel({ customerId, orderId, className }: { customerId: string | null; orderId: string | null; className?: string }) {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(orderId);
  const [refundOpen, setRefundOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setSelected(orderId); setRefundOpen(false); }, [orderId, customerId]);

  const recent = useQuery({
    queryKey: ['chat-panel-orders', customerId],
    enabled: !!customerId,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('orders')
        .select('id, store_order_number, status, total_amount, delivery_fee, tip_amount, created_at, stores(name)')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })
        .limit(6);
      return (data ?? []) as any[];
    },
  });

  // No order named in the chat → fall back to the customer's latest order.
  const effectiveId = selected ?? recent.data?.[0]?.id ?? null;

  const order = useQuery({
    queryKey: ['chat-panel-order', effectiveId],
    enabled: !!effectiveId,
    queryFn: async () => {
      const { data: o } = await (supabase as any).from('orders').select('*').eq('id', effectiveId).maybeSingle();
      if (!o) return null;
      const [{ data: items }, { data: store }, { data: prof }] = await Promise.all([
        (supabase as any).from('order_items').select('id, name, quantity, unit_price, price').eq('order_id', effectiveId),
        (supabase as any).from('stores').select('name, phone').eq('id', o.store_id).maybeSingle(),
        (supabase as any).from('profiles').select('full_name, phone').eq('user_id', o.customer_id).maybeSingle(),
      ]);
      return { o, items: (items ?? []) as any[], store, prof };
    },
  });

  // Live status changes (store accepts, delivers, cancels…)
  useEffect(() => {
    if (!effectiveId) return;
    const ch = openRealtimeChannel(`chat-panel-order-${effectiveId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${effectiveId}` }, () => {
        void qc.invalidateQueries({ queryKey: ['chat-panel-order', effectiveId] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [effectiveId, qc]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['chat-panel-order', effectiveId] });
    void qc.invalidateQueries({ queryKey: ['chat-panel-orders', customerId] });
  };

  const data = order.data;
  const o = data?.o;
  const paid = o ? charged(o) : 0;
  const refunded = Number(o?.refunded_amount ?? 0);
  const refundable = Math.max(0, Math.round((paid - refunded) * 100) / 100);
  const isCard = o?.payment_method === 'card';
  const canCancel = o && !['delivered', 'cancelled'].includes(o.status);

  const doRefund = async () => {
    const amt = Math.round(Number(amount.replace(',', '.')) * 100) / 100;
    if (!(amt > 0) || amt > refundable) return toast.error(`Ποσό από €0.01 έως ${eur(refundable)}`);
    if (!window.confirm(`Επιστροφή ${eur(amt)} ${isCard ? 'στην κάρτα του πελάτη' : '(μετρητά — καταγραφή)'} για ${orderNo(o)};`)) return;
    setBusy(true);
    const { error } = await (supabase as any).rpc('admin_refund_order', { p_order_id: o.id, p_amount: amt, p_reason: reason || null });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(isCard ? `Η επιστροφή ${eur(amt)} στάλθηκε στην κάρτα` : `Καταγράφηκε επιστροφή ${eur(amt)}`);
    setRefundOpen(false); setAmount(''); setReason('');
    refresh();
  };

  const doCancel = async () => {
    const r = window.prompt(`Ακύρωση ${orderNo(o)}${isCard ? ' — θα επιστραφούν αυτόματα τα χρήματα στην κάρτα' : ''}. Λόγος:`);
    if (r === null) return;
    setBusy(true);
    const { error } = await (supabase as any).rpc('support_cancel_order', { p_order_id: o.id, p_reason: r || 'Ακύρωση από υποστήριξη' });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Η παραγγελία ακυρώθηκε');
    refresh();
  };

  if (!customerId) {
    return <div className={cn('rounded-xl border bg-card/40 p-4 text-xs text-muted-foreground', className)}>Τα στοιχεία παραγγελίας εμφανίζονται για συνομιλίες πελατών.</div>;
  }

  return (
    <div className={cn('rounded-xl border bg-card flex flex-col min-h-0 overflow-hidden', className)}>
      <div className="shrink-0 px-3 py-2 border-b flex items-center gap-2">
        <p className="font-heading font-bold text-sm flex-1">Παραγγελία</p>
        {(recent.data?.length ?? 0) > 1 && (
          <select
            value={effectiveId ?? ''}
            onChange={(e) => setSelected(e.target.value || null)}
            className="h-7 rounded-md border border-border bg-background px-1.5 text-[11px] max-w-[60%]"
          >
            {recent.data!.map((r) => (
              <option key={r.id} value={r.id}>
                {orderNo(r)} · {r.stores?.name?.trim() ?? ''} · {STATUS[r.status] ?? r.status}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-sm">
        {order.isLoading || recent.isLoading ? (
          <div className="flex justify-center py-6 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>
        ) : !o ? (
          <p className="text-xs text-muted-foreground">Ο πελάτης δεν έχει παραγγελίες.</p>
        ) : (
          <>
            <div className="flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <p className="font-bold">{orderNo(o)} · {data?.store?.name?.trim() ?? 'Κατάστημα'}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(o.created_at).toLocaleString('el-GR', { dateStyle: 'short', timeStyle: 'short' })}
                  {' · '}{isCard ? 'Κάρτα' : 'Μετρητά'}
                </p>
              </div>
              <Badge variant="outline" className={cn(o.status === 'cancelled' && 'border-destructive/40 text-destructive', o.status === 'delivered' && 'border-emerald-500/40 text-emerald-700')}>
                {STATUS[o.status] ?? o.status}
              </Badge>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {data?.prof?.phone && (
                <a href={`tel:${data.prof.phone}`} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted">
                  <User className="h-3 w-3" /> <Phone className="h-3 w-3" /> {data.prof.phone}
                </a>
              )}
              {data?.store?.phone && (
                <a href={`tel:${data.store.phone}`} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted">
                  <StoreIcon className="h-3 w-3" /> <Phone className="h-3 w-3" /> {data.store.phone}
                </a>
              )}
            </div>
            {o.delivery_address && <p className="text-xs text-muted-foreground">📍 {o.delivery_address}</p>}

            <div className="rounded-lg border divide-y text-xs">
              {(data?.items ?? []).map((it) => (
                <div key={it.id} className="flex gap-2 px-2 py-1.5">
                  <span className="text-muted-foreground w-6 shrink-0">{it.quantity}×</span>
                  <span className="flex-1 min-w-0">{it.name}</span>
                  <span className="tabular-nums">{eur(it.price ?? Number(it.unit_price ?? 0) * Number(it.quantity ?? 1))}</span>
                </div>
              ))}
              {(data?.items ?? []).length === 0 && <p className="px-2 py-1.5 text-muted-foreground">Χωρίς προϊόντα</p>}
            </div>

            <div className="grid grid-cols-2 gap-y-0.5 text-xs">
              <span className="text-muted-foreground">Προϊόντα</span><span className="text-right tabular-nums">{eur(o.total_amount)}</span>
              <span className="text-muted-foreground">Παράδοση</span><span className="text-right tabular-nums">{eur(o.delivery_fee)}</span>
              {Number(o.tip_amount ?? 0) > 0 && (<><span className="text-muted-foreground">Φιλοδώρημα</span><span className="text-right tabular-nums">{eur(o.tip_amount)}</span></>)}
              <span className="font-bold">{isCard ? 'Χρεώθηκε' : 'Σύνολο'}</span><span className="text-right font-bold tabular-nums">{eur(paid)}</span>
              {refunded > 0 && (<><span className="text-emerald-700">Επιστράφηκαν</span><span className="text-right text-emerald-700 tabular-nums">−{eur(refunded)}</span></>)}
            </div>

            {isAdmin ? (
              <div className="space-y-2 pt-1">
                {refundable > 0 && !refundOpen && (
                  <Button size="sm" variant="outline" className="w-full" disabled={busy} onClick={() => { setRefundOpen(true); setAmount(refundable.toFixed(2)); }}>
                    Επιστροφή χρημάτων…
                  </Button>
                )}
                {refundOpen && (
                  <div className="rounded-lg border p-2 space-y-2 bg-muted/30">
                    <p className="text-xs font-semibold">Επιστροφή {isCard ? 'στην κάρτα' : '(μετρητά, μόνο καταγραφή)'} · έως {eur(refundable)}</p>
                    <div className="flex gap-1.5">
                      <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="h-8 w-24 text-sm" />
                      <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Λόγος (π.χ. έλειπε αναψυκτικό)" className="h-8 text-sm flex-1" />
                    </div>
                    <div className="flex gap-1.5">
                      <Button size="sm" className="flex-1" disabled={busy} onClick={() => void doRefund()}>{busy ? '…' : 'Επιστροφή'}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setRefundOpen(false)}>Άκυρο</Button>
                    </div>
                  </div>
                )}
                {canCancel && (
                  <Button size="sm" variant="outline" className="w-full text-destructive" disabled={busy} onClick={() => void doCancel()}>
                    Ακύρωση παραγγελίας
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">Για επιστροφή ή ακύρωση, ενημέρωσε τον διαχειριστή.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
