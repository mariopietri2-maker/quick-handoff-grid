import { useState, useEffect } from 'react';
import { customerHomePath } from '@/lib/customer-home';
import { useNavigate } from 'react-router-dom';
import { Package, RotateCcw } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { cartLineKey, useCart } from '@/hooks/useCart';
import { RewardsCard } from '@/components/customer/RewardsCard';
import { CustomerWalletCard } from '@/components/customer/CustomerWalletCard';
import { CustomerReferralCard } from '@/components/customer/CustomerReferralCard';
import { toast } from 'sonner';
import type { Database } from '@/integrations/supabase/types';
import { SEO } from '@/components/SEO';
import { formatOrderNumber } from '@/lib/order-number';
import { fetchMenuOptions, groupOptionsByItem } from '@/lib/menu-options';
import { rebuildOrder, type PastItem } from '@/lib/reorder';
import { isStoreOpenNow, nextOpeningLabel } from '@/lib/store-hours';

type OrderRow = Database['public']['Tables']['orders']['Row'];

const statusLabels: Record<string, { label: string; color: string }> = {
  placed: { label: 'Καταχωρήθηκε', color: 'bg-info/10 text-info border-info/30' },
  accepted: { label: 'Αποδεκτή', color: 'bg-info/10 text-info border-info/30' },
  preparing: { label: 'Ετοιμάζεται', color: 'bg-warning/10 text-warning border-warning/30' },
  ready: { label: 'Έτοιμη', color: 'bg-warning/10 text-warning border-warning/30' },
  picked_up: { label: 'Σε Μεταφορά', color: 'bg-[hsl(var(--c-accent-soft))] text-[hsl(var(--c-accent-dark))] border-[hsl(var(--c-accent))]/30' },
  delivered: { label: 'Παραδόθηκε', color: 'bg-warning/10 text-warning border-warning/30' },
  cancelled: { label: 'Ακυρωμένη', color: 'bg-destructive/10 text-destructive border-destructive/30' },
};

