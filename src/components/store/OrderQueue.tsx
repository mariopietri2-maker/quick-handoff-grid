import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock, Car, ChevronDown, ChevronRight, Timer, Plus, Minus, Trash2, Package, Ban,
  User, ShoppingBag, Search, Printer, Volume2, VolumeX, ArrowUpDown, StickyNote, Rows3,
  CheckCheck,
  Phone, MapPin,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { PrintTicketButton, printOrderSafe } from './PrintOrderTicket';
import { formatEuro, lineTotal, orderMoney, paidTotal } from '@/lib/money';
import { getPrinterPrefs } from '@/lib/printer-prefs';
import { tryRestorePrinter } from '@/lib/printer-devices';
import { loadPrinted, savePrinted } from '@/lib/printed-orders';
import type { OrderWithItems } from '@/hooks/useOrders';
import { formatOrderNumber } from '@/lib/order-number';
import { formatDriverCode } from '@/lib/driver-code';
import { cn } from '@/lib/utils';
import { stopOrderAlertLoop } from '@/lib/notifications';
import StoreEditOrderDialog from './StoreEditOrderDialog';

interface OrderQueueProps {
  storeId?: string | null;
  orders: OrderWithItems[];
  onStatusUpdate: (
    orderId: string,
    newStatus: string,
    options?: { estimatedPrepTime?: number },
  ) => Promise<boolean> | void;
  storeName?: string;
  pendingIds?: Set<string> | string[];
  busyMode?: boolean;
  onBusyModeChange?: (busy: boolean) => void;
}

const statusConfig: Record<string, { label: string; short: string; bg: string; chip: string; accent: string }> = {
  pending: { label: 'Πληρωμή κάρτας', short: 'Κάρτα', bg: 'bg-amber-500/10', chip: 'text-amber-700', accent: 'border-amber-500' },
  placed: {
    label: 'Νέα',
    short: 'Νέα',
    bg: 'bg-primary/8 border-primary/35',
    chip: 'bg-primary text-primary-foreground',
    accent: 'border-primary/35 bg-primary/[0.04]',
  },
  accepted: {
    label: 'Αποδεκτή',
    short: 'OK',
    bg: 'bg-info/8 border-info/35',
    chip: 'bg-info/15 text-info border border-info/30',
    accent: 'border-warning/35 bg-warning/[0.04]',
  },
  preparing: {
    label: 'Κουζίνα',
    short: 'Κουζ.',
    bg: 'bg-warning/10 border-warning/40',
    chip: 'bg-warning/15 text-warning border border-warning/30',
    accent: 'border-warning/35 bg-warning/[0.04]',
  },
  ready: {
    label: 'Έτοιμη',
    short: 'Έτοιμη',
    bg: 'bg-success/8 border-success/35',
    chip: 'bg-success/15 text-success border border-success/30',
    accent: 'border-success/35 bg-success/[0.04]',
  },
};

const PREP_PRESETS = [10, 15, 20, 30, 45];

async function markItemSoldOut(
  menuItemId: string | null | undefined,
  itemName: string,
  orderId?: string | null,
  existingNotes?: string | null,
) {
  if (!menuItemId) {
    toast.error('Δεν βρέθηκε σύνδεση με το μενού');
    return;
  }
  const { error } = await supabase
    .from('menu_items')
    .update({ is_available: false } as any)
    .eq('id', menuItemId);
  if (error) {
    toast.error('Αποτυχία ενημέρωσης μενού');
    return;
  }
  if (orderId) {
    const noteLine = `86: ${itemName} εξαντλήθηκε`;
    const notes = [existingNotes?.trim(), noteLine].filter(Boolean).join('\n');
    await supabase.from('orders').update({ notes } as any).eq('id', orderId);
  }
  toast.success(`86 · «${itemName}» εξαντλήθηκε και αφαιρέθηκε από το μενού`);
}

function itemCount(order: OrderWithItems) {
  return (order.order_items || []).reduce((s, i) => s + Number(i.quantity || 0), 0);
}

function sortForKitchen(a: OrderWithItems, b: OrderWithItems) {
  const rank = (s: string) => (s === 'placed' ? 0 : s === 'accepted' || s === 'preparing' ? 1 : 2);
  const ra = rank(a.status);
  const rb = rank(b.status);
  if (ra !== rb) return ra - rb;
  const ta = new Date(a.created_at).getTime();
  const tb = new Date(b.created_at).getTime();
  return ra < 2 ? ta - tb : tb - ta;
}

function getTimeSince(dateStr: string, now: number) {
  const diff = Math.floor((now - new Date(dateStr).getTime()) / 60000);
  if (diff < 1) return 'τώρα';
  if (diff < 60) return `${diff}λ`;
  return `${Math.floor(diff / 60)}ω`;
}

function getTimeUntil(dateStr: string, now: number) {
  const diff = Math.floor((new Date(dateStr).getTime() - now) / 60000);
  if (diff < 0) return '0λ';
  if (diff < 60) return `${diff}λ`;
  return `${Math.floor(diff / 60)}ω`;
}

