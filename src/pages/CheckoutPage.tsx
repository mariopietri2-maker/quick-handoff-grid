import { isInviteCode, pendingInvite, redeemInvite } from '@/hooks/useCustomerReferral';
import { useState, useEffect, useCallback, Suspense, lazy, useRef} from 'react';
import { customerHomePath } from '@/lib/customer-home';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Minus, Plus, Trash2, MapPin, ShoppingBag, Tag, CheckCircle2, X, Star, Banknote, CreditCard } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { OftenOrderedWith } from '@/components/customer/OftenOrderedWith';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCart } from '@/hooks/useCart';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { POINTS_CODE, pointsDiscount, pointsText, usePointsWallet } from '@/lib/points-wallet';
import { toast } from 'sonner';
import { SavedAddresses } from '@/components/SavedAddresses';
import ScheduledDeliveryPicker from '@/components/customer/ScheduledDeliveryPicker';
import { PaymentTestModeBanner } from '@/components/PaymentTestModeBanner';
import { isPaymentsConfigured, setPaymentsPublishableKey } from '@/lib/stripe';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SEO } from '@/components/SEO';
import { customerAccentStyle } from '@/lib/customer-theme';
import { useCustomerAppConfig } from '@/hooks/useCustomerAppConfig';
import { useMapboxToken } from '@/hooks/useMapboxToken';
import { isWithinIoanninaServiceArea, OUT_OF_ZONE_MESSAGE } from '@/lib/geo-defaults';
import { isStoreOpenNow } from '@/lib/store-hours';
import { mapboxDrivingKmWithCache } from '@/lib/addressCache';
import { getWonDeal } from '@/lib/customer-games';
import { flyerCode, forgetFlyerCode, hasUsedCode } from '@/lib/flyer-code';
import { displayGroupName, shortGroupName } from '@/components/customer/ModifierSheet';

const AddressAutocomplete = lazy(() =>
  import('@/components/AddressAutocomplete').then((m) => ({ default: m.AddressAutocomplete })),
);
const OrderCheckout = lazy(() =>
  import('@/components/OrderCheckout').then((m) => ({ default: m.OrderCheckout })),
);

interface AppliedPromo {
  id: string;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  free_delivery?: boolean;
}