export default function MyOrdersPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { replaceCart } = useCart();
  const [repeating, setRepeating] = useState<string | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  // The basket is rebuilt from today's menu, with the sizes and extras of the old order.
  const reorder = async (orderId: string, storeId: string) => {
    if (repeating) return;
    setRepeating(orderId);
    try {
      const [itemsRes, storeRes, menuRes] = await Promise.all([
        (supabase as any)
          .from('order_items')
          .select('menu_item_id, name, quantity, order_item_modifiers(group_name, option_name)')
          .eq('order_id', orderId),
        (supabase as any).from('stores_public').select('*').eq('id', storeId).maybeSingle(),
        supabase.from('menu_items').select('id, name, price').eq('store_id', storeId).eq('is_available', true).eq('is_snoozed', false),
      ]);
      const failed = itemsRes.error ?? storeRes.error ?? menuRes.error;
      if (failed) throw failed;
      const store = storeRes.data;
      if (!store || store.is_active === false) {
        toast.error('Το κατάστημα δεν είναι πια διαθέσιμο');
        return;
      }
      if (!isStoreOpenNow(store.opening_hours, store.holiday_dates, store.status_override, new Date(), store.pause_until)) {
        const opens = nextOpeningLabel(store.opening_hours);
        toast.error(`Το κατάστημα είναι κλειστό${opens ? ` · ${opens}` : ''}`);
        return;
      }
      const past: PastItem[] = (itemsRes.data ?? []).map((i: any) => ({
        menu_item_id: i.menu_item_id,
        name: String(i.name ?? ''),
        quantity: Number(i.quantity) || 1,
        options: i.order_item_modifiers ?? [],
      }));
      const menu = (menuRes.data ?? []).map((m) => ({ ...m, price: Number(m.price) }));
      const options = groupOptionsByItem(await fetchMenuOptions(menu.map((m) => m.id)));
      const { lines, picks, missing, changed } = rebuildOrder(past, menu, options);
      if (!lines.length && !picks.length) {
        toast.error('Τα προϊόντα αυτής της παραγγελίας δεν υπάρχουν πια στο μενού');
        return;
      }
      replaceCart(store.id, store.name, lines.map((l) => {
        const modifiers = l.options.map((o) => ({ groupName: o.group_name, optionName: o.option_name, priceDelta: o.price_delta }));
        return {
          menuItemId: l.item.id,
          name: modifiers.length ? `${l.item.name} (${modifiers.map((m) => m.optionName).join(', ')})` : l.item.name,
          baseName: l.item.name,
          price: l.item.price + modifiers.reduce((sum, m) => sum + m.priceDelta, 0),
          quantity: l.quantity,
          modifiers,
          lineKey: cartLineKey(l.item.id, modifiers),
        };
      }));
      if (missing.length) toast(`Δεν υπάρχει πια στο μενού: ${missing.join(', ')}`, { duration: 5000 });
      if (changed.length) toast(`Άλλαξαν οι επιλογές, έλεγξέ τες: ${changed.join(', ')}`, { duration: 5000 });
      if (picks.length) {
        toast(`Διάλεξε ξανά για: ${picks.map((p) => p.item.name).join(', ')}`, { duration: 5000 });
        navigate(`/restaurant/${store.id}?pick=${picks.map((p) => p.item.id).join(',')}`);
        return;
      }
      navigate('/checkout');
    } catch (e) {
      console.warn('reorder', e);
      toast.error('Δεν φόρτωσε η παραγγελία. Έλεγξε τη σύνδεση και δοκίμασε ξανά.');
    } finally {
      setRepeating(null);
    }
  };

  useEffect(() => {
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    supabase
      .from('orders')
      .select('*')
      .eq('customer_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (cancelled) return;
        setOrders(data ?? []);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [user]);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('el-GR', {
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    });
  };

  return (
    <div className="customer-shell min-h-full c-page pb-4">
      <SEO
        title="Οι παραγγελίες μου — Fresh2GO.GR"
        description="Δείτε το ιστορικό παραγγελιών σας, παρακολουθήστε ενεργές αποστολές και επαναλάβετε αγαπημένες παραγγελίες."
        path="/orders"
        noindex
      />
      <header
        className="c-header border-b px-4 py-4 sticky top-0 z-40"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <h1 className="font-heading font-extrabold text-[22px] c-ink tracking-tight">
          Παραγγελίες
        </h1>
      </header>

      <main className="max-w-2xl mx-auto p-4 space-y-4">
        <RewardsCard />
        <CustomerWalletCard />
        <CustomerReferralCard />
        {loading ? (
          <div className="text-center py-16">
            <div className="h-8 w-8 border-4 border-[hsl(var(--c-accent))] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          </div>
        ) : !user ? (
          <div className="text-center py-16 space-y-3">
            <Package className="h-12 w-12 text-muted-foreground mx-auto" />
            <p className="font-heading text-foreground">Συνδεθείτε για τις παραγγελίες σας</p>
            <Button onClick={() => navigate('/auth?next=/orders')} className="font-heading">
              Σύνδεση
            </Button>
            <button type="button" onClick={() => navigate(customerHomePath())} className="block mx-auto text-sm text-muted-foreground underline">
              Συνέχεια χωρίς λογαριασμό
            </button>
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-16 px-6">
            <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <Package className="h-8 w-8 text-primary" />
            </div>
            <p className="font-heading font-extrabold text-lg text-foreground">Η πρώτη παραγγελία σε περιμένει</p>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-xs mx-auto">Διάλεξε κατάστημα, πρόσθεσε προϊόντα και παράδοση σε λίγα λεπτά.</p>
            <button
              type="button"
              onClick={() => navigate(customerHomePath())}
              className="mt-5 h-11 px-6 rounded-full bg-primary text-primary-foreground font-heading font-bold text-sm"
            >
              Δες καταστήματα
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map(order => {
              const status = statusLabels[order.status] ?? statusLabels.placed;
              const isActive = !['delivered', 'cancelled'].includes(order.status);
              const isDelivered = order.status === 'delivered';
              return (
                <Card
                  key={order.id}
                  className={`shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] transition-shadow ${isActive ? 'border-[hsl(var(--c-accent))]/25' : ''}`}
                >
                  <CardContent className="p-4">
                    <div onClick={() => navigate(`/order-tracking/${order.id}`)} className="cursor-pointer">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-xs font-bold text-foreground">{formatOrderNumber(order as any)}</span>
                        <Badge variant="outline" className={`text-xs font-heading ${status.color}`}>
                          {status.label}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">{formatDate(order.created_at)}</span>
                        <span className="font-heading font-bold text-foreground">{Number(order.total_amount).toFixed(2)}€</span>
                      </div>
                      {order.delivery_address && (
                        <p className="text-xs text-muted-foreground mt-1 truncate">{order.delivery_address}</p>
                      )}
                      {isActive && (
                        <p className="text-xs c-accent font-heading mt-2">Πατήστε για παρακολούθηση →</p>
                      )}
                    </div>
                    {isDelivered && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full mt-3 font-heading"
                        disabled={repeating !== null}
                        onClick={(e) => { e.stopPropagation(); void reorder(order.id, order.store_id); }}
                      >
                        <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                        Επανάληψη παραγγελίας
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