/** Customer collects the order at the store. */
function isPickupOrder(order: { fulfilment?: string | null; delivery_address?: string | null }) {
  return (order as any).fulfilment === 'pickup' || String(order.delivery_address ?? '').trim().startsWith('Παραλαβή');
}

function scheduledTime(order: { scheduled_for?: string | null }): string | null {
  const s = (order as any).scheduled_for;
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Athens' });
}

function getNextAction(status: string, fulfilmentMode = 'platform', pickup = false) {
  const selfDelivery = fulfilmentMode === 'store';
  if (pickup && (status === 'ready' || status === 'picked_up')) {
    return { label: 'Παραλήφθηκε', short: 'Παρέλ.', next: 'delivered' };
  }
  switch (status) {
    case 'placed':
      return { label: 'Αποδοχή', short: 'OK', next: 'preparing' };
    case 'pending':
      // Card not paid yet — store must not accept
      return null;
    case 'accepted':
      return { label: 'Έτοιμο', short: 'Έτοιμο', next: 'ready' };
    case 'preparing':
      return { label: 'Έτοιμο', short: 'Έτοιμο', next: 'ready' };
    case 'ready':
      // Store delivers its own orders: ready → on the way → delivered
      return selfDelivery ? { label: 'Στον δρόμο', short: 'Δρόμο', next: 'picked_up' } : null;
    case 'picked_up':
      return selfDelivery ? { label: 'Παραδόθηκε', short: 'Παρ.', next: 'delivered' } : null;
    default:
      return null;
  }
}

/** Minutes left until estimated ready (prep), or age for new orders. */
function getCountdownMinutes(order: OrderWithItems, now: number, prepMin: number): number | null {
  if (order.status === 'placed') {
    const age = Math.floor((now - new Date(order.created_at).getTime()) / 60000);
    return Math.max(0, age);
  }
  const base = (order as any).accepted_at || (order as any).updated_at || order.created_at;
  const deadline = new Date(base).getTime() + prepMin * 60_000;
  return Math.max(0, Math.ceil((deadline - now) / 60000));
}

/**
 * efood Partner–style Live παραγγελίες board:
 * two columns (Νέα / Έγινε αποδεκτή), clean tickets, empty states, floating counts.
 */
