import { useEffect, useState, useCallback, useRef } from 'react';
import { reportError } from '@/lib/report-error';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { playOrderSound, showOrderNotification, startOrderAlertLoop, stopOrderAlertLoop } from '@/lib/notifications';

/** The server cancels an order that isn't accepted after 30 rings (~84s); stop ringing there too. */
const ORDER_RING_LIMIT = 30;
import { playOfferAlert, stopOfferAlert } from '@/lib/driver-sound-prefs';
import { isAppActive, notifyDriverOfferLocal } from '@/lib/push-register';
import type { Database } from '@/integrations/supabase/types';

type OrderRow = Database['public']['Tables']['orders']['Row'];
type OrderItemRow = Database['public']['Tables']['order_items']['Row'];

export interface OrderWithItems extends OrderRow {
  order_items: OrderItemRow[];
  store_name?: string;
  store_address?: string | null;
  customer_name?: string | null;
  // customer_phone is a real orders column (OrderRow) — no override needed.
}

/** Store orders hook — suppressSound always defined to avoid ReferenceError. */
export function useStoreOrders(
  storeId: string | null,
  opts?: { suppressSound?: boolean },
) {
  const suppressSound = Boolean(opts?.suppressSound);
  const suppressSoundRef = useRef(suppressSound);
  suppressSoundRef.current = suppressSound;

  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [autoAcceptEnabled, setAutoAcceptEnabled] = useState(false);
  const autoAcceptRef = useRef(false);
  autoAcceptRef.current = autoAcceptEnabled;
  const refetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstCount = useRef(0);
  const burstToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ACTIVE_STATUSES = useRef(new Set(['placed', 'accepted', 'preparing', 'ready', 'picked_up']));

  useEffect(() => {
    if (!storeId) { setAutoAcceptEnabled(false); return; }
    let cancelled = false;
    void (supabase as any)
      .from('store_auto_accept_rules')
      .select('enabled')
      .eq('store_id', storeId)
      .maybeSingle()
      .then(({ data }: any) => { if (!cancelled) setAutoAcceptEnabled(!!data?.enabled); });
    return () => { cancelled = true; };
  }, [storeId]);

  const fetchOrders = useCallback(async () => {
    if (!storeId) return;
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('store_id', storeId)
      .in('status', ['placed', 'accepted', 'preparing', 'ready', 'picked_up'])
      .order('created_at', { ascending: false })
      .limit(100);
    if (!error && data) {
      const rows = data as OrderWithItems[];
      const ids = [...new Set(rows.map((o) => o.customer_id).filter(Boolean))] as string[];
      const nameById: Record<string, { full_name?: string | null; phone?: string | null }> = {};
      if (ids.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('user_id, full_name, phone')
          .in('user_id', ids);
        for (const pr of (profiles as { user_id: string; full_name?: string | null; phone?: string | null }[]) ?? []) {
          nameById[pr.user_id] = { full_name: pr.full_name, phone: pr.phone };
        }
      }
      setOrders(
        rows.map((o) => ({
          ...o,
          customer_name: nameById[o.customer_id ?? '']?.full_name ?? o.customer_name ?? null,
          customer_phone: nameById[o.customer_id ?? '']?.phone ?? o.customer_phone ?? null,
        })),
      );
    }
    setLoading(false);
  }, [storeId]);

  const scheduleRefetch = useCallback(() => {
    if (refetchTimer.current) return;
    refetchTimer.current = setTimeout(() => {
      refetchTimer.current = null;
      void fetchOrders();
    }, 400);
  }, [fetchOrders]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  // Realtime can miss an insert. Poll so a new order still appears.
  useEffect(() => {
    if (!storeId) return;
    const id = window.setInterval(() => { void fetchOrders(); }, 15000);
    return () => window.clearInterval(id);
  }, [storeId, fetchOrders]);

  useEffect(() => {
    if (!storeId) return;
    const channel = supabase
      .channel(`store-orders-${storeId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `store_id=eq.${storeId}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const inserted = payload.new as any;
            const insertedStatus = String(inserted?.status ?? '');
            if (insertedStatus === 'pending') {
              return;
            }
            scheduleRefetch();
            if (insertedStatus === 'placed') {
              burstCount.current += 1;
              if (burstToastTimer.current) clearTimeout(burstToastTimer.current);
              burstToastTimer.current = setTimeout(() => {
                const n = burstCount.current;
                burstCount.current = 0;
                if (n === 1) toast.info('Νέα παραγγελία!');
                else if (n > 1) toast.info(`${n} νέες παραγγελίες`);
              }, 600);
              const newId = inserted?.id as string | undefined;
              if (newId) setPendingIds((prev) => (prev.includes(newId) ? prev : [...prev, newId]));
              try {
                if (!suppressSoundRef.current) {
                  startOrderAlertLoop({ maxRepeats: ORDER_RING_LIMIT, restart: true });
                }
                if (newId) showOrderNotification(newId, 0);
              } catch {}
            }
          } else if (payload.eventType === 'UPDATE') {
            const row = payload.new as any;
            const prev = payload.old as any;
            if (String(prev?.status ?? '') === 'pending' && String(row?.status ?? '') === 'placed') {
              scheduleRefetch();
              burstCount.current += 1;
              if (burstToastTimer.current) clearTimeout(burstToastTimer.current);
              burstToastTimer.current = setTimeout(() => {
                const n = burstCount.current;
                burstCount.current = 0;
                if (n === 1) toast.info('Νέα παραγγελία!');
                else if (n > 1) toast.info(`${n} νέες παραγγελίες`);
              }, 600);
              const newId = row?.id as string | undefined;
              if (newId) setPendingIds((p) => (p.includes(newId) ? p : [...p, newId]));
              try {
                if (!suppressSoundRef.current) startOrderAlertLoop({ maxRepeats: ORDER_RING_LIMIT, restart: true });
                if (newId) showOrderNotification(newId, 0);
              } catch {}
              return;
            }
            if (row?.status === 'cancelled' && String(row?.notes ?? '').includes('Αυτόματη ακύρωση')) {
              toast.error('Παραγγελία ακυρώθηκε αυτόματα: δεν έγινε αποδοχή μετά από 30 ειδοποιήσεις.');
            }
            if (row?.status && !ACTIVE_STATUSES.current.has(row.status)) {
              setOrders((prev) => {
                const next = prev.filter((o) => o.id !== row.id);
                if (!suppressSoundRef.current && !next.some((o) => o.status === 'placed')) stopOrderAlertLoop();
                return next;
              });
              setPendingIds((prev) => prev.filter((id) => id !== row.id));
            } else scheduleRefetch();
          } else if (payload.eventType === 'DELETE') {
            const old = payload.old as any;
            if (old?.id) {
              setOrders((prev) => {
                const next = prev.filter((o) => o.id !== old.id);
                if (!suppressSoundRef.current && !next.some((o) => o.status === 'placed')) stopOrderAlertLoop();
                return next;
              });
              setPendingIds((prev) => prev.filter((id) => id !== old.id));
            }
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
      if (refetchTimer.current) clearTimeout(refetchTimer.current);
      if (burstToastTimer.current) clearTimeout(burstToastTimer.current);
    };
  }, [storeId, scheduleRefetch]);

  const updateStatus = async (
    orderId: string,
    newStatus: string,
    optionsOrPrep?: number | { estimatedPrepTime?: number },
  ): Promise<boolean> => {
    const estimatedPrepTime =
      typeof optionsOrPrep === 'number' ? optionsOrPrep : optionsOrPrep?.estimatedPrepTime;
    const runTransition = async (status: string) =>
      supabase.rpc('transition_order_status' as never, {
        p_order_id: orderId,
        p_new_status: status,
        p_estimated_prep_time: estimatedPrepTime ?? null,
      } as never);

    let { error } = await runTransition(newStatus);

    // Fallback: some DB versions only allow placed → accepted, not placed → preparing
    if (error && newStatus === 'preparing') {
      const msg0 = error.message ?? '';
      if (msg0.includes('Illegal order status') || msg0.includes('transition')) {
        const mid = await runTransition('accepted');
        if (!mid.error) {
          const second = await runTransition('preparing');
          error = second.error;
        }
      }
    }

    // Last resort direct update for store owner (cash placed only)
    if (error && newStatus === 'preparing') {
      const { error: upErr } = await supabase
        .from('orders')
        .update({
          status: 'preparing',
          estimated_prep_time: estimatedPrepTime ?? 20,
        } as any)
        .eq('id', orderId)
        .eq('status', 'placed');
      if (!upErr) error = null;
    }

    if (error) {
      const msg = error.message ?? '';
      const friendly =
        msg.includes('card payment') || msg.includes('waiting for card') || msg.includes('pending')
          ? 'Η παραγγελία περιμένει πληρωμή με κάρτα — δεν γίνεται αποδοχή ακόμα'
          : msg.includes('Not authorized')
            ? 'Δεν έχεις δικαίωμα για αυτή την παραγγελία (έλεγξε owner λογαριασμό)'
            : msg.includes('Not authenticated')
              ? 'Ξανασυνδέσου στο κατάστημα'
              : msg.includes('Illegal order status')
                ? 'Μη επιτρεπτή αλλαγή κατάστασης — δοκίμασε ανανέωση'
                : (msg || 'Αποτυχία ενημέρωσης κατάστασης');
      toast.error(friendly);
      void reportError(`store_status_failed: ${msg.slice(0, 120)}`, { order_id: orderId, to: newStatus });
      return false;
    }
    setPendingIds((prev) => prev.filter((id) => id !== orderId));
    if (newStatus !== 'placed') {
      setOrders((prev) => {
        const next = prev.map((o) => (o.id === orderId ? { ...o, status: newStatus as OrderRow['status'] } : o));
        if (!next.some((o) => o.status === 'placed')) stopOrderAlertLoop();
        return next;
      });
    }
    void fetchOrders();
    return true;
  };

  const autoAcceptPrepRef = useRef(20);
  const autoAcceptingRef = useRef(false);
  useEffect(() => {
    if (!storeId) return;
    void (supabase as any)
      .from('store_auto_accept_rules')
      .select('default_prep_minutes')
      .eq('store_id', storeId)
      .maybeSingle()
      .then(({ data }: any) => {
        const prep = Number(data?.default_prep_minutes);
        if (Number.isFinite(prep) && prep > 0) autoAcceptPrepRef.current = prep;
      });
  }, [storeId]);

  useEffect(() => {
    const mutedLs = typeof localStorage !== 'undefined' && localStorage.getItem('store_sound_muted') === '1';
    if (suppressSound || mutedLs) { stopOrderAlertLoop(); return; }
    const hasNew = orders.some((o) => o.status === 'placed');
    if (!hasNew) { stopOrderAlertLoop(); return; }
    if (autoAcceptEnabled) {
      startOrderAlertLoop({ maxRepeats: ORDER_RING_LIMIT });
      const timer = window.setTimeout(async () => {
        if (autoAcceptingRef.current) return;
        const placed = orders.filter((o) => o.status === 'placed');
        if (placed.length === 0) return;
        autoAcceptingRef.current = true;
        const prep = autoAcceptPrepRef.current || 20;
        try {
          for (const o of placed) {
            try {
              const { error } = await supabase.rpc('transition_order_status' as never, {
                p_order_id: o.id,
                p_new_status: 'preparing',
                p_estimated_prep_time: prep,
              } as never);
              if (error) {
                await supabase.from('orders').update({ status: 'preparing', estimated_prep_time: prep } as any).eq('id', o.id).eq('status', 'placed');
              }
            } catch {}
          }
          toast.success('Αυτόματη αποδοχή · ετοιμασία ' + prep + 'λ');
          stopOrderAlertLoop();
          void fetchOrders();
        } finally {
          autoAcceptingRef.current = false;
        }
      }, 10 * 2800);
      return () => window.clearTimeout(timer);
    }
    startOrderAlertLoop({ maxRepeats: ORDER_RING_LIMIT });
  }, [orders, autoAcceptEnabled, suppressSound, fetchOrders]);

  useEffect(() => () => stopOrderAlertLoop(), []);

  return { orders, loading, updateStatus, updateOrderStatus: updateStatus, pendingIds, refetch: fetchOrders };
}

export function useDriverOrders(opts: { adminOverride?: boolean } = {}) {
  const { user } = useAuth();
  const adminOverride = !!opts.adminOverride;
  const [offers, setOffers] = useState<OrderWithItems[]>([]);
  const [activeDelivery, setActiveDelivery] = useState<OrderWithItems | null>(null);
  const [activeDeliveries, setActiveDeliveries] = useState<OrderWithItems[]>([]);
  const [recentCompleted, setRecentCompleted] = useState<OrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [offerExpiresAt, setOfferExpiresAt] = useState<Record<string, string>>({});
  const [offerTimeoutSec, setOfferTimeoutSec] = useState(60);
  const [assignmentMode, setAssignmentMode] = useState<'auto' | 'manual'>('auto');
  const [offerIds, setOfferIds] = useState<string[]>([]);

  const fetchOrders = useCallback(async () => {
    if (!user && !adminOverride) return;
    setLoading(true);
    try {
      const uid = user?.id;
      if (!uid && !adminOverride) return;

      // Active deliveries for this driver
      let activeQ = supabase
        .from('orders')
        .select('*, order_items(*)')
        .in('status', ['accepted', 'preparing', 'ready', 'picked_up'])
        .order('created_at', { ascending: false })
        .limit(20);
      if (uid) activeQ = activeQ.eq('driver_id', uid);
      const { data: activeData } = await activeQ;
      const actives = (activeData ?? []) as OrderWithItems[];
      setActiveDeliveries(actives);
      setActiveDelivery(actives[0] ?? null);

      // Pending offers
      if (uid) {
        const { data: po } = await supabase
          .from('pending_offers')
          .select('order_id, expires_at, orders(*, order_items(*))')
          .eq('driver_id', uid)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(10);
        const offs: OrderWithItems[] = [];
        const expMap: Record<string, string> = {};
        const ids: string[] = [];
        for (const row of po ?? []) {
          const ord = (row as any).orders as OrderWithItems | null;
          if (ord && ord.status === 'placed') {
            offs.push(ord);
            if ((row as any).expires_at) expMap[ord.id] = (row as any).expires_at;
            ids.push(ord.id);
          }
        }
        setOffers(offs);
        setOfferExpiresAt(expMap);
        setOfferIds(ids);
      }

      // Recent completed
      if (uid) {
        const { data: done } = await supabase
          .from('orders')
          .select('*, order_items(*)')
          .eq('driver_id', uid)
          .eq('status', 'delivered')
          .order('updated_at', { ascending: false })
          .limit(15);
        setRecentCompleted((done ?? []) as OrderWithItems[]);
      }
    } finally {
      setLoading(false);
    }
  }, [user, adminOverride]);

  useEffect(() => { void fetchOrders(); }, [fetchOrders]);

  useEffect(() => {
    if (!user?.id) return;
    const uid = user.id;
    const channel = supabase
      .channel(`driver-orders-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pending_offers', filter: `driver_id=eq.${uid}` },
        () => { void fetchOrders(); },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `driver_id=eq.${uid}` },
        () => { void fetchOrders(); },
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id, fetchOrders]);

  // Ring on new offers
  useEffect(() => {
    if (offers.length > 0) {
      try {
        playOfferAlert();
        const first = offers[0];
        if (first && !isAppActive()) notifyDriverOfferLocal({ orderId: first.id });
      } catch {}
    } else {
      try { stopOfferAlert(); } catch {}
    }
  }, [offers]);

  const acceptOrder = async (orderId: string): Promise<boolean> => {
    if (!user?.id) return false;
    const { error } = await supabase.rpc('accept_order_offer' as never, {
      p_order_id: orderId,
      p_driver_id: user.id,
    } as never);
    if (error) {
      toast.error(error.message ?? 'Αποτυχία αποδοχής');
      return false;
    }
    try { stopOfferAlert(); } catch {}
    void fetchOrders();
    return true;
  };

  const declineOrder = async (orderId: string) => {
    if (!user?.id) return;
    await supabase.from('pending_offers').delete().eq('driver_id', user.id).eq('order_id', orderId);
    try { stopOfferAlert(); } catch {}
    void fetchOrders();
  };

  const updateDeliveryStatus = async (orderId: string, newStatus: string) => {
    const { error } = await supabase.rpc('transition_order_status' as never, {
      p_order_id: orderId,
      p_new_status: newStatus,
      p_estimated_prep_time: null,
    } as never);
    if (error) toast.error(error.message ?? 'Failed');
    void fetchOrders();
  };

  return {
    offers,
    activeDelivery,
    activeDeliveries,
    recentCompleted,
    loading,
    acceptOrder,
    declineOrder,
    updateDeliveryStatus,
    refetch: fetchOrders,
    assignmentMode,
    offerIds,
    offerExpiresAt,
    offerTimeoutSec,
  };
}

export function useUserStore() {
  const { user } = useAuth();
  const [storeId, setStoreId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const fromLs = localStorage.getItem('owner_selected_store_v1');
        const { data } = await supabase
          .from('stores')
          .select('id')
          .eq('owner_id', user.id)
          .order('created_at', { ascending: true });
        if (cancelled) return;
        const ids = (data ?? []).map((s) => s.id);
        const preferred = (fromLs && ids.includes(fromLs) && fromLs) || ids[0] || null;
        setStoreId(preferred);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  return { storeId, loading };
}
// force-redeploy-suppress-fix
