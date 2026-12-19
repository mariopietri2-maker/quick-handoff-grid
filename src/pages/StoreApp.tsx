import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ClipboardList, UtensilsCrossed, Settings, Plus, Bell, BarChart3, Tag,
  Package, Clock, Zap, PackagePlus, ArrowLeft, Power, ReceiptText,
  Wallet, Store as StoreIcon, History,
} from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { setPwaManifest } from '@/lib/pwa';
import { UserMenu } from '@/components/UserMenu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import StoreDashboard from '@/components/store/StoreDashboard';
import { MenuControl } from '@/components/store/MenuControl';
import { StoreSettings } from '@/components/store/StoreSettings';
import { PrinterSettings } from '@/components/store/PrinterSettings';
import { StoreAnalyticsDashboard } from '@/components/store/StoreAnalyticsDashboard';
import { PromoManager } from '@/components/store/PromoManager';
import { InventoryControl } from '@/components/store/InventoryControl';
import { StoreHoursManager } from '@/components/store/StoreHoursManager';
import AutoAcceptRules from '@/components/store/AutoAcceptRules';
import StoreExternalOrderIngest from '@/components/store/StoreExternalOrderIngest';
import StoreWalletCard from '@/components/store/StoreWalletCard';
import StoreOrderPnl from '@/components/store/StoreOrderPnl';
import StoreOrderHistory from '@/components/store/StoreOrderHistory';
import { StoreOpennessToggle } from '@/components/store/StoreOpennessToggle';
import { StoreDayClose } from '@/components/store/StoreDayClose';
import { isStoreOpenNow } from '@/lib/store-hours';
import { orderMoney, formatEuro } from '@/lib/money';
import { StoreSupportButton } from '@/components/store/StoreSupportButton';
import { OwnerStoresPortal } from '@/components/store/OwnerStoresPortal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StoreCallPanel } from '@/components/store/StoreCallPanel';
import { StoreNewsPanel } from '@/components/store/StoreNewsPanel';
import { StoreDriverIdPanel } from '@/components/store/StoreDriverIdPanel';
import { Switch } from '@/components/ui/switch';
import { useStoreOrders } from '@/hooks/useOrders';
import { useStore } from '@/hooks/useStore';
import { requestNotificationPermission, installAudioUnlock, unlockAudio, startStoreKeepAlive, setStoreAlertsAllowed } from '@/lib/notifications';
import { showOsNotification } from '@/lib/push-notifications';
import { toast } from 'sonner';
import AnnouncementsBanner from '@/components/AnnouncementsBanner';
import { StorePwaInstallBanner } from '@/components/store/StorePwaInstallBanner';
import { tryRestorePrinter } from '@/lib/printer-devices';
import { enableStoreWebPush, getStoreWebPushState } from '@/lib/web-push';

type ViewMode = 'portal' | 'manage' | 'create';