export default function CheckoutPage() {
  const wallet = usePointsWallet();
  const navigate = useNavigate();
  const { items, storeId, storeName, total, updateQuantity, clearCart } = useCart();
  const cfg = useCustomerAppConfig();
  const { user, loading: authLoading } = useAuth();
  const { token: mapboxToken } = useMapboxToken();
  const [address, setAddress] = useState('');
  const [deliveryCoords, setDeliveryCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [storeCenter, setStoreCenter] = useState<[number, number] | null>(null);

  const [cardPaymentsAllowed, setCardPaymentsAllowed] = useState(true);
  /** Fresh2GO driver fleet (platform_settings.delivery_enabled). */
  const [deliveryEnabled, setDeliveryEnabled] = useState(true);
  /** Store delivers with its own courier (stores.fulfilment_mode = 'store'). */
  const [storeDelivers, setStoreDelivers] = useState(false);
  /** Store lets customers collect the order (stores.pickup_enabled). */
  const [pickupAllowed, setPickupAllowed] = useState(false);
  const [fulfilment, setFulfilment] = useState<'delivery' | 'pickup'>('delivery');
  const isPickup = pickupAllowed && fulfilment === 'pickup';
  // An address is needed whenever someone delivers — Fresh2GO or the store itself.
  const needsAddress = (deliveryEnabled || storeDelivers) && !isPickup;
  const [storeCoversDelivery, setStoreCoversDelivery] = useState(false);
  // Store's own delivery fee + free-delivery threshold (place_order applies the same rules).
  const [storeFee, setStoreFee] = useState<number | null>(null);
  const [storeInfo, setStoreInfo] = useState<{ name: string | null; address: string | null }>({ name: null, address: null });
  const [storeFreeMin, setStoreFreeMin] = useState<number | null>(null);
  const [baseDeliveryFee, setBaseDeliveryFee] = useState(0);
  const [vivaPaymentsAllowed, setVivaPaymentsAllowed] = useState(false);

  useEffect(() => {
    (supabase as any).rpc('get_platform_settings_public')
      .then(({ data }: any) => {
        const row = Array.isArray(data) ? data[0] : data;
        if (!row) return;
        if (row.platform_service_fee != null) {
          const fee = Number(row.platform_service_fee) || 0;
          setBaseDeliveryFee(fee);
          // Fee is off unless delivery is enabled and the fee is actually set.
          if (row.delivery_enabled === false || fee <= 0) {
            setDeliveryFee(0);
          } else {
            setDeliveryFee(fee);
          }
        }
        if (typeof row.card_payments_enabled === 'boolean') {
          setCardPaymentsAllowed(row.card_payments_enabled);
        }
        if (typeof (row as any).viva_payments_enabled === 'boolean') {
          setVivaPaymentsAllowed(Boolean((row as any).viva_payments_enabled));
        }
        if (row.stripe_publishable_key) {
          setPaymentsPublishableKey(row.stripe_publishable_key);
        }
        if (typeof row.delivery_enabled === 'boolean') {
          setDeliveryEnabled(row.delivery_enabled);
          // Marketplace-only mode: no delivery charge
          if (!row.delivery_enabled) setDeliveryFee(0);
        }
      });
  }, []);

  // Prefetch store coords + free-delivery flag
  useEffect(() => {
    if (!storeId) {
      setStoreCenter(null);
      setStoreCoversDelivery(false);
      setStoreDelivers(false);
      setStoreFee(null);
      setStoreFreeMin(null);
      return;
    }
    let cancelled = false;
    supabase
      .from('stores')
      .select('latitude, longitude, covers_delivery_fee, fulfilment_mode, delivery_fee, delivery_free_min, pickup_enabled, name, address' as any)
      .eq('id', storeId)
      .maybeSingle()
      .then(({ data: raw }) => {
        const data = raw as any;
        if (cancelled || !data) return;
        setStoreDelivers(data.fulfilment_mode === 'store');
        setPickupAllowed(data.pickup_enabled !== false);
        setStoreInfo({ name: data.name ?? null, address: data.address ?? null });
        if (data.latitude != null && data.longitude != null) {
          setStoreCenter([Number(data.longitude), Number(data.latitude)]);
        }
        const covers = !!(data as any).covers_delivery_fee;
        setStoreCoversDelivery(covers);
        if (covers) setDeliveryFee(0);
        setStoreFee(data.delivery_fee != null ? Math.max(0, Number(data.delivery_fee) || 0) : null);
        setStoreFreeMin(data.delivery_free_min != null ? Number(data.delivery_free_min) || 0 : null);
      });
    return () => { cancelled = true; };
  }, [storeId]);

  // Prefill address — first try the customer's saved default address,
  // otherwise fall back to whatever they typed on the home page (stored
  // locally as `customer_delivery_address`).
  useEffect(() => {
    // Local fallback runs immediately so the field is never empty when
    // the customer already set an address on home.
    try {
      const local = localStorage.getItem('customer_delivery_address');
      if (local && !address) setAddress(local);
      const coordsRaw = localStorage.getItem('customer_delivery_coords');
      if (coordsRaw && !deliveryCoords) {
        const parsed = JSON.parse(coordsRaw);
        if (parsed?.lat && parsed?.lon) setDeliveryCoords({ lat: parsed.lat, lon: parsed.lon });
      }
    } catch {}

    if (!user) return;
    supabase
      .from('saved_addresses')
      .select('address, latitude, longitude')
      .eq('user_id', user.id)
      .eq('is_default', true)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setAddress((data as any).address);
          if ((data as any).latitude && (data as any).longitude) {
            setDeliveryCoords({ lat: (data as any).latitude, lon: (data as any).longitude });
          }
        }
      });
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const [notes, setNotes] = useState('');
  const [doorbell, setDoorbell] = useState('');
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [promoCode, setPromoCode] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);
  const [roulettePromo, setRoulettePromo] = useState<AppliedPromo | null>(null);
  const cardEnabled = cardPaymentsAllowed && isPaymentsConfigured();
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cash' | 'viva'>(() => {
    const saved = localStorage.getItem('last_payment_method');
    return saved === 'card' || saved === 'viva' || saved === 'cash' ? saved : 'cash';
  });
  useEffect(() => {
    try { localStorage.setItem('last_payment_method', paymentMethod); } catch {}
  }, [paymentMethod]);
    const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (cardEnabled) {
      setPaymentMethod((prev) => (prev === 'cash' ? 'card' : prev));
    } else {
      setPaymentMethod('cash');
    }
  }, [cardEnabled]);

  // Tip defaults to 0 — customers opt in explicitly.
  const [tipOption, setTipOption] = useState<number | 'custom'>(0);
  const [customTip, setCustomTip] = useState('');

  const promoDiscountAmount = (promo: AppliedPromo | null, base: number) => {
    if (!promo || base <= 0) return 0;
    if (promo.code === POINTS_CODE) return pointsDiscount(wallet, base);
    if (promo.discount_type === 'percentage') {
      return Math.min(base, base * (promo.discount_value / 100));
    }
    return Math.min(base, promo.discount_value);
  };
  // Stack roulette + coupon (order: percentage-like first from roulette, then fixed coupon)
  const rouletteDisc = promoDiscountAmount(roulettePromo, total);
  const afterRoulette = Math.max(0, total - rouletteDisc);
  const couponDisc = promoDiscountAmount(appliedPromo, afterRoulette);
  const discount = rouletteDisc + couponDisc;
  const subtotalAfterDiscount = Math.max(0, total - discount);
  // Same order as place_order: promo free delivery → store covers → store fee
  // (free at/above its threshold) → platform fee (0 while Fresh2GO delivery is off).
  const effectiveDeliveryFee =
    isPickup ? 0 : (roulettePromo as any)?.free_delivery || (appliedPromo as any)?.free_delivery || storeCoversDelivery
      ? 0
      : storeFee != null
        ? (storeFreeMin != null && storeFreeMin > 0 && total >= storeFreeMin ? 0 : storeFee)
        : deliveryFee;

  const tipAmount = paymentMethod !== 'card'
    ? 0
    : tipOption === 'custom'
      ? Math.max(0, parseFloat(customTip) || 0)
      : tipOption === 0.5
        ? 0.5
        : subtotalAfterDiscount * (tipOption / 100);

  const grandTotal = subtotalAfterDiscount + effectiveDeliveryFee + tipAmount;
  // Soft upsell only when customer still pays delivery (store does not cover it)
  const freeDeliveryThreshold = storeCoversDelivery || storeFee == null ? 0 : (storeFreeMin ?? 0);
  const freeDeliveryHint =
    !storeCoversDelivery &&
    effectiveDeliveryFee > 0 &&
    freeDeliveryThreshold > 0 &&
    total < freeDeliveryThreshold
      ? Math.max(0, freeDeliveryThreshold - total)
      : 0;


  // VAT (ΦΠΑ) breakdown — Greek restaurant food is 13%, the delivery service
  // is 24%. Prices are inclusive (Greek consumer law). The split is display-only
  // and must stay in sync with aade_platform_config / the Stripe line items.
  const FOOD_VAT_RATE = 0.13;
  const DELIVERY_VAT_RATE = 0.24;
  // Tip is excluded from VAT (paid directly to driver)
  const foodNet = subtotalAfterDiscount / (1 + FOOD_VAT_RATE);
  const deliveryNet = effectiveDeliveryFee / (1 + DELIVERY_VAT_RATE);
  const netAmount = foodNet + deliveryNet;
  const vatAmount = subtotalAfterDiscount - foodNet + (effectiveDeliveryFee - deliveryNet);

  const applyPromoCode = useCallback(
    async (code: string) => {
      let trimmed = code.trim();
      if (!trimmed) return;
      if (isInviteCode(trimmed) && !user) {
        toast.error('Συνδέσου πρώτα για να βάλεις κωδικό φίλου');
        return;
      }
      setPromoLoading(true);

      // A friend's code turns into the customer's own €3 code.
      if (isInviteCode(trimmed)) {
        const friend = await redeemInvite(trimmed);
        if (!friend.code) {
          toast.error(friend.error || 'Ο κωδικός φίλου δεν έγινε δεκτός');
          setPromoLoading(false);
          return;
        }
        trimmed = friend.code;
        setPromoCode(trimmed);
      }

      const { data, error } = await supabase
        .from('promo_codes')
        .select('*')
        .ilike('code', trimmed)
        .eq('is_active', true)
        .maybeSingle();

      if (error || !data) {
        toast.error('Μη έγκυρος κωδικός προσφοράς');
        setPromoLoading(false);
        return;
      }

      if (data.expires_at && new Date(data.expires_at) < new Date()) {
        toast.error('Αυτός ο κωδικός έχει λήξει');
        setPromoLoading(false);
        return;
      }

      if (data.max_uses !== null && data.current_uses >= data.max_uses) {
        toast.error('Αυτός ο κωδικός έχει εξαντληθεί');
        setPromoLoading(false);
        return;
      }

      if (total < Number(data.min_order_amount)) {
        toast.error(`Ελάχιστη παραγγελία ${Number(data.min_order_amount).toFixed(2)}€`);
        setPromoLoading(false);
        return;
      }

      if (data.store_id && data.store_id !== storeId) {
        toast.error('Αυτός ο κωδικός δεν ισχύει για αυτό το εστιατόριο');
        setPromoLoading(false);
        return;
      }

      setAppliedPromo({
        id: data.id,
        code: data.code,
        discount_type: data.discount_type as 'percentage' | 'fixed',
        discount_value: Number(data.discount_value),
        free_delivery: !!(data as any).free_delivery,
      });
      toast.success('Ο κωδικός εφαρμόστηκε! 🎉');
      setPromoLoading(false);
    },
    [total, storeId, user],
  );

  const handleApplyPromo = () => applyPromoCode(promoCode);

  // Points: one switch, no code. Off again when the basket gets too small.
  const pointsOn = appliedPromo?.code === POINTS_CODE;
  const pointsReady = pointsDiscount(wallet, total) > 0;
  const togglePoints = (on: boolean) =>
    setAppliedPromo(on ? { id: POINTS_CODE, code: POINTS_CODE, discount_type: 'fixed', discount_value: wallet?.balance ?? 0 } : null);
  useEffect(() => {
    if (pointsOn && wallet && !pointsReady) setAppliedPromo(null);
  }, [pointsOn, pointsReady, wallet]);

  // The code from a store flyer goes in by itself, but only if this customer can
  // still use it: the server refuses an order with a code used before.
  const flyerTried = useRef(false);
  useEffect(() => {
    const code = flyerCode();
    if (!code || authLoading || total <= 0 || appliedPromo || flyerTried.current || getWonDeal()?.code) return;
    flyerTried.current = true;
    (async () => {
      if (user) {
        const { data, error } = await supabase
          .from('orders')
          .select('promo_code, status')
          .eq('customer_id', user.id)
          .not('promo_code', 'is', null);
        if (error) { setPromoCode(code); return; }
        if (hasUsedCode(code, data ?? [])) { forgetFlyerCode(); return; }
      }
      void applyPromoCode(code);
    })();
  }, [user, authLoading, total, appliedPromo, applyPromoCode]);

  // The €3 from a friend goes in by itself once the food reaches its minimum,
  // also when the customer came from an invite link. Only once: taking it out is respected.
  const friendTried = useRef(false);
  const [friendGift, setFriendGift] = useState<{ code: string; min: number } | null>(null);
  useEffect(() => {
    if (!user) { setFriendGift(null); return; }
    let alive = true;
    (async () => {
      const pending = pendingInvite();
      if (isInviteCode(pending)) await redeemInvite(pending);
      const { data } = await (supabase as any).rpc('get_my_invite');
      if (alive && data?.unused_code) setFriendGift({ code: data.unused_code, min: Number(data.min_order ?? 10) });
    })();
    return () => { alive = false; };
  }, [user]);
  useEffect(() => {
    if (!friendGift || friendTried.current || appliedPromo || flyerCode() || getWonDeal()?.code || total < friendGift.min) return;
    // Offers and the free drink take no code (same rule as place_order).
    if (items.some((i) => i.modifiers?.some((m) => m.groupName.startsWith('Δώρο αναψυκτικό')))) return;
    let alive = true;
    (async () => {
      const { data, error } = await supabase.from('menu_items').select('category').in('id', items.map((i) => i.menuItemId));
      if (!alive || error || friendTried.current || (data ?? []).some((m) => (m.category ?? '').trim().startsWith('!'))) return;
      friendTried.current = true;
      void applyPromoCode(friendGift.code);
    })();
    return () => { alive = false; };
  }, [friendGift, appliedPromo, total, items, applyPromoCode]);

  // Load roulette prize into its own slot so loyalty coupons are not overwritten
  useEffect(() => {
    if (total <= 0 || roulettePromo) return;
    const deal = getWonDeal();
    if (!deal?.code) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('promo_codes')
        .select('*')
        .ilike('code', deal.code)
        .eq('is_active', true)
        .maybeSingle();
      if (cancelled || error || !data) return;
      if (data.expires_at && new Date(data.expires_at) < new Date()) return;
      if (data.max_uses !== null && data.current_uses >= data.max_uses) return;
      setRoulettePromo({
        code: data.code,
        id: data.id,
        discount_type: data.discount_type as 'percentage' | 'fixed',
        discount_value: Number(data.discount_value),
        free_delivery: !!(data as any).free_delivery,
      } as AppliedPromo);
    })();
    return () => { cancelled = true; };
  }, [total, storeId, roulettePromo]);

  const removePromo = () => {
    forgetFlyerCode();
    setAppliedPromo(null);
    setPromoCode('');
  };

  // One order per tap. The lock is always released: a failed try (no address yet,
  // out of area, below the minimum) must not leave the button dead.
  const handlePlaceOrder = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
      await placeOrder();
    } finally {
      submittingRef.current = false;
    }
  };

  const placeOrder = async () => {
    if (!user) {
      toast.error('Παρακαλώ συνδεθείτε για να κάνετε παραγγελία');
      navigate('/auth?next=/checkout');
      return;
    }
    if (!address.trim() && needsAddress) {
      toast.error('Παρακαλώ εισάγετε διεύθυνση παράδοσης');
      return;
    }
    if (needsAddress && (!deliveryCoords?.lat || !deliveryCoords?.lon)) {
      toast.error('Επίλεξε διεύθυνση από τη λίστα ή σημείωσέ την στον χάρτη.');
      return;
    }
    if (needsAddress && !isWithinIoanninaServiceArea(deliveryCoords.lat, deliveryCoords.lon)) {
      toast.error(OUT_OF_ZONE_MESSAGE);
      return;
    }
    if (!storeId || items.length === 0) return;

    try {
      const { data: storeRow } = await supabase
        .from('stores')
        .select('opening_hours, holiday_dates, is_active, status_override, min_order_amount')
        .eq('id', storeId)
        .maybeSingle();
      const storeMin = Number((storeRow as any)?.min_order_amount ?? 5);
      if (storeRow && storeMin > 0 && total < storeMin) {
        toast.error(`Ελάχιστη παραγγελία ${storeMin.toFixed(2)}€`);
        setSubmitting(false);
        return;
      }
      if (storeRow && (storeRow as any).is_active === false) {

        toast.error('Το κατάστημα δεν δέχεται παραγγελίες αυτή τη στιγμή');
        return;
      }
      if (storeRow && !isStoreOpenNow(
        (storeRow as any).opening_hours,
        (storeRow as any).holiday_dates,
        (storeRow as any).status_override,
      )) {
        toast.error('Το κατάστημα είναι κλειστό — δοκίμασε όταν ανοίξει');
        return;
      }
    } catch {
      /* non-fatal */
    }

    setSubmitting(true);
    try {
      // Compute driving distance via Mapbox if we have both store + delivery coords
      let distanceKm: number | null = null;
      try {
        const storeLng = storeCenter?.[0];
        const storeLat = storeCenter?.[1];
        if (
          !isPickup &&
          storeLat != null && storeLng != null &&
          deliveryCoords?.lat && deliveryCoords?.lon
        ) {
          // Same-address guard: block when within ~30m of the store
          const toRad = (d: number) => (d * Math.PI) / 180;
          const dLat = toRad(deliveryCoords.lat - storeLat);
          const dLon = toRad(deliveryCoords.lon - storeLng);
          const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(storeLat)) * Math.cos(toRad(deliveryCoords.lat)) * Math.sin(dLon / 2) ** 2;
          const meters = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          if (meters < 30) {
            toast.error('Η διεύθυνση παράδοσης ταυτίζεται με το κατάστημα. Διάλεξε διαφορετική.');
            setSubmitting(false);
            return;
          }
          // No hard km limit — city-wide soft launch.
          const token = mapboxToken || (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined);
          // Use cached address to reduce Mapbox API calls
          distanceKm = await mapboxDrivingKmWithCache(
            { latitude: storeLat, longitude: storeLng },
            address,
            { latitude: deliveryCoords.lat, longitude: deliveryCoords.lon },
            token,
            supabase,
          );
        }
      } catch {
        // non-fatal: continue without distance
      }

      // Server-side place_order: recomputes totals from authoritative menu prices.
      // One line per dish, "name: group: option · group: option" (same as the Android app). Receipts
      // print each choice under its dish, with the pizza it belongs to.
      const modNotes = items
        .filter((i) => i.modifiers && i.modifiers.length > 0)
        .map((i) => `${i.baseName ?? i.name}: ${i.modifiers!.map((m) => `${displayGroupName(m.groupName)}: ${m.optionName}`).join(' · ')}`);
      const mergedNotes = [doorbell.trim() ? `ΚΟΥΔΟΥΝΙ: ${doorbell.trim()}` : '', notes?.trim(), ...modNotes]
        .filter(Boolean)
        .join('\n') || null;

      const { data: orderId, error: orderError } = await (supabase as any).rpc('place_order', {
        p_store_id: storeId,
        p_items: items.map(i => ({
          menu_item_id: i.menuItemId,
          quantity: i.quantity,
          modifiers: (i.modifiers ?? []).map((m) => ({
            group_name: m.groupName,
            option_name: m.optionName,
          })),
        })),
        p_delivery_address: isPickup ? `Παραλαβή · ${storeInfo.name ?? 'κατάστημα'}` : address,
        p_delivery_latitude: isPickup ? null : deliveryCoords?.lat ?? null,
        p_delivery_longitude: isPickup ? null : deliveryCoords?.lon ?? null,
        p_fulfilment: isPickup ? 'pickup' : 'delivery',
        p_payment_method: paymentMethod,
        p_tip_amount: tipAmount,
        p_delivery_fee: effectiveDeliveryFee,
        p_notes: mergedNotes,
        p_scheduled_for: scheduledFor,
        p_distance_km: isPickup ? null : distanceKm,
        p_promo_code: [roulettePromo?.code, appliedPromo?.code].filter(Boolean).join('|') || null,
      });

      if (orderError || !orderId) {
        const raw = String(orderError?.message ?? '');
        if (raw.toLowerCase().includes('store is closed')) {
          throw new Error('Το κατάστημα είναι κλειστό — δοκίμασε όταν ανοίξει');
        }
        throw orderError || new Error('Αποτυχία δημιουργίας παραγγελίας');
      }
      const order = { id: orderId as string };
      if (appliedPromo) forgetFlyerCode();

      // Remember this delivery address for next time + shared geocode cache.
      void import('@/lib/geocode').then(({ rememberMyDeliveryAddress }) =>
        rememberMyDeliveryAddress(address, deliveryCoords?.lat, deliveryCoords?.lon),
      );

      if (paymentMethod === 'card') {
        clearCart();
        setPendingOrderId(order.id);
      } else if (paymentMethod === 'viva') {
        clearCart();
        const origin = window.location.origin;
        const { data: viva, error: vivaErr } = await supabase.functions.invoke('create-viva-checkout', {
          body: {
            orderId: order.id,
            successUrl: `${origin}/order-tracking/${order.id}?paid=1`,
            failureUrl: `${origin}/checkout?viva=failed`,
          },
        });
        if (vivaErr || !(viva as any)?.checkoutUrl) {
          throw vivaErr || new Error((viva as any)?.error || 'Αποτυχία Viva Wallet');
        }
        window.location.assign((viva as any).checkoutUrl as string);
      } else {
        clearCart();
        toast.success('Η παραγγελία καταχωρήθηκε! 🎉');
        navigate(`/order-tracking/${order.id}`, { replace: true });
      }
    } catch (error: any) {
      toast.error(error.message || 'Αποτυχία υποβολής παραγγελίας');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="customer-shell customer-scroll min-h-[100dvh] max-h-[100dvh] overflow-y-auto overscroll-contain c-page" style={customerAccentStyle(cfg.branding.accent_hsl, cfg.branding.accent_dark_hsl)}>
        <SEO
          title="Καλάθι αγορών — Fresh2GO.GR"
          description="Δείτε τα προϊόντα στο καλάθι σας και ολοκληρώστε την παραγγελία φαγητού στο Fresh2GO.GR."
          path="/checkout"
          noindex
        />
        <header className="bg-card border-b border-border px-4 py-3 flex items-center gap-3 sticky top-0 z-50">
          <button onClick={() => navigate(customerHomePath())} aria-label="Επιστροφή στα εστιατόρια" className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
            <ArrowLeft className="h-5 w-5 text-foreground" />
          </button>
          <h1 className="font-heading font-bold text-lg text-foreground">Το Καλάθι σας</h1>
        </header>
        <div className="text-center py-16 px-4">
          <ShoppingBag className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
          <p className="font-heading text-xl text-foreground">Το καλάθι σας είναι άδειο</p>
          <p className="text-sm text-muted-foreground mt-1">Περιηγηθείτε σε εστιατόρια και προσθέστε προϊόντα</p>
          <Button onClick={() => navigate(customerHomePath())} className="mt-6 bg-[hsl(var(--c-text))] text-[hsl(var(--c-bg))] font-heading">
            Περιήγηση Εστιατορίων
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="customer-shell customer-scroll min-h-[100dvh] max-h-[100dvh] overflow-y-auto overscroll-contain c-page pb-[calc(8rem+var(--app-safe-bottom))]" style={customerAccentStyle(cfg.branding.accent_hsl, cfg.branding.accent_dark_hsl)}>
      <SEO
        title="Ολοκλήρωση παραγγελίας — Fresh2GO.GR"
        description="Ολοκληρώστε την παραγγελία σας με ασφαλή πληρωμή και γρήγορη παράδοση στην πόρτα σας."
        path="/checkout"
        noindex
      />
      <PaymentTestModeBanner />
      <header className="bg-card/85 backdrop-blur-xl border-b border-border px-4 py-3 flex items-center gap-3 sticky top-0 z-50">
        <button onClick={() => navigate(-1)} aria-label="Επιστροφή στην προηγούμενη οθόνη" className="h-10 w-10 rounded-full bg-muted flex items-center justify-center active:scale-95 transition-transform">
          <ArrowLeft className="h-5 w-5 text-foreground" />
        </button>
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.14em] font-extrabold text-muted-foreground leading-none">Checkout</p>
          <h1 className="font-heading font-extrabold text-[17px] text-foreground leading-tight truncate">{storeName}</h1>
        </div>
        <div className="ml-auto bg-[hsl(var(--c-accent-soft))] text-[hsl(var(--c-accent-dark))] rounded-full px-3 py-1.5 text-xs font-extrabold tabular-nums">
          {grandTotal.toFixed(2)}€
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Cart Items */}
        <Card className="rounded-3xl border-border/60 shadow-[0_4px_18px_-8px_hsl(0_0%_0%/0.10)]">
          <CardContent className="p-4 space-y-3">
            <h2 className="font-heading font-semibold text-foreground">Τα Προϊόντα σας</h2>
            {items.map(item => (
              <div key={item.lineKey ?? item.menuItemId} className="flex items-center justify-between gap-2 py-2 border-b border-border last:border-0">
                <div className="flex-1 min-w-0">
                  <p className="font-heading text-sm text-foreground line-clamp-2">
                    {item.modifiers?.length ? item.baseName ?? item.name : item.name}
                  </p>
                  {item.modifiers && item.modifiers.length > 0 && (
                    <p className="text-[12px] leading-snug text-muted-foreground">
                      {item.modifiers.map((m) => `${shortGroupName(m.groupName)}: ${m.optionName}`).join(' · ')}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">{item.price.toFixed(2)}€ το τεμάχιο</p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    onClick={() => updateQuantity(item.menuItemId, item.quantity - 1, item.lineKey)}
                    className="h-8 w-8 rounded-full bg-muted flex items-center justify-center"
                    aria-label="Μείωση"
                  >
                    {item.quantity === 1 ? <Trash2 className="h-3.5 w-3.5 text-destructive" /> : <Minus className="h-3.5 w-3.5 text-foreground" />}
                  </button>
                  <span className="font-heading font-bold text-sm w-5 text-center text-foreground tabular-nums">{item.quantity}</span>
                  <button
                    onClick={() => updateQuantity(item.menuItemId, item.quantity + 1, item.lineKey)}
                    className="h-8 w-8 rounded-full bg-[hsl(var(--c-text))] flex items-center justify-center"
                    aria-label="Αύξηση"
                  >
                    <Plus className="h-3.5 w-3.5 text-[hsl(var(--c-bg))]" />
                  </button>
                  <span className="font-heading font-semibold text-sm text-foreground w-14 text-right tabular-nums">
                    {(item.price * item.quantity).toFixed(2)}€
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {storeId && storeName && (
          <div className="px-0">
            <OftenOrderedWith
              storeId={storeId}
              storeName={storeName}
              cartMenuItemIds={items.map((i) => i.menuItemId)}
              storeOpen={true}
            />
          </div>
        )}

        {freeDeliveryHint > 0 && (
          <div className="rounded-2xl border border-primary/25 bg-primary/10 px-3.5 py-2.5 text-[12px] font-heading">
            <p className="font-bold text-foreground">
              Ακόμα {freeDeliveryHint.toFixed(2)}€ για δωρεάν παράδοση*
            </p>
            <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.min(100, (total / freeDeliveryThreshold) * 100)}%` }}
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">
              {storeCoversDelivery
                ? 'Το κατάστημα καλύπτει την παράδοση'
                : 'Ενδεικτικό · η τελική χρέωση φαίνεται στο σύνολο'}
            </p>
          </div>
        )}


        {pickupAllowed && (
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
            {(['delivery', 'pickup'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFulfilment(m)}
                className={`rounded-xl py-2.5 text-sm font-heading font-bold transition-all ${
                  fulfilment === m ? 'bg-background text-foreground shadow ring-1 ring-primary' : 'text-muted-foreground'
                }`}
              >
                {m === 'delivery' ? '🛵 Παράδοση' : '🛍️ Παραλαβή · χωρίς κόστος'}
              </button>
            ))}
          </div>
        )}
        {isPickup && (
          <Card className="rounded-3xl border-border/60">
            <CardContent className="p-4 space-y-1">
              <p className="font-heading font-semibold text-foreground">Παραλαβή από {storeInfo.name ?? 'το κατάστημα'}</p>
              {storeInfo.address && <p className="text-sm text-primary">{storeInfo.address}</p>}
              <p className="text-xs text-muted-foreground">Θα σε ειδοποιήσουμε μόλις είναι έτοιμη. Πες το όνομά σου στο κατάστημα.</p>
            </CardContent>
          </Card>
        )}

        {/* Delivery Address — shown when Fresh2GO or the store itself delivers */}
        {needsAddress && (
        <Card className="rounded-3xl border-border/60 shadow-[0_4px_18px_-8px_hsl(0_0%_0%/0.10)]">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-primary" />
              <h2 className="font-heading font-semibold text-foreground">Διεύθυνση Παράδοσης</h2>
            </div>
            <Suspense fallback={<div className="h-12 rounded-lg bg-muted animate-pulse" />}>
              <AddressAutocomplete
                value={address}
                onChange={(addr, lat, lon) => {
                  setAddress(addr);
                  if (lat != null && lon != null) setDeliveryCoords({ lat, lon });
                  else if (!addr) setDeliveryCoords(null);
                }}
                initialCenter={storeCenter ?? undefined}
              />
            </Suspense>
            <SavedAddresses
              currentAddress={address}
              currentLat={deliveryCoords?.lat}
              currentLon={deliveryCoords?.lon}
              onSelect={(addr, lat, lon) => {
                setAddress(addr);
                setDeliveryCoords(lat && lon ? { lat, lon } : null);
              }}
            />
          </CardContent>
        </Card>
        )}

        <ScheduledDeliveryPicker value={scheduledFor} onChange={setScheduledFor} />


        <Card className="rounded-3xl border-border/60 shadow-[0_4px_18px_-8px_hsl(0_0%_0%/0.10)]">
          <CardContent className="p-4 space-y-2">
            <Label className="font-heading">Κουδούνι</Label>
            <input
              value={doorbell}
              onChange={(e) => setDoorbell(e.target.value)}
              maxLength={80}
              placeholder="Όνομα στο κουδούνι"
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
            />
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border/60 shadow-[0_4px_18px_-8px_hsl(0_0%_0%/0.10)]">
          <CardContent className="p-4 space-y-2">
            <Label className="font-heading">Σημειώσεις Παραγγελίας (προαιρετικά)</Label>
            <Textarea
              placeholder="Ειδικές οδηγίες..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              maxLength={500}
              rows={2}
            />
          </CardContent>
        </Card>

        {/* Tip Selection */}
        <Card className="rounded-3xl border-border/60 shadow-[0_4px_18px_-8px_hsl(0_0%_0%/0.10)]">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-lg">💰</span>
              <h2 className="font-heading font-semibold text-foreground">Φιλοδώρημα οδηγού</h2>
            </div>
            {paymentMethod !== 'card' && (
              <p className="text-xs text-muted-foreground">Φιλοδώρημα μόνο με κάρτα.</p>
            )}
            {paymentMethod === 'card' && (
            <div className="grid grid-cols-5 gap-2">
              {[0.5, 10, 15, 20, 'custom' as const].map(opt => {
                const isSelected = tipOption === opt;
                return (
                  <button
                    key={String(opt)}
                    onClick={() => setTipOption(opt as any)}
                    className={`py-2.5 rounded-xl text-sm font-heading font-semibold transition-all ${
                      isSelected
                        ? 'bg-[hsl(var(--c-text))] text-[hsl(var(--c-bg))]'
                        : 'bg-muted text-foreground hover:bg-accent'
                    }`}
                  >
                    {opt === 'custom' ? 'Άλλο' : opt === 0.5 ? '0,50€' : `${opt}%`}
                  </button>
                );
              })}
            </div>
            )}
            {tipOption !== 'custom' && tipAmount > 0 && (
              <p className="text-sm text-muted-foreground text-center">
                {tipAmount.toFixed(2)}€ φιλοδώρημα
              </p>
            )}
            {tipOption === 'custom' && (
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-heading">€</span>
                <Input
                  type="number"
                  value={customTip}
                  onChange={e => setCustomTip(e.target.value)}
                  placeholder="0.00"
                  min="0"
                  step="0.50"
                  className="pl-7 font-heading"
                />
              </div>
            )}
            <button
              onClick={() => { setTipOption('custom'); setCustomTip('0'); }}
              className="text-xs text-muted-foreground underline underline-offset-2"
            >
              Χωρίς φιλοδώρημα
            </button>
          </CardContent>
        </Card>

        {/* Payment method */}
        <Card className="rounded-3xl border-border/60 shadow-[0_4px_18px_-8px_hsl(0_0%_0%/0.10)]">
          <CardContent className="p-4 space-y-3">
            <h2 className="font-heading font-semibold text-foreground">Τρόπος πληρωμής</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => cardEnabled && setPaymentMethod('card')}
                disabled={!cardEnabled}
                className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border-2 text-sm font-heading transition-all ${
                  paymentMethod === 'card'
                    ? 'border-[hsl(var(--c-text))] bg-[hsl(var(--c-text))] text-[hsl(var(--c-bg))] shadow-sm'
                    : 'border-border bg-card text-muted-foreground hover:border-[hsl(var(--c-text)/0.4)] hover:text-foreground'
                } ${!cardEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <CreditCard className="h-5 w-5" />
                <span>Κάρτα</span>
                <span className="text-[10px] opacity-80">Visa · Mastercard · Google Pay · Apple Pay</span>
                {!cardEnabled && (
                  <span className="text-[10px] italic opacity-80 px-1 text-center leading-tight">
                    {!cardPaymentsAllowed ? 'Ανενεργή από admin' : 'Χρειάζεται Stripe key'}
                  </span>
                )}
              </button>
                            {vivaPaymentsAllowed && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('viva')}
                  className={`flex-1 flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-heading font-semibold transition-colors ${
                    paymentMethod === 'viva'
                      ? 'border-[hsl(var(--c-text))] bg-[hsl(var(--c-text))] text-[hsl(var(--c-bg))] shadow-sm'
                      : 'border-border bg-card text-muted-foreground hover:border-[hsl(var(--c-text)/0.4)] hover:text-foreground'
                  }`}
                >
                  <CreditCard className="h-5 w-5" />
                  <span>Viva Wallet</span>
                </button>
              )}
<button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl border-2 text-sm font-heading transition-all ${
                  paymentMethod === 'cash'
                    ? 'border-[hsl(var(--c-text))] bg-[hsl(var(--c-text))] text-[hsl(var(--c-bg))] shadow-sm'
                    : 'border-border bg-card text-muted-foreground hover:border-[hsl(var(--c-text)/0.4)] hover:text-foreground'
                }`}
              >
                <Banknote className="h-5 w-5" />
                <span>Μετρητά</span>
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              {paymentMethod === 'card'
                ? 'Ασφαλής πληρωμή online (Stripe) — κάρτα, Apple Pay, Google Pay αν είναι ενεργά στο Stripe.'
                : paymentMethod === 'viva'
                ? 'Viva Wallet: κάρτα / Apple Pay / Google Pay / IRIS (ό,τι έχει ενεργοποιήσει ο λογαριασμός Viva).'
                : 'Πληρωμή με μετρητά στον διανομέα κατά την παράδοση.'}
            </p>
            {!cardEnabled && !vivaPaymentsAllowed && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                Online πληρωμές: ρύθμισε Stripe (και προαιρετικά Viva) στο Admin → Πληρωμές.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Stacked discounts notice */}
        {(roulettePromo || appliedPromo) && (
          <div className="rounded-2xl border border-primary/20 bg-primary/5 px-3 py-2 text-[12px] text-foreground">
            {roulettePromo && (
              <p>🎰 Ρουλέτα: <span className="font-semibold">{roulettePromo.code}</span>
                {' '}({roulettePromo.discount_type === 'percentage'
                  ? `${roulettePromo.discount_value}%`
                  : `€${roulettePromo.discount_value}`})
              </p>
            )}
            {appliedPromo && (
              <p>🎁 Κουπόνι: <span className="font-semibold">{appliedPromo.code}</span>
                {' '}({appliedPromo.discount_type === 'percentage'
                  ? `${appliedPromo.discount_value}%`
                  : `€${appliedPromo.discount_value}`})
              </p>
            )}
            {roulettePromo && appliedPromo && (
              <p className="text-muted-foreground mt-0.5">Συνδυάζονται στην ίδια παραγγελία</p>
            )}
          </div>
        )}

        {/* Promo Code */}
        {wallet && wallet.balance > 0 && (
          <Card className="rounded-3xl border-border/60 shadow-[0_4px_18px_-8px_hsl(0_0%_0%/0.10)]">
            <CardContent className="flex items-center gap-3 p-4">
              <Star className="h-5 w-5 text-primary" />
              <label htmlFor="use-points" className="flex-1">
                <span className="block font-heading font-semibold text-foreground">Χρήση πόντων</span>
                <span className="block text-sm text-muted-foreground">{pointsText(wallet, total)}</span>
              </label>
              <Switch id="use-points" checked={pointsOn} disabled={!pointsOn && !pointsReady} onCheckedChange={togglePoints} />
            </CardContent>
          </Card>
        )}

        <Card className={`rounded-3xl border-border/60 shadow-[0_4px_18px_-8px_hsl(0_0%_0%/0.10)] ${appliedPromo ? 'border-warning/30' : ''}`}>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-primary" />
              <h2 className="font-heading font-semibold text-foreground">Κωδικός προσφοράς ή φίλου</h2>
            </div>
            {appliedPromo && !pointsOn ? (
              <div className="flex items-center justify-between bg-warning/5 rounded-lg p-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-warning" />
                  <div>
                    <p className="font-heading font-semibold text-foreground text-sm">{appliedPromo.code}</p>
                    <p className="text-xs text-warning">
                      {appliedPromo.discount_type === 'percentage'
                        ? `${appliedPromo.discount_value}% έκπτωση`
                        : `${appliedPromo.discount_value.toFixed(2)}€ έκπτωση`}
                    </p>
                  </div>
                </div>
                <button onClick={removePromo} className="h-7 w-7 rounded-full bg-muted flex items-center justify-center">
                  <X className="h-4 w-4 text-muted-foreground" />
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Input
                  placeholder="Εισάγετε κωδικό"
                  value={promoCode}
                  onChange={e => setPromoCode(e.target.value.toUpperCase())}
                  maxLength={30}
                  className="font-mono uppercase"
                  onKeyDown={e => e.key === 'Enter' && handleApplyPromo()}
                />
                <Button
                  onClick={handleApplyPromo}
                  disabled={!promoCode.trim() || promoLoading}
                  variant="outline"
                  className="font-heading shrink-0"
                >
                  {promoLoading ? '...' : 'Εφαρμογή'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Order Summary */}
        <Card className="rounded-3xl border-border/60 shadow-[0_4px_18px_-8px_hsl(0_0%_0%/0.10)]">
          <CardContent className="p-4 space-y-2">
            <h2 className="font-heading font-semibold text-foreground">Σύνοψη Παραγγελίας</h2>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Υποσύνολο</span>
              <span className="text-foreground">{total.toFixed(2)}€</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-warning">{pointsOn ? 'Πόντοι' : 'Έκπτωση'}</span>
                <span className="text-warning">-{discount.toFixed(2)}€</span>
              </div>
            )}
            {deliveryEnabled && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Κόστος Παράδοσης</span>
                <span className="text-foreground">{effectiveDeliveryFee.toFixed(2)}€</span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Φιλοδώρημα Οδηγού</span>
              <span className="text-foreground">{tipAmount.toFixed(2)}€</span>
            </div>
            <div className="mt-2 pt-2 border-t border-dashed border-border space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Καθαρή αξία</span>
                <span className="text-muted-foreground tabular-nums">{netAmount.toFixed(2)}€</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">ΦΠΑ {(FOOD_VAT_RATE * 100).toFixed(0)}% / {(DELIVERY_VAT_RATE * 100).toFixed(0)}% (συμπεριλαμβάνεται)</span>
                <span className="text-muted-foreground tabular-nums">{vatAmount.toFixed(2)}€</span>
              </div>
            </div>
            <div className="flex justify-between font-heading font-bold pt-2 border-t border-border">
              <span className="text-foreground">Σύνολο</span>
              <span className="text-foreground">{grandTotal.toFixed(2)}€</span>
            </div>
          </CardContent>
        </Card>
      </main>

      {/* Place Order Button — clear of Android system nav / home gesture */}
      <div
        className="fixed bottom-0 left-0 right-0 px-4 pt-4 bg-background/80 backdrop-blur border-t border-border z-50"
        style={{ paddingBottom: 'max(1rem, var(--app-safe-bottom))' }}
      >
        <div className="max-w-lg mx-auto">
          <Button
            onClick={handlePlaceOrder}
            disabled={submitting || !address.trim()}
            className="w-full h-16 bg-[hsl(var(--c-text))] text-[hsl(var(--c-bg))] font-heading text-base rounded-2xl flex items-center justify-between px-6 active:scale-[0.99] transition-transform"
          >
            <span className="flex items-center gap-2">
              {paymentMethod === 'card' ? <CreditCard className="h-5 w-5" /> : <Banknote className="h-5 w-5" />}
              {submitting ? 'Υποβολή…' : paymentMethod === 'card' || paymentMethod === 'viva' ? 'Πληρωμή τώρα' : 'Υποβολή Παραγγελίας'}
            </span>
            <span className="font-extrabold text-lg tabular-nums">{grandTotal.toFixed(2)}€</span>
          </Button>
        </div>
      </div>

      {/* Embedded Stripe checkout — opens after card order is created */}
      <Dialog
        open={!!pendingOrderId}
        onOpenChange={(open) => {
          if (!open) {
            // User closed without paying. Order stays as `pending` and is
            // never dispatched; admin can clean up later. Refresh cart so
            // the user can retry.
            setPendingOrderId(null);
            toast.info('Η πληρωμή ακυρώθηκε. Δοκιμάστε ξανά για να ολοκληρώσετε.');
          }
        }}
      >
        <DialogContent className="max-w-2xl p-0 overflow-hidden">
          <DialogHeader className="px-6 pt-5 pb-2">
            <DialogTitle className="font-heading">Ασφαλής πληρωμή — {grandTotal.toFixed(2)}€</DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 max-h-[80vh] overflow-y-auto">
            {pendingOrderId && (
              <Suspense fallback={<div className="h-40 rounded-lg bg-muted animate-pulse" />}>
                <OrderCheckout
                  orderId={pendingOrderId}
                  returnPath={`/order-tracking/${pendingOrderId}`}
                  onError={(msg) => toast.error(msg)}
                />
              </Suspense>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