export function OrderQueue({
  busyMode = false,
  onBusyModeChange,
  orders,
  onStatusUpdate,
  storeName = 'Κατάστημα',
  storeId = null,
  pendingIds,
  fulfilmentMode = 'platform',
  commissionPct = 7,
}: OrderQueueProps & { fulfilmentMode?: string; commissionPct?: number }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [prepTimes, setPrepTimes] = useState<Record<string, number>>({});
  const [busyLocal, setBusyLocal] = useState<Record<string, boolean>>({});
  const [editingOrder, setEditingOrder] = useState<OrderWithItems | null>(null);
  const [lastAction, setLastAction] = useState<{ orderId: string; from: string; to: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [driverCodes, setDriverCodes] = useState<Record<string, string>>({});
  const [soundMuted, setSoundMuted] = useState(() => localStorage.getItem('store_sound_muted') === '1');
  const printedRef = useRef<Set<string>>(loadPrinted());
  const printQueueRef = useRef<OrderWithItems[]>([]);
  const printRunningRef = useRef(false);
  const lastPrintedIdRef = useRef<string | null>(null);
  if (!lastPrintedIdRef.current) {
    try { lastPrintedIdRef.current = localStorage.getItem('store_last_printed'); } catch {}
  }

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'placed' | 'accepted' | 'preparing' | 'ready'>('all');
  const [expandAll, setExpandAll] = useState(false);
  const [sortOldestFirst, setSortOldestFirst] = useState(true);
  const [compactCards, setCompactCards] = useState(() => localStorage.getItem('store_compact_cards') === '1');
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [savingNote, setSavingNote] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (orders ?? []).filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter && !(statusFilter === 'ready' && o.status === 'picked_up')) return false;
      if (!q) return true;
      const no = formatOrderNumber(o).toLowerCase();
      const addr = String(o.delivery_address ?? '').toLowerCase();
      const names = (o.order_items ?? []).map((it) => String(it.name ?? '').toLowerCase()).join(' ');
      return no.includes(q) || addr.includes(q) || names.includes(q) || String(o.id).toLowerCase().includes(q);
    });
  }, [orders, query, statusFilter]);

  const readyOrders = useMemo(
    () => (orders ?? []).filter((o) => o.status === 'ready'),
    [orders],
  );

  const printFailed = (err: unknown) => {
    toast.error(`${err instanceof Error ? err.message : 'Η εκτύπωση απέτυχε'} — πάτησε «Επανεκτύπωση»`);
  };

  // Reconnect a remembered USB printer without opening the settings page first.
  useEffect(() => {
    if (getPrinterPrefs(storeId).enabled) void tryRestorePrinter(storeId);
  }, [storeId]);

  const printAllReady = async () => {
    if (!readyOrders.length) {
      toast.message('Δεν υπάρχουν έτοιμες παραγγελίες');
      return;
    }
    for (const o of readyOrders) {
      try {
        await printOrderSafe(o, storeName ?? 'Κατάστημα', {
          customerName: (o as any).customer_name ?? null,
          customerPhone: (o as any).customer_phone ?? null,
        }, storeId);
      } catch { /* continue */ }
    }
    toast.success(`Εκτύπωση ${readyOrders.length} έτοιμων`);
  };

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const n = (orders ?? []).filter((o) => o.status === 'placed').length;
    const base = document.title.replace(/^\(\d+\)\s*/, '');
    document.title = n > 0 ? `(${n}) ${base}` : base;
    return () => {
      document.title = base;
    };
  }, [orders]);


  useEffect(() => {
    const ids = [...new Set(orders.map((o) => o.driver_id).filter(Boolean))] as string[];
    if (ids.length === 0) return;
    let cancelled = false;
    void supabase
      .from('driver_profiles')
      .select('user_id, driver_code')
      .in('user_id', ids)
      .then(({ data }) => {
        if (cancelled || !data) return;
        setDriverCodes((prev) => {
          const next = { ...prev };
          for (const row of data as { user_id: string; driver_code: string | null }[]) {
            if (row.driver_code) next[row.user_id] = row.driver_code;
          }
          return next;
        });
      });
    return () => {
      cancelled = true;
    };
  }, [orders]);

  const pendingSet = useMemo(() => {
    if (!pendingIds) return new Set<string>();
    return pendingIds instanceof Set ? pendingIds : new Set(pendingIds);
  }, [pendingIds]);

  const columns = useMemo(() => {
    const dir = sortOldestFirst ? 1 : -1;
    const byTime = (a: OrderWithItems, b: OrderWithItems) =>
      (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
    const src = filteredOrders;
    const neu = src.filter((o) => o.status === 'placed').sort(byTime);
    const accepted = src
      .filter((o) => o.status === 'accepted' || o.status === 'preparing')
      .sort(byTime);
    const ready = src.filter((o) => o.status === 'ready' || o.status === 'picked_up').sort(byTime);
    return [
      { id: 'new' as const, label: 'Νέα', items: neu, accent: 'border-border bg-card' },
      { id: 'accepted' as const, label: 'Έγινε αποδεκτή', items: accepted, accent: 'border-border bg-card' },
      { id: 'ready' as const, label: fulfilmentMode === 'store' ? 'Έτοιμες & στον δρόμο' : 'Έτοιμες', items: ready, accent: 'border-border bg-card' },
    ];
  }, [filteredOrders, sortOldestFirst, fulfilmentMode]);

  const setPrep = (orderId: string, value: number) => {
    const v = Math.max(5, Math.min(120, value));
    setPrepTimes((prev) => ({ ...prev, [orderId]: v }));
    try { localStorage.setItem('store_default_prep', String(v)); } catch { /* ignore */ }
  };
  const getPrep = (order: OrderWithItems) =>
    prepTimes[order.id] ?? order.estimated_prep_time ?? (Number(localStorage.getItem('store_default_prep')) || 20);

  // pendingIds is only for new-order highlight — must NOT block Accept.
  const isBusy = (id: string) => !!busyLocal[id];

  const handleAdvance = async (order: OrderWithItems, nextStatus: string) => {
    if (isBusy(order.id)) return;
    if (order.status === 'pending') {
      toast.error('Η παραγγελία περιμένει πληρωμή με κάρτα');
      return;
    }
    if (nextStatus === 'delivered') {
      const isCash = String((order as any).payment_method ?? '') === 'cash';
      const due = paidTotal(order as any);
      const msg = isCash
        ? `Παραδόθηκε η #${formatOrderNumber(order, { hash: false })};\nΕισπράττεις ${due.toFixed(2)}€ μετρητά.`
        : `Παραδόθηκε η #${formatOrderNumber(order, { hash: false })};\nΠληρωμένη με κάρτα.`;
      if (!window.confirm(msg)) return;
    }
    const from = order.status;
    setBusyLocal((p) => ({ ...p, [order.id]: true }));
    try {
      const opts = order.status === 'placed' ? { estimatedPrepTime: getPrep(order) } : undefined;
      const ok = await onStatusUpdate(order.id, nextStatus, opts);
      if (ok === false) return;
      if (nextStatus === 'preparing' || nextStatus === 'accepted') {
        // Auto-print may already have picked this order up; never print it twice.
        if (!printedRef.current.has(order.id)) {
          printedRef.current.add(order.id);
          savePrinted(printedRef.current);
          lastPrintedIdRef.current = order.id;
          try { localStorage.setItem('store_last_printed', order.id); } catch {}
          void printOrderSafe({ ...order, estimated_prep_time: getPrep(order) }, storeName ?? 'Κατάστημα', {
            customerName: (order as any).customer_name ?? null,
            customerPhone: (order as any).customer_phone ?? null,
          }, storeId).catch(printFailed);
        }
      }
      setLastAction({ orderId: order.id, from, to: nextStatus });
      setExpanded((p) => {
        const next = { ...p };
        delete next[order.id];
        return next;
      });
      try { stopOrderAlertLoop(); } catch { /* ignore */ }
      // No "undo": the order lifecycle only moves forward for stores (the DB rejects
      // e.g. accepted → placed), and undoing a cancellation would revive an order
      // whose card refund was already sent to Stripe.
      toast.success(
        nextStatus === 'cancelled' && order.payment_method === 'card'
          ? 'Ακυρώθηκε — ο πελάτης παίρνει πίσω τα χρήματα στην κάρτα'
          : 'Ενημερώθηκε',
      );
    } finally {
      setBusyLocal((p) => {
        const next = { ...p };
        delete next[order.id];
        return next;
      });
    }
  };

  const acceptAllPending = async () => {
    const pending = filteredOrders.filter((o) => o.status === 'placed');
    if (!pending.length) {
      toast.message('Δεν υπάρχουν νέες παραγγελίες');
      return;
    }
    for (const o of pending) {
      await handleAdvance(o, 'preparing');
    }
    toast.success(`Αποδοχή ${pending.length} παραγγελιών`);
  };

  useEffect(() => {
    const prefs = getPrinterPrefs(storeId);
    if (!prefs.enabled || !prefs.autoPrintOnAccept) return;
    for (const order of orders) {
      if (
        (order.status === 'accepted' || order.status === 'preparing') &&
        !printedRef.current.has(order.id)
      ) {
        printedRef.current.add(order.id);
        savePrinted(printedRef.current);
        lastPrintedIdRef.current = order.id;
        try { localStorage.setItem('store_last_printed', order.id); } catch {}
        printQueueRef.current.push(order);
      }
    }
    const pump = () => {
      if (printRunningRef.current) return;
      const next = printQueueRef.current.shift();
      if (!next) return;
      printRunningRef.current = true;
      const drv = next.driver_id ? driverCodes[next.driver_id] : null;
      void (async () => {
        try {
          await printOrderSafe(next, storeName, {
            driverCode: drv,
            customerName: next.customer_name ?? null,
            customerPhone: next.customer_phone ?? null,
          }, storeId);
        } catch (err) {
          printFailed(err);
        } finally {
          window.setTimeout(() => {
            printRunningRef.current = false;
            pump();
          }, 700);
        }
      })();
    };
    pump();
  }, [orders, storeName, storeId, driverCodes]);

  const toggleExpand = (id: string) => {
    setExpanded((p) => ({ ...p, [id]: !p[id] }));
  };

  const renderCard = (order: OrderWithItems) => {
    const pickup = isPickupOrder(order);
    const schedAt = scheduledTime(order);
    const nextAction = getNextAction(order.status, fulfilmentMode, pickup);
    const items = order.order_items || [];
    const open = !!(expandAll || expanded[order.id]);
    const copyOrderNo = () => {
      const no = formatOrderNumber(order, { hash: false });
      void navigator.clipboard?.writeText(no).then(() => toast.success(`Αντιγράφηκε #${no}`)).catch(() => {});
    };
    const currentPrep = getPrep(order);
    const busy = isBusy(order.id);
    const nItems = itemCount(order);
    const countdown = getCountdownMinutes(order, now, currentPrep);
    const customerName =
      (order as any).customer_name ||
      (order as any).customer_full_name ||
      (order as any).profiles?.full_name ||
      (order as any).delivery_name ||
      null;
    const upcomingScheduled =
      order.scheduled_for && new Date(order.scheduled_for).getTime() > now;
    const urgent =
      order.status === 'placed' &&
      !upcomingScheduled &&
      Date.now() - new Date(order.created_at).getTime() > 5 * 60_000;

    return (
      <div
        key={order.id}
        className={cn(
          'rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md',
          compactCards ? 'px-2.5 py-2' : 'px-3 py-3',
          urgent && 'ring-2 ring-destructive/40 border-destructive/30',
          open && 'ring-1 ring-primary/25',
        )}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => toggleExpand(order.id)}
            className="flex-1 min-w-0 text-left space-y-1"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <button type="button" className="font-heading font-extrabold text-[22px] tabular-nums text-foreground text-left" onClick={copyOrderNo} title="Αντιγραφή αριθμού">
                  {formatOrderNumber(order)}
                </button>
              {order.source && (
                <span className={cn(
                  'text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded',
                  String(order.source).toLowerCase().includes('efood') && 'bg-red-600 text-white',
                  String(order.source).toLowerCase().includes('wolt') && 'bg-sky-600 text-white',
                  String(order.source).toLowerCase().includes('box') && 'bg-violet-600 text-white',
                  (order.source === 'in_app' || order.source === 'fresh2go') && 'bg-orange-600 text-white',
                  !String(order.source).toLowerCase().match(/efood|wolt|box|in_app|fresh2go/) && 'bg-muted text-muted-foreground',
                )}>
                  {order.source === 'in_app' ? 'Fresh2GO' : String(order.source)}
                </span>
              )}
              {pickup ? (
                <span className="text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-emerald-600 text-white">
                  🛍️ Παραλαβή από το κατάστημα
                </span>
              ) : (
                <span
                  className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                    fulfilmentMode === 'store'
                      ? 'bg-muted text-foreground'
                      : 'bg-orange-600 text-white'
                  }`}
                >
                  {fulfilmentMode === 'store' ? 'Παράδοση καταστήματος' : 'Fresh2GO'}
                </span>
              )}
              {schedAt && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500 text-white">
                  ⏰ Για τις {schedAt}
                </span>
              )}
            </div>
            <p className="text-[12px] text-muted-foreground tabular-nums">
              {(order as any).order_code || order.id.slice(0, 8)} · {nItems}{' '}
              {nItems === 1 ? 'προϊόν' : 'προϊόντα'}
            </p>
            {order.status === 'placed' && (
              <p className="text-[11px] text-muted-foreground">
                Αυτόματη αποδοχή μετά από ~10 κουδούνια · κράτα ήχο συσκευής ανοιχτό για ειδοποίηση.
              </p>
            )}
            <p className="text-[13px] font-medium text-foreground flex items-center gap-1.5 min-w-0">
              <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span className="truncate">
                {customerName || (order.driver_id ? `Οδηγός ${formatDriverCode(driverCodes[order.driver_id] || '')}` : 'Πελάτης')}
              </span>
            </p>
            {order.status === 'placed' && (() => {
              const phone = String((order as any).customer_phone ?? (order as any).phone ?? '').trim();
              const addr = String(order.delivery_address ?? '').trim();
              const preview = (order.order_items ?? []).slice(0, 3);
              return (
                <div className="mt-1 space-y-1">
                  {phone && (
                    <a href={`tel:${phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1 text-[13px] font-bold text-primary" onClick={(e) => e.stopPropagation()}>
                      <Phone className="h-3.5 w-3.5" />
                      {phone}
                    </a>
                  )}
                  {addr && <p className="text-[12px] text-muted-foreground truncate">{addr}</p>}
                  {preview.map((item) => (
                    <p key={item.id} className="text-[12px] text-foreground">
                      <span className="font-semibold tabular-nums">{item.quantity}×</span> {item.name}
                    </p>
                  ))}
                </div>
              );
            })()}
          </button>

          {countdown !== null && order.status !== 'ready' && (
            <div
              className={cn(
                'shrink-0 h-14 w-14 rounded-full border-2 flex items-center justify-center',
                'font-heading font-bold text-[18px] tabular-nums',
                countdown <= 5
                  ? 'border-destructive text-destructive bg-destructive/5'
                  : 'border-muted-foreground/30 text-foreground',
              )}
              title={order.status === 'placed' ? 'Λεπτά από την παραγγελία' : 'Λεπτά έως έτοιμο'}
            >
              {countdown}
            </div>
          )}

          {order.status === 'placed' && (() => {
            const gross = Number(order.total_amount || 0);
            const fee = Number((order as any).delivery_fee || 0);
            const tip = Number((order as any).tip_amount || 0);
            const subtotal = Math.max(0, gross - fee - tip);
            // Same rules as the server: commission on food only; the store keeps the delivery fee
            // (it delivers) and the tip; €0.25 per card order.
            const commission = subtotal * (commissionPct / 100);
            const cardFee = String(order.payment_method || '').toLowerCase() === 'card' ? 0.25 : 0;
            const net = Math.max(0, subtotal - commission - cardFee + (fulfilmentMode === 'store' ? fee : 0) + tip);
            return (
              <div className="shrink-0 text-right text-[12px] leading-tight mr-1">
                <div className="text-muted-foreground">Παίρνεις</div>
                <div className="font-bold tabular-nums">{net.toFixed(2)}€</div>
              </div>
            );
          })()}
          {fulfilmentMode === 'store' && ['accepted', 'preparing', 'ready', 'picked_up'].includes(order.status) && (order as any).accepted_at && (() => {
            const mins = Math.max((order.estimated_prep_time ?? 30) + 5, 40);
            const at = new Date(new Date((order as any).accepted_at).getTime() + mins * 60_000);
            return (
              <div className="shrink-0 text-right text-[11px] leading-tight text-muted-foreground mr-1" title="Αν δεν πατήσεις «Παραδόθηκε», ολοκληρώνεται αυτόματα">
                <div>Αυτόματη ολοκλήρωση</div>
                <div className="font-semibold tabular-nums">{at.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Athens' })}</div>
              </div>
            );
          })()}
          {nextAction && (
            <Button
              size="sm"
              disabled={busy}
              className={cn(
                'shrink-0 h-11 sm:h-9 px-5 sm:px-4 font-heading font-bold text-[14px] sm:text-[13px]',
                order.status === 'placed'
                  ? 'bg-primary hover:bg-primary/90'
                  : order.status === 'picked_up'
                    ? 'bg-success text-white hover:bg-success/90'
                    : 'bg-info text-info-foreground hover:bg-info/90',
              )}
              onClick={() => nextAction && void handleAdvance(order, nextAction.next)}
            >
              {busy ? '…' : nextAction.label}
            </Button>
          )}
          {['accepted', 'preparing'].includes(order.status) && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              className="shrink-0 h-11 sm:h-9 px-3 font-heading font-bold text-[13px]"
              onClick={() => setEditingOrder(order)}
            >
              Αλλαγή
            </Button>
          )}
          {['placed', 'accepted', 'preparing'].includes(order.status) && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              className="shrink-0 h-11 sm:h-9 px-3 font-heading font-bold text-[13px] text-destructive border-destructive/40 hover:bg-destructive/10"
              onClick={() => {
                const reason = window.prompt('Γιατί ακυρώνεις; (εξαντλήθηκε / λάθος διεύθυνση / άλλο)');
                if (reason == null) return;
                const note = reason.trim();
                if (note) {
                  const prev = order.notes ? String(order.notes) : '';
                  const merged = prev ? `${prev}\nΑκύρωση: ${note}` : `Ακύρωση: ${note}`;
                  void supabase.from('orders').update({ notes: merged } as any).eq('id', order.id);
                }
                void handleAdvance(order, 'cancelled');
              }}
            >
              Ακύρωση
            </Button>
          )}
        </div>

        {open && (
          <div className="mt-3 pt-3 border-t border-border/60 space-y-2">
            {(() => {
              const phone = String((order as any).customer_phone ?? (order as any).phone ?? '').trim();
              const addr = String(order.delivery_address ?? '').trim();
              if (!phone && !addr) return null;
              return (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {phone && (
                    <a
                      href={`tel:${phone.replace(/\s/g, '')}`}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-border text-[11px] font-heading font-semibold hover:bg-muted"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {phone}
                    </a>
                  )}
                  {addr && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 h-10 px-3 rounded-md border border-border text-[15px] font-heading font-bold hover:bg-muted max-w-full"
                    >
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{addr}</span>
                    </a>
                  )}
                </div>
              );
            })()}

            <div className="space-y-1">
              {items.map((item: any) => (
                <div key={item.id} className="flex justify-between gap-2 text-[12px]">
                  <span className="text-foreground min-w-0">
                    <span className="font-semibold tabular-nums">{item.quantity}×</span>{' '}
                    <span className="font-semibold">{String(item.name ?? '').split(/[·|\n]/)[0]?.trim() || item.name}</span>
                    {String(item.name ?? '').includes('·') || String(item.name ?? '').includes('|') ? (
                      <span className="block text-[11px] text-primary font-medium mt-0.5 pl-4">
                        {String(item.name).split(/[·|]/).slice(1).join(' · ').trim() || null}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span className="tabular-nums text-muted-foreground">
                      {formatEuro(lineTotal(item.unit_price, item.quantity))}
                    </span>
                    {order.status === 'placed' && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-0.5 text-[10px] font-bold text-destructive/90 hover:text-destructive px-1 py-0.5 rounded border border-destructive/25"
                        onClick={() => void markItemSoldOut(item.menu_item_id, item.name, order.id, order.notes)}
                      >
                        <Ban className="h-3 w-3" />
                        Εξαντλήθηκε
                      </button>
                    )}
                  </span>
                </div>
              ))}
              <div className="flex justify-between font-semibold pt-1 border-t border-border text-[12px]">
                <span>Σύνολο</span>
                <span className="tabular-nums">{formatEuro(orderMoney(order).total)}</span>
              </div>
            </div>

            {order.notes && (
              <div className="text-[12px] text-foreground bg-amber-500/10 border border-amber-500/30 rounded-md px-2.5 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 mb-0.5">Επιλογές πελάτη / σημειώσεις</p>
                <p className="whitespace-pre-wrap font-medium leading-snug">{order.notes}</p>
              </div>
            )}

            <div className="flex gap-1.5 items-center pt-1">
              <input
                value={noteDraft[order.id] ?? ''}
                onChange={(e) => setNoteDraft((p) => ({ ...p, [order.id]: e.target.value }))}
                placeholder="Γρήγορη σημείωση κουζίνας…"
                className="flex-1 h-8 rounded-md border border-border bg-background px-2 text-[11px] font-heading"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-[11px] shrink-0"
                disabled={savingNote === order.id || !(noteDraft[order.id] ?? '').trim()}
                onClick={() => {
                  const text = (noteDraft[order.id] ?? '').trim();
                  if (!text) return;
                  setSavingNote(order.id);
                  const prev = order.notes ? String(order.notes) : '';
                  const merged = prev ? `${prev}\n${text}` : text;
                  void supabase
                    .from('orders')
                    .update({ notes: merged } as any)
                    .eq('id', order.id)
                    .then(({ error }) => {
                      setSavingNote(null);
                      if (error) toast.error('Αποτυχία σημείωσης');
                      else {
                        toast.success('Σημείωση αποθηκεύτηκε');
                        setNoteDraft((p) => ({ ...p, [order.id]: '' }));
                      }
                    });
                }}
              >
                <StickyNote className="h-3.5 w-3.5 mr-1" />
                OK
              </Button>
            </div>


            {order.status === 'placed' && (
              <div className="rounded-md bg-muted/30 border border-border p-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Timer className="h-3.5 w-3.5 text-primary" />
                  <span className="font-heading text-[11px] font-semibold">Χρόνος ετοιμασίας</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Button type="button" variant="outline" size="icon" className="h-7 w-7" onClick={() => setPrep(order.id, currentPrep - 5)}>
                    <Minus className="h-3 w-3" />
                  </Button>
                  <div className="text-center">
                    <span className="font-heading font-bold text-lg tabular-nums">{currentPrep}</span>
                    <span className="text-[10px] text-muted-foreground ml-0.5">λ</span>
                  </div>
                  <Button type="button" variant="outline" size="icon" className="h-7 w-7" onClick={() => setPrep(order.id, currentPrep + 5)}>
                    <Plus className="h-3 w-3" />
                  </Button>
                  <Button type="button" variant="secondary" size="sm" className="h-7 px-2 text-xs font-bold" onClick={() => setPrep(order.id, currentPrep + 10)}>
                    +10
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {PREP_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPrep(order.id, m)}
                      className={cn(
                        'text-[11px] px-2 py-0.5 rounded-full border font-heading font-semibold',
                        currentPrep === m
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-card border-border text-muted-foreground hover:border-primary/40',
                      )}
                    >
                      {m}λ
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              <PrintTicketButton order={order} storeName={storeName} storeId={storeId} driverCode={order.driver_id ? driverCodes[order.driver_id] : undefined} />
              {order.driver_id && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground px-2 py-1 rounded border border-border">
                  <Car className="h-3 w-3" />
                  {formatDriverCode(driverCodes[order.driver_id] || '')}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const newCol = columns[0];
  const acceptedCol = columns[1];
  const readyCol = columns[2];

  return (
    <div className="space-y-3 relative">
      {editingOrder && (
        <StoreEditOrderDialog
          open={!!editingOrder}
          onOpenChange={(v) => { if (!v) setEditingOrder(null); }}
          order={editingOrder as any}
          onSaved={() => setEditingOrder(null)}
        />
      )}

      <div className="flex flex-col gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[140px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Αναζήτηση #, διεύθυνση, προϊόν…"
              className="w-full h-9 rounded-lg border border-border bg-background pl-8 pr-3 text-xs font-heading"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-9 rounded-lg border border-border bg-background px-2 text-xs font-heading"
          >
            <option value="all">Όλες</option>
            <option value="placed">Νέες</option>
            <option value="accepted">Αποδεκτές</option>
            <option value="preparing">Κουζίνα</option>
            <option value="ready">Έτοιμες</option>
          </select>
          <Button type="button" size="sm" variant="outline" className="h-9 text-xs" onClick={() => setExpandAll((v) => !v)}>
            {expandAll ? 'Κλείσιμο όλων' : 'Άνοιγμα όλων'}
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-9 text-xs" disabled={!readyOrders.length} onClick={() => void printAllReady()}>
            <Printer className="h-3.5 w-3.5 mr-1" />Έτοιμες ({readyOrders.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant="default"
            className="h-9 text-xs"
            disabled={!filteredOrders.some((o) => o.status === 'placed')}
            onClick={() => void acceptAllPending()}
          >
            <CheckCheck className="h-3.5 w-3.5 mr-1" />
            Αποδοχή όλων
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 text-xs"
            onClick={() => {
              const id = lastPrintedIdRef.current;
              const o = (orders ?? []).find((x) => x.id === id);
              if (!o) {
                toast.message('Δεν υπάρχει τελευταία εκτύπωση');
                return;
              }
              void printOrderSafe(o, storeName, {
                customerName: (o as any).customer_name ?? null,
                customerPhone: (o as any).customer_phone ?? null,
              }, storeId).catch(printFailed);
            }}
          >
            <Printer className="h-3.5 w-3.5 mr-1" />
            Επανεκτύπωση
          </Button>
          <Button
            type="button"
            size="sm"
            variant={soundMuted ? 'default' : 'outline'}
            className="h-9 text-xs"
            onClick={() => {
              const next = !soundMuted;
              setSoundMuted(next);
              localStorage.setItem('store_sound_muted', next ? '1' : '0');
              if (next) { try { stopOrderAlertLoop(); } catch {} }
              toast.message(next ? 'Ήχος off' : 'Ήχος on');
            }}
          >
            {soundMuted ? <VolumeX className="h-3.5 w-3.5 mr-1" /> : <Volume2 className="h-3.5 w-3.5 mr-1" />}
            {soundMuted ? 'Σίγαση' : 'Ήχος'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 text-xs"
            onClick={() => setSortOldestFirst((v) => !v)}
            title="Σειρά"
          >
            <ArrowUpDown className="h-3.5 w-3.5 mr-1" />
            {sortOldestFirst ? 'Παλαιότερες' : 'Νεότερες'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={compactCards ? 'default' : 'outline'}
            className="h-9 text-xs"
            onClick={() => {
              const next = !compactCards;
              setCompactCards(next);
              localStorage.setItem('store_compact_cards', next ? '1' : '0');
            }}
          >
            <Rows3 className="h-3.5 w-3.5 mr-1" />
            {compactCards ? 'Compact' : 'Κανονικό'}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading font-extrabold text-xl md:text-2xl text-foreground tracking-tight">
          Live παραγγελίες
        </h2>

      {typeof onBusyModeChange === 'function' && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
          <div>
            <p className="text-sm font-heading font-semibold">Busy mode</p>
            <p className="text-[11px] text-muted-foreground">Ειδοποίηση αιχμής για την κουζίνα</p>
          </div>
          <Button type="button" size="sm" variant={busyMode ? 'default' : 'outline'} className="font-heading font-bold"
            onClick={() => onBusyModeChange(!busyMode)}>
            {busyMode ? 'Ενεργό' : 'Off'}
          </Button>
        </div>
      )}

        <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-success" />
            </span>
            Ζωντανά
          </span>
        </div>
      </div>

      {newCol.items.length === 0 && acceptedCol.items.length === 0 && (columns[2]?.items.length ?? 0) === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 py-10 px-4 text-center">
          <div className="relative mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-success/10">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success/20" />
            <ShoppingBag className="relative h-7 w-7 text-success" strokeWidth={1.75} />
          </div>
          <p className="font-heading font-bold text-foreground">Σε αναμονή για παραγγελίες</p>
          <p className="mt-1 text-sm text-muted-foreground">Μόλις έρθει νέα παραγγελία θα ακούσεις ήχο και θα εμφανιστεί εδώ.</p>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 min-h-[50vh]">
        {[newCol, acceptedCol].map((col) => (
          <section key={col.id} className="flex flex-col min-h-0">
            <div className="flex items-baseline gap-2 mb-3">
              <h3 className="font-heading font-bold text-[15px] text-foreground">
                {col.label}
              </h3>
              <span className="font-heading font-extrabold text-[15px] tabular-nums text-muted-foreground">
                {col.items.length}
              </span>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto min-h-[12rem] max-h-[calc(100dvh-14rem)] pr-0.5">
              {col.items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                  <div className="h-20 w-20 rounded-2xl bg-muted/40 border border-dashed border-border flex items-center justify-center mb-3">
                    <ShoppingBag className="h-9 w-9 text-muted-foreground/50" strokeWidth={1.25} />
                  </div>
                  <p className="text-[13px] text-muted-foreground font-medium">
                    {col.id === 'new'
                      ? 'Δεν υπάρχουν νέες παραγγελίες'
                      : 'Δεν υπάρχουν αποδεκτές παραγγελίες'}
                  </p>
                </div>
              ) : (
                col.items.map((order) => renderCard(order))
              )}
            </div>
          </section>
        ))}
      </div>
      )}

      {readyCol.items.length > 0 && (
        <section className="rounded-xl border border-success/25 bg-success/5 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <h3 className="font-heading font-bold text-[14px] text-foreground">{readyCol.label}</h3>
            <span className="min-w-[1.4rem] h-5 px-1.5 rounded-full bg-success/15 text-success text-[11px] font-bold tabular-nums flex items-center justify-center">
              {readyCol.items.length}
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {readyCol.items.map((order) => renderCard(order))}
          </div>
        </section>
      )}

      <div className="fixed bottom-4 right-4 z-40 hidden sm:block">
        <div className="rounded-xl border border-border bg-card shadow-lg p-3 min-w-[200px]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-[11px] font-heading font-bold text-foreground flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-destructive animate-pulse" />
              Ζωντανές παραγγελίες
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-muted/50 px-2.5 py-2 text-center">
              <p className="text-[10px] text-muted-foreground font-medium">Νέα</p>
              <p className="font-heading font-extrabold text-lg tabular-nums">{newCol.items.length}</p>
            </div>
            <div className="rounded-lg bg-muted/50 px-2.5 py-2 text-center">
              <p className="text-[10px] text-muted-foreground font-medium">Έγινε αποδεκτή</p>
              <p className="font-heading font-extrabold text-lg tabular-nums">{acceptedCol.items.length}</p>
            </div>
          </div>
        </div>
      </div>
    <div className="fixed bottom-4 left-4 z-40 flex gap-2">
      <button
        type="button"
        onClick={() => {
          if (soundMuted) return;
          try {
            const AC = window.AudioContext || (window as any).webkitAudioContext;
            if (!AC) return;
            const ctx = new AC();
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.connect(g);
            g.connect(ctx.destination);
            o.frequency.value = 880;
            g.gain.value = 0.08;
            o.start();
            setTimeout(() => { try { o.stop(); ctx.close(); } catch { /* ignore */ } }, 400);
          } catch { /* ignore */ }
        }}
        className="rounded-full border bg-card px-3 py-2 text-[12px] font-bold shadow-md"
      >
        Δοκιμή ήχου
      </button>
      <button
        type="button"
        onClick={() => {
          const next = !soundMuted;
          setSoundMuted(next);
          localStorage.setItem('store_sound_muted', next ? '1' : '0');
        }}
        className="rounded-full border bg-card px-3 py-2 text-[12px] font-bold shadow-md"
      >
        {soundMuted ? 'Ήχος off' : 'Ήχος on'}
      </button>
    </div>
    </div>
  );
}