export default function StoreApp() {
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied',
  );

  /** Re-read the real OS/browser permission (native check included) — state goes stale otherwise. */
  const syncNotifPermission = useCallback(async () => {
    try {
      const { Capacitor } = await import('@capacitor/core');
      if (Capacitor.isNativePlatform()) {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        const cur = await LocalNotifications.checkPermissions().catch(() => null);
        if (cur) {
          setNotifPermission(cur.display === 'granted' ? 'granted' : cur.display === 'denied' ? 'denied' : 'default');
          return;
        }
      }
    } catch { /* web fallback below */ }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPermission(Notification.permission);
    }
  }, []);

  // Keep this browser's push subscription saved/fresh while the store page is used,
  // so new-order pushes reach the owner with the page closed.
  useEffect(() => {
    void getStoreWebPushState().catch(() => {});
  }, []);

  // Keep the bell in sync when the user grants/blocks from browser settings and comes back.
  useEffect(() => {
    void syncNotifPermission();
    const onVis = () => { if (document.visibilityState === 'visible') void syncNotifPermission(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
    };
  }, [syncNotifPermission]);

  const handleEnableNotifications = async () => {
    // This tap is a user gesture — unlock alert audio at the same time.
    unlockAudio();
    const granted = await requestNotificationPermission();
    if (granted) {
      setNotifPermission('granted');
      // Browser push: new-order alerts even when this page/tab is closed.
      try {
        await enableStoreWebPush();
      } catch (e) {
        console.warn('web push subscribe failed', e);
      }
      toast.success('Ειδοποιήσεις ενεργές');
      // Proof it works — real OS notification, not just a toast.
      void showOsNotification({
        title: 'Ειδοποιήσεις ενεργές',
        body: 'Θα λαμβάνεις ήχο + ειδοποίηση για νέες κλήσεις / παραγγελίες.',
        tag: 'store-notif-test',
        vibrate: true,
      });
    } else {
      // Re-read so 'denied' (blocked in browser settings — tapping again
      // won't prompt) vs 'default' (dismissed — can tap again) stays accurate.
      await syncNotifPermission();
      toast.error('Μπλοκαρίστηκαν — επίτρεψέ τες από το λουκέτο στη γραμμή διεύθυνσης (Site settings → Notifications → Allow) και ξαναπάτα.');
    }
  };

  // Unlock alert audio on first interaction, then keep the tab alive in background.
  useEffect(() => {
    installAudioUnlock();
    const arm = () => startStoreKeepAlive();
    window.addEventListener('pointerdown', arm, { passive: true });
    window.addEventListener('keydown', arm);
    return () => {
      window.removeEventListener('pointerdown', arm);
      window.removeEventListener('keydown', arm);
    };
  }, []);

  // Best-effort reconnection of a previously granted USB printer on app load,
  // so auto-print works even if the settings tab was never opened.
  useEffect(() => {
    void tryRestorePrinter();
  }, []);

  const {
    store, stores, selectedStoreId, selectStore, loading: storeLoading, createStore, updateStore,
  } = useStore();
  // Ghost branding (N). Call-only UI only when not platform fulfilment.
  const isNStore = store?.store_role === 'N';
  const isCallOnlyGhost = isNStore && (store as { fulfilment_mode?: string } | null)?.fulfilment_mode !== 'platform';

  // Must be declared before any effect/memo that reads `orders`
  const { orders, loading: ordersLoading, updateStatus, pendingIds } = useStoreOrders(
    store?.id ?? null,
    { suppressSound: false },
  );

  // Closed / outside hours → no order chime or OS notification
  useEffect(() => {
    if (!store) {
      setStoreAlertsAllowed(false);
      return;
    }
    const compute = () =>
      store.is_active !== false &&
      isStoreOpenNow(
        store.opening_hours,
        store.holiday_dates,
        store.status_override,
        new Date(),
        (store as { pause_until?: string | null }).pause_until,
      );
    setStoreAlertsAllowed(compute());
    const id = window.setInterval(() => setStoreAlertsAllowed(compute()), 30_000);
    return () => window.clearInterval(id);
  }, [
    store?.id,
    store?.is_active,
    store?.status_override,
    store?.opening_hours,
    store?.holiday_dates,
    (store as { pause_until?: string | null } | null)?.pause_until,
  ]);

  useEffect(() => {
    setLastUpdated(Date.now());
  }, [orders]);

  const todayStats = useMemo(() => {
    const list = orders ?? [];
    const pending = list.filter((o) => o.status === 'placed').length;
    const active = list.filter((o) => ['accepted', 'preparing'].includes(o.status)).length;
    const ready = list.filter((o) => o.status === 'ready').length;
    const revenue = list
      .filter((o) => !['cancelled', 'rejected'].includes(String(o.status)))
      .reduce((s, o) => s + orderMoney(o).total, 0);
    return { pending, active, ready, total: list.length, revenue };
  }, [orders]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isNStore && store?.name) {
      document.title = `${store.name} · Ghost Store`;
    } else if (store?.name) {
      document.title = `${store.name} · Fresh2GO Store`;
    } else {
      document.title = isNStore ? 'Ghost Store' : 'Fresh2GO Store';
    }
    setPwaManifest(isNStore ? 'ghost-store' : 'store');
  }, [isNStore, store?.name]);

  const prevPendingRef = useRef(0);
  useEffect(() => {
    const n = (orders ?? []).filter((o) => o.status === 'placed').length;
    if (n > prevPendingRef.current && prevPendingRef.current >= 0) {
      try { navigator.vibrate?.(200); } catch { /* ignore */ }
    }
    prevPendingRef.current = n;
  }, [orders]);


  // Kitchen shortcut: A = accept oldest pending order
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target && (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      if (e.key === 'a' || e.key === 'A') {
        const pending = (orders ?? [])
          .filter((o) => o.status === 'placed')
          .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        const first = pending[0];
        if (!first) return;
        e.preventDefault();
        void updateStatus(first.id, 'accepted');
      }
      if (e.key === 'f' || e.key === 'F') {
        if (e.shiftKey) {
          e.preventDefault();
          setKitchenFocus((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [orders, updateStatus]);
  const [newStore, setNewStore] = useState({ name: '', address: '', phone: '' });
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<ViewMode>('portal');
  const [online, setOnline] = useState(() => typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [kitchenFocus, setKitchenFocus] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(() => Date.now());

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (
        t &&
        ['orders', 'external', 'menu', 'inventory', 'hours', 'analytics', 'promos', 'automation', 'settings', 'pnl', 'history'].includes(t)
      ) {
        return t;
      }
    } catch {}
    return 'orders';
  });

  useEffect(() => {
    if (storeLoading) return;
    if (selectedStoreId && stores.some((s) => s.id === selectedStoreId)) {
      setView('manage');
    } else if (stores.length === 0) {
      setView('create');
    } else {
      setView('portal');
    }
  }, [storeLoading, stores, selectedStoreId]);

  const handleCreate = async () => {
    if (!newStore.name.trim()) return;
    setCreating(true);
    const created = await createStore(newStore);
    setCreating(false);
    if (created) {
      setNewStore({ name: '', address: '', phone: '' });
      setView('manage');
    }
  };

  const openStore = (id: string) => {
    selectStore(id);
    setView('manage');
  };

  const backToPortal = () => {
    setView('portal');
  };

  const loading = storeLoading || ordersLoading;
  const placedCount = orders.filter((o) => o.status === 'placed').length;
  const tabsListRef = useRef<HTMLDivElement>(null);

  /** Bell doubles as the new-orders indicator: tap jumps to orders.
   *  If OS notifications aren't enabled yet, the same tap enables them. */
  const handleBellTap = async () => {
    if (notifPermission !== 'granted') {
      await handleEnableNotifications();
      return;
    }
    if (!isNStore) {
      setActiveTab('orders');
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
    }
  };

  if (storeLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 glass-strong border-b border-border/40">
        <div className={`mx-auto px-4 h-14 flex items-center justify-between gap-2 ${view === 'manage' && !isNStore ? 'max-w-none' : 'container max-w-5xl'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            {view === 'manage' && (
              <Button size="icon" variant="ghost" className="shrink-0" onClick={backToPortal} title="Όλα τα καταστήματα">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            {isNStore ? (
              <img src="/brand/ghost-store-64.png" alt="Ghost Store" className="h-10 w-10 rounded-xl shrink-0 object-cover ring-1 ring-violet-500/40" />
            ) : (
              <Logo size={34} className="shrink-0" />
            )}
            <div className="min-w-0 leading-tight">
              {view === 'manage' && (
                isNStore ? (
                  <p className="font-heading font-extrabold text-[13px] leading-none tracking-tight text-violet-600">
                    Ghost Store
                    <span className={`ml-2 inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold ${online ? 'bg-emerald-500/15 text-emerald-700' : 'bg-destructive/15 text-destructive'}`}>
                      {online ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </p>
                ) : (
                  <p className="font-heading font-extrabold text-[13px] leading-none tracking-tight text-foreground">
                    Fresh<span className="text-[#FF6B00]">2</span><span className="text-[#F4A125]">GO</span>
                    <span className="ml-1 rounded bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold text-primary">.GR</span>
                  </p>
                )
              )}
              <p className="font-heading font-bold text-foreground truncate leading-tight">
                {view === 'portal'
                  ? 'Τα καταστήματά μου'
                  : view === 'create'
                    ? 'Νέο κατάστημα'
                    : store?.name ?? 'Κατάστημα'}
                {view === 'manage' && placedCount > 0 && ` · ${placedCount} νέες`}
              </p>
              {view === 'manage' && store && (
                <p className={`text-[10px] font-bold uppercase tracking-wider ${isNStore ? 'text-violet-600' : 'text-primary'}`}>
                  {isNStore ? 'Κλήση οδηγού' : 'Partner · πλήρες κατάστημα'}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {view === 'manage' && (
              <Button
                size="icon"
                variant="outline"
                className="relative shrink-0"
                onClick={handleBellTap}
                title={notifPermission !== 'granted' ? 'Πάτα για ενεργοποίηση ειδοποιήσεων' : placedCount > 0 ? `${placedCount} νέες παραγγελίες — πάτα για προβολή` : 'Ειδοποιήσεις'}
                aria-label="Ειδοποιήσεις"
              >
                <Bell className="h-4 w-4" />
                {placedCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 h-5 min-w-5 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                    {placedCount > 99 ? '99+' : placedCount}
                  </span>
                )}
                {notifPermission !== 'granted' && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 border-2 border-background" />
                )}
              </Button>
            )}
            {view === 'manage' && store && <StoreSupportButton storeId={store.id} />}
            {(view === 'portal' || view === 'manage') && (
              <Button size="sm" variant="outline" className="font-heading gap-1.5" onClick={() => setView('create')} title="Νέο κατάστημα">
                <Plus className="h-4 w-4" /> Νέο
              </Button>
            )}
            <UserMenu />
          </div>
        </div>
      </header>

      <div className={`mx-auto py-4 ${view === 'manage' && !isNStore ? 'max-w-none px-0' : 'container max-w-5xl px-4'}`}>
        <StorePwaInstallBanner ghostMode={!!isNStore} />

        {view === 'create' ? (
          <div className="max-w-lg mx-auto py-4">
            <Card>
              <CardContent className="p-6 space-y-4">
                <div className="space-y-2">
                  <Label className="font-heading">Όνομα</Label>
                  <Input
                    value={newStore.name}
                    onChange={(e) => setNewStore((s) => ({ ...s, name: e.target.value }))}
                    placeholder="π.χ. Pizza Napoli"
                    className="font-heading"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="font-heading">Διεύθυνση</Label>
                  <Input
                    value={newStore.address}
                    onChange={(e) => setNewStore((s) => ({ ...s, address: e.target.value }))}
                    placeholder="Οδός, αριθμός, πόλη"
                    className="font-heading"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="font-heading">Τηλέφωνο</Label>
                  <Input
                    value={newStore.phone}
                    onChange={(e) => setNewStore((s) => ({ ...s, phone: e.target.value }))}
                    placeholder="69xxxxxxxx"
                    className="font-heading"
                  />
                </div>
                <Button
                  className="w-full font-heading"
                  onClick={handleCreate}
                  disabled={creating || !newStore.name.trim()}
                >
                  {creating ? 'Δημιουργία...' : 'Δημιουργία Καταστήματος'}
                </Button>
                {stores.length > 0 && (
                  <Button variant="ghost" className="w-full font-heading" onClick={backToPortal}>
                    Πίσω
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>
        ) : view === 'portal' ? (
          <OwnerStoresPortal
            stores={stores}
            onSelect={openStore}
            onCreateClick={() => setView('create')}
          />
        ) : !store ? (
          <div className="text-center py-16">
            <p className="text-muted-foreground font-heading mb-3">Δεν βρέθηκε κατάστημα</p>
            <Button onClick={backToPortal}>Πίσω στο portal</Button>
          </div>
        ) : (
          <div className={`${!isNStore ? 'md:flex md:gap-0 md:items-start' : 'md:grid md:grid-cols-[240px_minmax(0,1fr)] md:gap-4 md:items-start'} space-y-4 lg:space-y-0`}>
            {!isNStore && (
              <aside className="hidden md:flex flex-col w-[240px] md:w-[260px] shrink-0 sticky top-14 self-start max-h-[calc(100vh-3.5rem)] overflow-y-auto border-r border-border bg-card/95 backdrop-blur-sm">
                <div className="px-4 pt-4 pb-3 border-b border-border">
                  <div className="flex items-center gap-2.5 mb-1">
                    <Logo className="h-8 w-8 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-heading font-extrabold text-foreground truncate leading-tight">
                        {store.name || 'Κατάστημα'}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                        {store.address || 'Fresh2GO Partner'}
                      </p>
                    </div>
                  </div>
                </div>
                <nav className="flex-1 px-2 py-3 space-y-0.5">
                  <p className="px-2 mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Παραγγελίες</p>
                  {[
                    { id: 'orders', label: 'Live παραγγελίες', icon: ClipboardList, badge: placedCount },
                    { id: 'external', label: 'Εξωτερικές / Custom', icon: PackagePlus },
                    { id: 'history', label: 'Ιστορικό', icon: History },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-heading transition-colors ${
                          active
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'text-foreground/80 hover:bg-muted'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="flex-1 text-left truncate">{item.label}</span>
                        {item.badge ? (
                          <Badge className={`h-5 min-w-5 px-1 text-[10px] ${active ? 'bg-primary-foreground text-primary' : ''}`}>
                            {item.badge}
                          </Badge>
                        ) : null}
                      </button>
                    );
                  })}
                  <p className="px-2 mt-3 mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Κατάστημα</p>
                  {[
                    { id: 'menu', label: 'Κατάλογος', icon: UtensilsCrossed },
                    { id: 'inventory', label: 'Απόθεμα', icon: Package },
                    { id: 'hours', label: 'Ωράριο', icon: Clock },
                    { id: 'promos', label: 'Προσφορές', icon: Tag },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-heading transition-colors ${
                          active
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'text-foreground/80 hover:bg-muted'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="flex-1 text-left truncate">{item.label}</span>
                      </button>
                    );
                  })}
                  <p className="px-2 mt-3 mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Απόδοση</p>
                  {[
                    { id: 'analytics', label: 'Στατιστικά', icon: BarChart3 },
                    { id: 'pnl', label: 'Κέρδη', icon: Wallet },
                    { id: 'automation', label: 'Αυτοματισμοί', icon: Zap },
                    { id: 'settings', label: 'Ρυθμίσεις', icon: Settings },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-heading transition-colors ${
                          active
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'text-foreground/80 hover:bg-muted'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="flex-1 text-left truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
                <div className="p-3 border-t border-border">
                  <StoreNewsPanel />
                </div>
              </aside>
            )}
            {isNStore && (
              <aside className="order-2 lg:order-1 min-w-0 lg:sticky lg:top-16">
                <StoreNewsPanel />
                {store && <div className="mt-3"><div className={isNStore ? "rounded-xl ring-2 ring-violet-500/40 p-1 mb-3" : ""}>
            <StoreDriverIdPanel storeId={store.id} storeName={store.name} />
            </div></div>}
              </aside>
            )}
            <div className={`${!isNStore ? 'flex-1 min-w-0 px-3 md:px-5 md:py-1' : 'order-1 md:order-2 min-w-0'}`}>
              {isCallOnlyGhost ? (
                <div className="py-6 max-w-lg mx-auto space-y-4">
            <AnnouncementsBanner audience="store_owners" />
            <div className="flex items-center justify-between rounded-2xl border border-violet-500/30 bg-card px-4 py-3 shadow-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <img src="/brand/ghost-store-128.png" alt="Ghost Store" className="h-12 w-12 rounded-xl shrink-0 object-cover ring-2 ring-violet-500/30" />
                <div className="min-w-0">
                  <p className="text-sm font-heading font-semibold text-foreground flex items-center gap-2">
                    Ghost Store
                    <span className="text-[10px] font-normal text-violet-600 bg-violet-500/10 px-1.5 py-0.5 rounded-full">
                      {store.is_active ? 'Ανοιχτό' : 'Κλειστό'}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {store.is_active ? 'Κάλεσε Ghost Rider — έτοιμο για κλήση' : 'Άνοιξε το κατάστημα για κλήση Ghost Rider'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant={store.is_active ? 'default' : 'secondary'}>
                  {store.is_active ? 'OPEN' : 'CLOSED'}
                </Badge>
                <Switch
                  checked={!!store.is_active}
                  onCheckedChange={(checked) => updateStore({ is_active: checked }, store.id)}
                  aria-label="Ανοιχτό / Κλειστό καταστήματος"
                />
              </div>
            </div>
            {notifPermission !== 'granted' && (
              <div className="flex items-center gap-3 p-4 rounded-2xl bg-info/10 border border-info/25">
                <Bell className="h-6 w-6 text-info shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-heading font-semibold text-foreground">Ειδοποιήσεις κλήσης</p>
                  <p className="text-xs text-muted-foreground">
                    Ενεργοποίησε για ήχο όταν ο οδηγός αποδεχτεί
                  </p>
                </div>
                <Button size="sm" onClick={handleEnableNotifications} className="gradient-primary text-primary-foreground font-heading shrink-0">
                  Ενεργοποίηση
                </Button>
              </div>
            )}
            <div className={isNStore ? 'sticky top-14 z-20 -mx-1 px-1 pb-2 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80' : ''}>
              <StoreCallPanel storeId={store.id} storeName={store.name} disabled={!store.is_active} />
            </div>
            <p className="text-center text-xs text-muted-foreground px-4">
              Κράτα την οθόνη ανοιχτή ή εγκατέστησε την εφαρμογή για πιο αξιόπιστες ειδοποιήσεις.
            </p>
                </div>
              ) : (
                <>
            {notifPermission !== 'granted' && (
              <div className="mb-4 flex items-center gap-3 p-3 rounded-xl bg-info/10 border border-info/20">
                <Bell className="h-5 w-5 text-info shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-heading font-semibold text-foreground">Ειδοποιήσεις</p>
                  <p className="text-xs text-muted-foreground">Ενεργοποίησε για νέες παραγγελίες</p>
                </div>
                <Button size="sm" onClick={handleEnableNotifications} className="gradient-primary text-primary-foreground font-heading">
                  Ενεργοποίηση
                </Button>
              </div>
            )}
            <AnnouncementsBanner audience="store_owners" />
            <StoreOpennessToggle
              scheduleOpen={isStoreOpenNow(store.opening_hours, store.holiday_dates, null)}
              statusOverride={store.status_override}
              openingHours={store.opening_hours}
              holidayDates={store.holiday_dates}
              isActive={store.is_active}
              onChange={(override) => updateStore({ status_override: override }, store.id)}
            />
            <StoreDayClose
              storeId={store.id}
              onCloseStore={() => updateStore({ status_override: 'closed' }, store.id)}
            />
            <div className="mb-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => updateStore({ pause_until: new Date(Date.now() + 15 * 60 * 1000).toISOString() } as any, store.id)}>
                Παύση 15λ
              </Button>
              <Button size="sm" variant="outline" onClick={() => updateStore({ pause_until: new Date(Date.now() + 30 * 60 * 1000).toISOString() } as any, store.id)}>
                Παύση 30λ
              </Button>
              <Button size="sm" variant="outline" onClick={() => updateStore({ pause_until: new Date(Date.now() + 60 * 60 * 1000).toISOString() } as any, store.id)}>
                Παύση 60λ
              </Button>
              <Button size="sm" variant="ghost" onClick={() => updateStore({ pause_until: null } as any, store.id)}>
                Τέλος παύσης
              </Button>
            </div>
            <Button
              onClick={() => setActiveTab('external')}
              className="w-full mb-4 h-12 gradient-primary text-primary-foreground font-heading gap-2 sm:hidden"
            >
              <PackagePlus className="h-4 w-4" />
              Νέα Custom Order (eFood / Wolt / Box)
            </Button>
            <div className="hidden md:flex items-center justify-between mb-3 pt-1">
              <h1 className="text-xl font-heading font-bold text-foreground tracking-tight">
                {activeTab === 'orders' ? 'Live παραγγελίες' :
                 activeTab === 'external' ? 'Εξωτερικές παραγγελίες' :
                 activeTab === 'history' ? 'Ιστορικό παραγγελιών' :
                 activeTab === 'menu' ? 'Κατάλογος' :
                 activeTab === 'inventory' ? 'Απόθεμα' :
                 activeTab === 'hours' ? 'Ωράριο' :
                 activeTab === 'analytics' ? 'Στατιστικά' :
                 activeTab === 'promos' ? 'Προσφορές' :
                 activeTab === 'automation' ? 'Αυτοματισμοί' :
                 activeTab === 'pnl' ? 'Κέρδη' :
                 activeTab === 'settings' ? 'Ρυθμίσεις' : 'Κατάστημα'}
              </h1>
            </div>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList ref={tabsListRef} className={`w-full h-auto gap-1 flex overflow-x-auto sm:flex-wrap scrollbar-thin rounded-xl border border-border bg-muted/40 p-1 md:hidden ${activeTab === 'orders' ? 'mb-2' : 'mb-4'}`}>
                <TabsTrigger value="orders" className="flex-1 min-w-[90px] font-heading rounded-lg relative">
                  <ClipboardList className="h-4 w-4 mr-1.5" />
                  Παραγγελίες
                  {placedCount > 0 && (
                    <Badge className="ml-1.5 h-5 min-w-5 px-1 text-[10px]">{placedCount}</Badge>
                  )}
                
                  {todayStats.pending > 0 && (
                    <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                      {todayStats.pending}
                    </span>
                  )}</TabsTrigger>
                <TabsTrigger value="external" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <PackagePlus className="h-4 w-4 mr-1.5" />
                  External
                </TabsTrigger>
                <TabsTrigger value="history" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <History className="h-4 w-4 mr-1.5" />
                  Ιστορικό
                </TabsTrigger>
                <TabsTrigger value="menu" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <UtensilsCrossed className="h-4 w-4 mr-1.5" />
                  Μενού
                </TabsTrigger>
                {!isNStore && (
                <TabsTrigger value="inventory" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <Package className="h-4 w-4 mr-1.5" />
                  Απόθεμα
                </TabsTrigger>
                )}
                <TabsTrigger value="hours" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <Clock className="h-4 w-4 mr-1.5" />
                  Ώρες
                </TabsTrigger>
                {!isNStore && (
                <TabsTrigger value="analytics" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <BarChart3 className="h-4 w-4 mr-1.5" />
                  Stats
                </TabsTrigger>
                )}
                {!isNStore && (
                <TabsTrigger value="promos" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <Tag className="h-4 w-4 mr-1.5" />
                  Προσφορές
                </TabsTrigger>
                )}
                {!isNStore && (
                <TabsTrigger value="automation" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <Zap className="h-4 w-4 mr-1.5" />
                  Auto
                </TabsTrigger>
                )}
                {!isNStore && (
                <TabsTrigger value="pnl" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <ReceiptText className="h-4 w-4 mr-1.5" />
                  Κέρδη
                </TabsTrigger>
                )}
                <TabsTrigger value="settings" className="flex-1 min-w-[90px] font-heading rounded-lg">
                  <Settings className="h-4 w-4 mr-1.5" />
                  Ρυθμίσεις
                </TabsTrigger>
              </TabsList>

              
            
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-[11px] text-muted-foreground font-heading">
                Ενημέρωση: {new Date(lastUpdated).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                <span className="mx-1.5">·</span>
                <span className="text-muted-foreground/80">A = αποδοχή · Shift+F = κουζίνα</span>
              </p>
              <Button
                type="button"
                size="sm"
                variant={kitchenFocus ? 'default' : 'outline'}
                className="h-8 text-xs font-heading"
                onClick={() => setKitchenFocus((v) => !v)}
              >
                {kitchenFocus ? 'Έξοδος κουζίνας' : 'Λειτουργία κουζίνας'}
              </Button>
            </div>
{!online && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-heading font-semibold text-destructive mb-2">
                Χωρίς σύνδεση — οι παραγγελίες μπορεί να μην ενημερώνονται.
              </div>
            )}
            <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3 ${isNStore ? 'md:grid-cols-3' : ''}`}>
              <div className={`rounded-xl border px-3 py-2 text-center ${isNStore ? 'border-violet-500/30 bg-violet-500/5' : 'border-border bg-card'}`}>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Νέες</p>
                <p className="text-lg font-extrabold tabular-nums text-foreground">{todayStats.pending}</p>
              </div>
              <div className={`rounded-xl border px-3 py-2 text-center ${isNStore ? 'border-violet-500/30 bg-violet-500/5' : 'border-border bg-card'}`}>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Σε εξέλιξη</p>
                <p className="text-lg font-extrabold tabular-nums text-foreground">{todayStats.active}</p>
              </div>
              <div className={`rounded-xl border px-3 py-2 text-center ${isNStore ? 'border-violet-500/30 bg-violet-500/5' : 'border-border bg-card'}`}>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Έτοιμες</p>
                <p className="text-lg font-extrabold tabular-nums text-foreground">{todayStats.ready}</p>
              </div>
              <div className={`rounded-xl border px-3 py-2 text-center ${isNStore ? 'border-violet-500/30 bg-violet-500/5' : 'border-border bg-card'}`}>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Τζίρος (live)</p>
                <p className="text-lg font-extrabold tabular-nums text-foreground">{formatEuro(todayStats.revenue)}</p>
              </div>
            </div>
<TabsContent value="orders">
                {loading ? (
                  <div className="text-center py-16">
                    <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                    <p className="text-muted-foreground font-heading">Φόρτωση παραγγελιών...</p>
                  </div>
                ) : (
                  <StoreDashboard
                    storeId={store.id}
                    storeName={store.name}
                    orders={orders}
                    onStatusUpdate={updateStatus}
                    pendingIds={pendingIds}
                  />
                )}
              </TabsContent>

              <TabsContent value="external">
                <StoreExternalOrderIngest storeId={store.id} />
              </TabsContent>
              <TabsContent value="history">
                <StoreOrderHistory storeId={store.id} />
              </TabsContent>
              <TabsContent value="menu">
                {/* AI menu import disabled */}
                <MenuControl storeId={store.id} />
              </TabsContent>
              <TabsContent value="inventory">
                <InventoryControl storeId={store.id} />
              </TabsContent>
              <TabsContent value="hours">
                <StoreHoursManager storeId={store.id} />
              </TabsContent>
              <TabsContent value="analytics">
                <StoreAnalyticsDashboard storeId={store.id} />
              </TabsContent>
              <TabsContent value="promos">
                <PromoManager storeId={store.id} />
              </TabsContent>
              <TabsContent value="automation">
                <AutoAcceptRules storeId={store.id} />
              </TabsContent>
              <TabsContent value="pnl">
                <StoreOrderPnl storeId={store.id} />
              </TabsContent>
              <TabsContent value="settings" className="space-y-4">
                <StoreWalletCard storeId={store.id} />
                <StoreSettings storeId={store.id} />
                <PrinterSettings storeName={store.name} storeId={store.id} />
              </TabsContent>
              </Tabs>
          </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
