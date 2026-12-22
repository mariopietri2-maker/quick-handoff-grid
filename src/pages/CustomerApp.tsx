import { SafeImage } from '@/components/SafeImage';
import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import {
  Search,
  MapPin,
  Clock,
  ChevronDown,
  Star,
  Utensils,
  Bike,
  Store,
  ShoppingBag,
} from 'lucide-react';
import { useCart } from '@/hooks/useCart';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate, Link, useSearchParams, Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import type { Database } from '@/integrations/supabase/types';
import PromoBannerCarousel from '@/components/PromoBannerCarousel';
import { FavoriteButton } from '@/components/customer/FavoriteButton';
import { useFavorites } from '@/hooks/useFavorites';
import { ActiveOrderTracker } from '@/components/customer/ActiveOrderTracker';
import AppSplash from '@/components/customer/AppSplash';
import OrderAgainRow from '@/components/customer/OrderAgainRow';
import { ForYouRow } from '@/components/customer/ForYouRow';
import { useStoreRatings } from '@/hooks/useStoreRatings';
import { useT } from '@/lib/i18n';
import { LanguageToggle } from '@/components/LanguageToggle';
import { useCustomerAppConfig } from '@/hooks/useCustomerAppConfig';
import { Logo } from '@/components/brand/Logo';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { SEO } from '@/components/SEO';
import { OfferRow } from '@/components/customer/OfferRow';
import type { OfferItem } from '@/components/customer/OfferCard';
import { AiHeroCarousel } from '@/components/customer/AiHeroCarousel';
import { AiSpotlightCard, AiCardStrip } from '@/components/customer/AiSpotlightCard';
import CustomerGames from '@/components/customer/CustomerGames';
import { storeMatchesCategory } from '@/lib/category-match';
import { openRealtimeChannel } from '@/lib/realtime-channel';
import { usePlatformSettings } from '@/hooks/usePlatformSettings';
import { useDeliveryEta } from '@/hooks/useDeliveryEta';
import { useStoreEtas } from '@/hooks/useStoreEtas';
import { isStoreOpenNow, nextOpeningLabel } from '@/lib/store-hours';
import { useActiveAds } from '@/hooks/useActiveAds';
import { isNativeShell } from '@/lib/pwa';
import CustomerWebTopNav from '@/components/customer/CustomerWebTopNav';

// Lazy-load the address picker: it pulls in the ~1.7MB mapbox-gl chunk, so it
// should only load when the customer actually opens the delivery address sheet.
const AddressAutocomplete = lazy(() =>
  import('@/components/AddressAutocomplete').then((m) => ({ default: m.AddressAutocomplete })),
);

type StoreRow = Database['public']['Tables']['stores']['Row'] & {
  cover_image_url?: string | null;
  tagline?: string | null;
  promo_badge?: string | null;
  highlight_color?: string | null;
  covers_delivery_fee?: boolean;
  fulfilment_mode?: 'platform' | 'store' | null;
};

function BrandName({ name }: { name: string }) {
  const lower = name.trim().toLowerCase();
  if (lower === 'fresh2go' || lower.startsWith('fresh2go')) {
    return (
      <>
        Fresh2<span style={{ color: '#F97316' }}>GO</span>
        {lower !== 'fresh2go' ? <>{name.trim().slice(7)}</> : null}
      </>
    );
  }
  return <>{name}</>;
}

function prettyStoreName(name: string | null | undefined): string {
  if (!name) return '';
  return name
    .replace(/\bpizza pan\b/gi, 'Pizza Pan')
    .replace(/\bpizza corso\b/gi, 'Pizza Corso')
    .replace(/\bsouvlaki center\b/gi, 'Souvlaki Center')
    .trim();
}

export default function CustomerApp() {
  const t = useT();
  const cfg = useCustomerAppConfig();
  // The website gets its own desktop layout; the native app keeps the phone UI.
  const isWeb = !isNativeShell();
  // Website: multi-column store grid. Native app: single phone column.
  const feedGridClass = isWeb
    ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-7'
    : 'space-y-5';
  const loadingGridClass = feedGridClass;
  // Rails: horizontal scroll on native, wrapping grid on the website.
  const railOuter = isWeb ? '' : 'overflow-x-auto no-scrollbar';
  const railInner = isWeb ? 'grid gap-4' : 'flex gap-3 px-4 pb-1 w-max';
  const railCard160 = isWeb ? 'w-full text-left' : 'w-[160px] shrink-0 text-left';
  const railCard200 = isWeb ? 'w-full text-left' : 'w-[200px] shrink-0 text-left';
  const searchInputRef = useRef<HTMLInputElement>(null);

  const CATEGORY_EMOJI: Record<string, string> = {
    πίτσες: '🍕', pizza: '🍕',
    burgers: '🍔', burger: '🍔',
    κρέπες: '🥞', crepes: '🥞',
    ζυμαρικά: '🍝', pasta: '🍝',
    σουβλάκια: '🥙', gyros: '🥙',
    σαλάτες: '🥗', salads: '🥗',
    γλυκά: '🍰', desserts: '🍰',
    ποτά: '🥤', drinks: '🥤',
    καφέδες: '☕', coffee: '☕',
    κυρίως: '🍽️', mains: '🍽️',
    combo: '🍱', ορεκτικά: '🥨', starters: '🥨',
  };

  const [stores, setStores] = useState<StoreRow[]>([]);
  const [promotedStores, setPromotedStores] = useState<StoreRow[]>([]);
  const [storeCategories, setStoreCategories] = useState<Record<string, string[]>>({});
  const [itemSearchIndex, setItemSearchIndex] = useState<Record<string, string>>({});
  const [offerItems, setOfferItems] = useState<OfferItem[]>([]);
  const [recentStoreIds, setRecentStoreIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('customer_recent_searches') || '[]');
    } catch {
      return [];
    }
  });

  const rememberSearch = (q: string) => {
    const v = q.trim().toLowerCase();
    if (!v) return;
    setRecentSearches((prev) => {
      const next = [q.trim(), ...prev.filter((x) => x.toLowerCase() !== v)].slice(0, 6);
      try {
        localStorage.setItem('customer_recent_searches', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('customer_recent_searches');
    } catch {}
  };

  useEffect(() => {
    if (!debouncedSearch) return;
    rememberSearch(debouncedSearch);
  }, [debouncedSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSearchChange = (value: string) => {
    setSearch(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setDebouncedSearch(value.trim()), 250);
  };

  const clearSearch = () => {
    setSearch('');
    setDebouncedSearch('');
    if (searchTimer.current) clearTimeout(searchTimer.current);
  };

  const isSearching = debouncedSearch.length > 0;
  const [filterOffers, setFilterOffers] = useState(false);
  const [filterTopRated, setFilterTopRated] = useState(false);
  const [filterFast, setFilterFast] = useState(false);
  const [filterOpenOnly, setFilterOpenOnly] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile, isStore } = useAuth();
  const { favorites } = useFavorites();
  const favoriteStoreIds = favorites.map((f) => f.store_id).filter(Boolean) as string[];
  const { itemCount } = useCart();
  const { settings: platformSettings } = usePlatformSettings();
  const deliveryEnabled = platformSettings.delivery_enabled;
  const baseEta = useDeliveryEta(0);
  const etaCap = platformSettings.eta_max_cap_minutes;

  const [addressOpen, setAddressOpen] = useState(false);
  const [showAddressTip, setShowAddressTip] = useState(() => {
    try {
      return !localStorage.getItem('customer_address_tip_seen') && !localStorage.getItem('customer_delivery_address');
    } catch {
      return false;
    }
  });
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      return !localStorage.getItem('customer_welcome_seen');
    } catch {
      return false;
    }
  });
  const [deliveryAddress, setDeliveryAddress] = useState<string>(() => {
    try {
      return localStorage.getItem('customer_delivery_address') || '';
    } catch {
      return '';
    }
  });
  const [pendingAddress, setPendingAddress] = useState(deliveryAddress);
  const [pendingCoords, setPendingCoords] = useState<{ lat: number; lon: number } | null>(null);

  const saveAddress = (addr: string, coords?: { lat: number; lon: number } | null) => {
    const v = addr.trim();
    setDeliveryAddress(v);
    try {
      if (v) {
        localStorage.setItem('customer_delivery_address', v);
        if (coords && coords.lat && coords.lon) {
          localStorage.setItem('customer_delivery_coords', JSON.stringify(coords));
        } else {
          localStorage.removeItem('customer_delivery_coords');
        }
      } else {
        localStorage.removeItem('customer_delivery_address');
        localStorage.removeItem('customer_delivery_coords');
      }
    } catch {
      /* ignore */
    }
    // Remember for next login + shared city cache (cuts Mapbox cost for nearby customers).
    if (v) {
      void import('@/lib/geocode').then(({ rememberMyDeliveryAddress }) =>
        rememberMyDeliveryAddress(v, coords?.lat, coords?.lon),
      );
    }
    setAddressOpen(false);
    try {
      localStorage.setItem('customer_address_tip_seen', '1');
    } catch { /* ignore */ }
    setShowAddressTip(false);
  };

  // On login: restore default saved address when this device has none yet.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const local = localStorage.getItem('customer_delivery_address');
        if (local?.trim()) return;
        const { data } = await supabase
          .from('saved_addresses')
          .select('address, latitude, longitude')
          .eq('user_id', user.id)
          .eq('is_default', true)
          .maybeSingle();
        if (cancelled || !data?.address) return;
        const coords =
          data.latitude != null && data.longitude != null
            ? { lat: Number(data.latitude), lon: Number(data.longitude) }
            : null;
        setDeliveryAddress(data.address);
        setPendingAddress(data.address);
        setPendingCoords(coords);
        try {
          localStorage.setItem('customer_delivery_address', data.address);
          if (coords) {
            localStorage.setItem('customer_delivery_coords', JSON.stringify(coords));
          }
        } catch { /* ignore */ }
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [user]);

const displayAddress = deliveryAddress
    ? deliveryAddress.length > 28
      ? deliveryAddress.slice(0, 28) + '…'
      : deliveryAddress
    : cfg.branding.city_label;

  // Browse tab → focus search; Home tab → reset filters
  useEffect(() => {
    const onBrowse = () => {
      document.getElementById('browse-categories')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(() => searchInputRef.current?.focus(), 280);
    };
    const onHome = () => {
      setSelectedCategory('all');
      setFilterOffers(false);
      setFilterTopRated(false);
      setFilterFast(false);
      setFilterOpenOnly(false);
      clearSearch();
    };
    window.addEventListener('customer:focus-browse', onBrowse);
    window.addEventListener('customer:focus-home', onHome);
    return () => {
      window.removeEventListener('customer:focus-browse', onBrowse);
      window.removeEventListener('customer:focus-home', onHome);
    };
  }, []);

  // ── Deep-link sync from URL params ──
  useEffect(() => {
    const q = searchParams.get('q');
    const cat = searchParams.get('cat');
    if (q) {
      setSearch(q);
      setDebouncedSearch(q.trim());
      if (searchTimer.current) clearTimeout(searchTimer.current);
    }
    if (cat && cat !== 'all') {
      setSelectedCategory(cat);
      window.setTimeout(() => {
        document.getElementById('browse-categories')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 350);
    }
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    let pending: ReturnType<typeof setTimeout> | null = null;
    async function load() {
      setLoadError(null);
      try {
      const nowIso = new Date().toISOString();
      const [storesRes, menuRes, promoRes, offerRes] = await Promise.all([
        (supabase as any).from('stores_public').select('*').eq('is_active', true).order('name'),
        supabase.from('menu_items').select('store_id, category, name').eq('is_available', true),
        (supabase as any)
          .from('stores_public')
          .select('*')
          .eq('is_active', true)
          .eq('promotion_status', 'active')
          .or(`promotion_ends_at.is.null,promotion_ends_at.gte.${nowIso}`)
          .order('promotion_starts_at', { ascending: false }),
        supabase
          .from('menu_items')
          .select('id, name, price, image_url, store_id')
          .eq('is_available', true)
          // Only the stores' own offers section: never dress normal items up as deals.
          .ilike('category', '%προσφορ%')
          .eq('is_snoozed', false)
          .not('image_url', 'is', null)
          .limit(40),
      ]);
      if (cancelled) return;
      const storeRows = (storesRes.data ?? []) as StoreRow[];
      setStores(storeRows);
      setPromotedStores((promoRes.data ?? []) as StoreRow[]);
      const catMap: Record<string, string[]> = {};
      (menuRes.data ?? []).forEach((item) => {
        if (!item.category) return;
        if (!catMap[item.store_id]) catMap[item.store_id] = [];
        if (!catMap[item.store_id].includes(item.category)) {
          catMap[item.store_id].push(item.category);
        }
      });
      setStoreCategories(catMap);
      const nameIndex: Record<string, string> = {};
      (menuRes.data ?? []).forEach((item: any) => {
        if (!item?.store_id || !item?.name) return;
        const prev = nameIndex[item.store_id] ?? '';
        nameIndex[item.store_id] = prev ? `${prev} ${item.name}` : String(item.name);
      });
      setItemSearchIndex(nameIndex);

      const storeMap = new Map(storeRows.map((s) => [s.id, s]));
      const offers: OfferItem[] = (offerRes.data ?? [])
        .filter((m: any) => storeMap.has(m.store_id))
        .slice(0, 20)
        .map((m: any) => {
          const s = storeMap.get(m.store_id)!;
          return {
            id: m.id,
            name: m.name,
            price: Number(m.price),
            image_url: m.image_url,
            store_id: s.id,
            store_name: s.name,
            store_image_url: (s as any).image_url ?? null,
            store_prep_buffer_minutes: (s as any).prep_buffer_minutes ?? 0,
            delivery_fee: (s as any).covers_delivery_fee ? 0 : Number((s as any).delivery_fee ?? 0) || 0,
          } satisfies OfferItem;
        });
      setOfferItems(offers);
      setLoading(false);
      } catch (e: any) {
        console.error('customer feed load', e);
        setLoadError(e?.message || 'Αποτυχία φόρτωσης');
        setLoading(false);
      }
    }
    load();

    const scheduleReload = () => {
      if (pending) return;
      pending = setTimeout(() => {
        pending = null;
        load();
      }, 800);
    };
    const channel = openRealtimeChannel('customer-stores-feed')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stores' }, scheduleReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, scheduleReload)
      .subscribe();

    return () => {
      cancelled = true;
      if (pending) clearTimeout(pending);
      supabase.removeChannel(channel);
    };
  }, [reloadTick]);

  const ratings = useStoreRatings(
    useMemo(
      () => [...stores.map((s) => s.id), ...promotedStores.map((s) => s.id)],
      [stores, promotedStores],
    ),
  );

  const promotionOffers = useMemo<OfferItem[]>(() => {
    const freeStoreIds = new Set(stores.filter((s) => (s as any).covers_delivery_fee).map((s) => s.id));
    return offerItems
      .filter((o) => !freeStoreIds.has(o.store_id))
      .slice(0, 10)
      .map((o) => ({
        ...o,
        store_rating_avg: ratings[o.store_id]?.avg,
        store_rating_count: ratings[o.store_id]?.count,
      }));
  }, [offerItems, stores, ratings]);

  const freeDeliveryStores = useMemo(
    () => stores.filter((s) => (s as any).covers_delivery_fee && isStoreOpenNow(s.opening_hours, s.holiday_dates, s.status_override, new Date(), (s as any).pause_until)),
    [stores],
  );

  const categoryOptions = useMemo(() => {
    // Curated top-level browse filters only — do NOT dump every store menu section
    // (Main, Sides, Freaking Glub, etc.) into the left sidebar / rail.
    const HIGH_LEVEL =
      /προσφορ|offer|deal|πίτσ|pizza|κρέπ|crepe|burger|σουβλ|gyro|σαλάτ|salad|γλυκ|dessert|καφέ|coffee|ποτ|drink|pasta|ζυμαρ|σουπ|soup/i;
    const BLOCK =
      /^(main|sides?|starters?|plates?|soups?|freaking|my\s|vegetarian|vegan|sandwiches?|pita$|salads?$)/i;

    const fromTiles = cfg.tiles
      .filter((tile) => tile.category && tile.category !== 'all')
      .map((tile) => tile.category);

    const fromMenu = Array.from(new Set(Object.values(storeCategories).flat()))
      .map((c) => String(c).replace(/^!+\s*/, '').trim())
      .filter((c) => {
        if (!c || BLOCK.test(c.trim())) return false;
        const key = c.toLowerCase();
        if (CATEGORY_EMOJI[key]) return true;
        return HIGH_LEVEL.test(c);
      })
      .sort((a, b) => a.localeCompare(b, 'el'));

    // Prefer tiles order, then a few high-level menu categories — cap total
    const merged: string[] = [];
    for (const c of [...fromTiles, ...fromMenu]) {
      if (!merged.some((x) => x.toLowerCase() === c.toLowerCase())) merged.push(c);
      if (merged.length >= 8) break;
    }

    return [
      { value: 'all', label: t('cat.all'), emoji: '🍽️' },
      ...merged.map((c) => ({
        value: c,
        label: cfg.tiles.find((tile) => tile.category === c)?.label ?? c.replace(/^!+\s*/, ''),
        emoji: CATEGORY_EMOJI[c.toLowerCase().replace(/^!+\s*/, '')] ?? '🍴',
      })),
    ];
  }, [storeCategories, cfg.tiles, t]);

  
  // Personalize home: boost stores the customer ordered from recently
  useEffect(() => {
    if (!user) {
      setRecentStoreIds([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from('orders')
          .select('store_id')
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false })
          .limit(30);
        if (cancelled || !data) return;
        const ids: string[] = [];
        for (const row of data) {
          const sid = (row as any).store_id as string | null;
          if (sid && !ids.includes(sid)) ids.push(sid);
          if (ids.length >= 12) break;
        }
        setRecentStoreIds(ids);
      } catch {
        /* ignore */
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const filtered = useMemo(
    () =>
      stores.filter((s) => {
        const q = debouncedSearch.toLowerCase();
        const matchesSearch =
          !q ||
          s.name.toLowerCase().includes(q) ||
          (s.address ?? '').toLowerCase().includes(q) ||
          (itemSearchIndex[s.id] ?? '').toLowerCase().includes(q);
        if (!matchesSearch) return false;
        if (selectedCategory !== 'all') {
          const cats = storeCategories[s.id] ?? [];
          if (!storeMatchesCategory(selectedCategory, cats, s.name, s.address)) return false;
        }
        if (filterOffers && !(s as any).covers_delivery_fee && (s as any).promotion_status !== 'active') {
          return false;
        }
        if (filterTopRated && (ratings[s.id]?.avg ?? 0) < 4.5) return false;
        if (filterFast && (s.prep_buffer_minutes ?? 0) > 5) return false;
        if (filterOpenOnly && !isStoreOpenNow(s.opening_hours, s.holiday_dates, s.status_override, new Date(), (s as any).pause_until)) return false;
        if (pendingCoords && s.latitude != null && s.longitude != null) {
          const toRad = (d: number) => (d * Math.PI) / 180;
          const dLat = toRad(Number(s.latitude) - pendingCoords.lat);
          const dLon = toRad(Number(s.longitude) - pendingCoords.lon);
          const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(pendingCoords.lat)) * Math.cos(toRad(Number(s.latitude))) * Math.sin(dLon / 2) ** 2;
          const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          if (km > 7) return false;
        }
        return true;
      }),
    [
      stores,
      debouncedSearch,
      selectedCategory,
      storeCategories,
      itemSearchIndex,
      filterOffers,
      filterTopRated,
      filterFast,
      filterOpenOnly,
      ratings,
      pendingCoords,
    ],
  );

  const { listAdByStore, banners: adBanners, log: logAd } = useActiveAds();
  const displayStores = useMemo(() => {
    const rank = new Map(recentStoreIds.map((id, i) => [id, i]));
    const fav = new Set(favoriteStoreIds ?? []);
    return [...filtered].sort((a, b) => {
      const openA = isStoreOpenNow(a.opening_hours, a.holiday_dates, a.status_override, new Date(), (a as any).pause_until) ? 0 : 1;
      const openB = isStoreOpenNow(b.opening_hours, b.holiday_dates, b.status_override, new Date(), (b as any).pause_until) ? 0 : 1;
      if (openA !== openB) return openA - openB;

      // Sponsored (paid first place, then the free new-store boost) — open stores still come before closed ones.
      const adRank = (id: string) => { const ad = listAdByStore.get(id); return !ad ? 2 : ad.product === 'top_list' ? 0 : 1; };
      if (adRank(a.id) !== adRank(b.id)) return adRank(a.id) - adRank(b.id);

      const fa = fav.has(a.id) ? 0 : 1;
      const fb = fav.has(b.id) ? 0 : 1;
      if (fa !== fb) return fa - fb;

      const ra = rank.has(a.id) ? rank.get(a.id)! : 999;
      const rb = rank.has(b.id) ? rank.get(b.id)! : 999;
      if (ra !== rb) return ra - rb;

      const ratingA = ratings[a.id]?.avg ?? 0;
      const ratingB = ratings[b.id]?.avg ?? 0;
      if (ratingB !== ratingA) return ratingB - ratingA;

      const etaA = (a.prep_buffer_minutes ?? 0);
      const etaB = (b.prep_buffer_minutes ?? 0);
      if (etaA !== etaB) return etaA - etaB;

      return a.name.localeCompare(b.name, 'el');
    });
  }, [filtered, recentStoreIds, ratings, favoriteStoreIds, listAdByStore]);

  // Count one view per sponsored store shown (open or closed).
  useEffect(() => {
    for (const s of displayStores) {
      const ad = listAdByStore.get(s.id);
      if (ad) logAd(ad.id, 'view');
    }
  }, [displayStores, listAdByStore, logAd]);

  const etaStores = useMemo(
    () =>
      (displayStores.length ? displayStores : stores).slice(0, 40).map((s) => ({
        id: s.id,
        prep_buffer_minutes: s.prep_buffer_minutes,
      })),
    [displayStores, stores],
  );
  const storeEtas = useStoreEtas(etaStores);


  // Store owners must not see customer shell
  if (isStore || profile?.role === 'store') {
    return <Navigate to="/store" replace />;
  }

  return (
    <div className="customer-shell c-page min-h-full relative bg-[hsl(var(--c-bg))]">
      <AppSplash />
      <SEO
        title={`Παραγγείλτε φαγητό online — ${cfg.branding.app_name}`}
        description="Ανακαλύψτε εστιατόρια κοντά σας, παραγγείλτε φαγητό online και παρακολουθήστε την παράδοση σε πραγματικό χρόνο."
        path="/order"
      />
      <h1 className="sr-only">Παραγγείλτε φαγητό online από εστιατόρια κοντά σας</h1>

      <header
        className="sticky top-0 z-40 bg-[hsl(var(--c-surface)/0.92)] backdrop-blur-md border-b border-[hsl(var(--c-border))]"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        {isWeb && <CustomerWebTopNav />}

        <div className={isWeb ? 'w-full max-w-[1400px] mx-auto px-6 pt-4 pb-4' : 'max-w-6xl mx-auto px-4 pt-3 pb-3'}>
          {cfg.branding.show_header_brand && !isWeb && (
            <div className="flex items-center gap-2.5 mb-2.5 animate-fade-in">
              <div className="h-8 w-8 shrink-0 shadow-[0_6px_16px_-8px_hsl(var(--c-accent)/0.55)]">
                <Logo size={32} />
              </div>
              <div className="min-w-0">
<div className="font-heading font-black text-[15px] c-ink tracking-tight leading-none truncate">
                    <BrandName name={cfg.branding.app_name} />
                  </div>
                {cfg.branding.tagline && (
                  <div className="text-[10px] c-soft font-bold uppercase tracking-[0.14em] mt-1 truncate">
                    {cfg.branding.tagline}
                  </div>
                )}
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 mb-3">
            <button
              type="button"
              onClick={() => {
                setPendingAddress(deliveryAddress);
                setAddressOpen(true);
              }}
              className="flex items-center gap-1.5 min-w-0 active:opacity-70 transition-opacity"
            >
              <div className="text-left min-w-0">
                <div className="text-[11px] font-semibold c-soft leading-none mb-1">
                  {t('customer.deliver_now')}
                </div>
                <div className="flex items-center gap-0.5 text-[17px] font-extrabold c-ink truncate tracking-tight">
                  <span className="truncate">{displayAddress}</span>
                  <ChevronDown className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                </div>
              </div>
            </button>
            {!isWeb && (
            <div className="flex items-center gap-2 shrink-0">
              <LanguageToggle compact />
              {itemCount > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/checkout')}
                  className="relative h-9 w-9 rounded-full c-chip flex items-center justify-center active:scale-95 transition-transform"
                  aria-label={`${t('customer.view_cart')} — ${itemCount}`}
                >
                  <ShoppingBag className="h-[18px] w-[18px] c-ink" strokeWidth={2.2} />
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums shadow-sm">
                    {itemCount > 9 ? '9+' : itemCount}
                  </span>
                </button>
              )}
              {!user ? (
                <Link
                  to="/auth"
                  className="text-[13px] font-extrabold c-ink px-3 py-2 rounded-full c-chip"
                >
                  {t('customer.login')}
                </Link>
              ) : (
                <Link
                  to="/profile"
                  aria-label="Άνοιγμα προφίλ χρήστη"
                  className="flex items-center gap-1.5 max-w-[140px] rounded-full c-chip py-1 pl-1 pr-3 min-h-9"
                >
                  <span className="h-7 w-7 shrink-0 rounded-full gradient-primary text-white flex items-center justify-center text-[12px] font-bold">
                    {(profile?.full_name || user.email || '?').slice(0, 1).toUpperCase()}
                  </span>
                  <span className="text-[13px] font-extrabold c-ink truncate">
                    {profile?.full_name || 'Χρήστης'}
                  </span>
                </Link>
              )}
            </div>
            )}
          </div>

          <div className="relative">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] c-soft"
              strokeWidth={2.4}
            />
            <Input
              ref={searchInputRef}
              placeholder={t('customer.search_placeholder')}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              onFocus={() => {
                if (window.location.hash !== '#browse') {
                  window.history.replaceState(null, '', '/order#browse');
                }
              }}
              className="pl-11 h-11 bg-[hsl(var(--c-surface-muted))] border-0 rounded-full text-[15px] font-medium placeholder:text-[hsl(var(--c-text-soft))] focus-visible:ring-2 focus-visible:ring-[hsl(var(--c-text)/0.15)] focus-visible:bg-[hsl(var(--c-surface))] focus-visible:ring-offset-0"
            />
            {search && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-[hsl(var(--c-border))] flex items-center justify-center"
                aria-label="Clear search"
              >
                <svg className="h-3.5 w-3.5 c-ink" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {recentSearches.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-2.5 pb-0.5">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] c-soft mr-0.5">
                Πρόσφατες
              </span>
              {recentSearches.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setSearch(q);
                    setDebouncedSearch(q.trim());
                    if (searchTimer.current) clearTimeout(searchTimer.current);
                    searchInputRef.current?.focus();
                  }}
                  className="px-3 h-7 rounded-full bg-[#FFF3E8] text-[#EA580C] text-[12px] font-bold active:scale-95 transition-transform"
                >
                  {q}
                </button>
              ))}
              <button
                type="button"
                onClick={clearRecentSearches}
                aria-label="Εκκαθάριση πρόσφατων αναζητήσεων"
                className="h-7 w-7 rounded-full bg-[hsl(var(--c-border))] flex items-center justify-center c-soft text-[11px] font-bold active:scale-95 transition-transform"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      </header>

      <main className={isWeb ? 'w-full max-w-[1400px] mx-auto px-6' : 'max-w-6xl mx-auto'}>
        <ActiveOrderTracker />
        {cfg.sections.show_order_again && (
          <>
            <ForYouRow />
            <OrderAgainRow />
          </>
        )}

        {/* Προσφορές — first thing customers see */}
        {!isSearching && selectedCategory === 'all' && promotionOffers.length > 0 && (
          <OfferRow
            title={t('customer.filter_offers')}
            subtitle={t('customer.recommended_sub')}
            items={promotionOffers}
            onSeeAll={() => {
              setFilterOffers(true);
              document.getElementById('nearby-stores')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}

        <div className={isWeb ? 'flex gap-8 items-start' : ''}>
        {/* Desktop category sidebar — website only */}
        {isWeb && cfg.sections.show_categories !== false && (
        <aside className="hidden lg:block w-[180px] shrink-0 sticky top-4 max-h-[calc(100vh-6rem)] overflow-y-auto no-scrollbar">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] c-soft px-3 mb-2">
            {t('customer.tab_browse')}
          </div>
          <nav className="flex flex-col gap-1" aria-label={t('customer.tab_browse')}>
            {categoryOptions.map((cat) => {
              const active = selectedCategory === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className={`flex items-center gap-3 h-9 px-2.5 rounded-lg text-left transition-colors ${
                    active
                      ? 'bg-[hsl(var(--c-accent))] text-white shadow-[0_8px_20px_-10px_hsl(var(--c-accent)/0.7)]'
                      : 'c-ink hover:bg-[hsl(var(--c-surface-muted))]'
                  }`}
                >
                  <span
                    className={`h-7 w-7 shrink-0 rounded-full flex items-center justify-center text-[13px] emoji ${
                      active ? 'bg-white/20' : 'bg-[hsl(var(--c-surface-muted))]'
                    }`}
                  >
                    {cat.emoji}
                  </span>
                  <span className={`text-[13px] leading-tight truncate ${active ? 'font-extrabold' : 'font-semibold'}`}>
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>
        )}

        <div className={isWeb ? 'flex-1 min-w-0' : ''}>
        {/* Circular category rail (Uber Eats / efood style) */}
        {cfg.sections.show_categories !== false && (
        <section id="browse-categories" className={`${isWeb ? 'pt-5' : 'pt-4'} scroll-mt-36`}>
          <div className={`flex gap-4 overflow-x-auto no-scrollbar pb-1 ${isWeb ? 'px-0' : 'px-4'}`}>
            {categoryOptions.map((cat) => {
              const active = selectedCategory === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className="shrink-0 w-[72px] flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
                >
                  <span
                    className={`h-14 w-14 rounded-full flex items-center justify-center text-2xl emoji transition-colors ${
                        active
                          ? 'c-cat-active'
                          : 'bg-[hsl(var(--c-surface-muted))]'
                      }`}
                  >
                    {cat.emoji}
                  </span>
                  <span
                    className={`text-[11px] text-center leading-tight line-clamp-2 ${
                      active ? 'font-extrabold c-ink' : 'font-semibold c-soft'
                    }`}
                  >
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        )}

        {/* One promo / hero — lean, not stacked ads */}
        {/* Uber-style hero row */}
        {!isSearching && selectedCategory === 'all' && (
          <section className="px-4 pt-5 pb-1">
            <div className="md:grid md:grid-cols-[1fr_minmax(260px,380px)] md:gap-6 md:items-center">
              <div className="py-1 md:py-4">
                <h2 className="font-heading font-black text-[28px] sm:text-[34px] md:text-[40px] c-ink tracking-tight leading-[1.05]">
                  Περίμενες φαγητό;<br className="hidden sm:block" /> Πάρε το τώρα.
                </h2>
                <p className="text-[14px] sm:text-[15px] c-soft mt-2 max-w-md font-medium">
                  Βρες κατάστημα, κουζίνα ή πιάτο κοντά σου.
                </p>
              </div>
              <div className="mt-3 md:mt-0">
                {cfg.sections.show_hero_carousel !== false && <AiHeroCarousel />}
              </div>
            </div>
          </section>
        )}
        {showWelcome && (
              <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
                <button type="button" className="absolute inset-0 bg-black/45" aria-label="Κλείσιμο"
                  onClick={() => {
                    try { localStorage.setItem('customer_welcome_seen', '1'); } catch {}
                    setShowWelcome(false);
                  }}
                />
                <div className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[hsl(var(--c-surface))] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
                  <p className="text-3xl mb-2" aria-hidden>🍊</p>
                  <h2 className="font-heading font-extrabold text-xl c-ink">Καλώς ήρθες στο Fresh2GO</h2>
                  <p className="text-sm c-soft mt-2 leading-relaxed">
                    Φρέσκα γεύματα από τα αγαπημένα σου καταστήματα στα Ιωάννινα — γρήγορα και απλά.
                  </p>
                  <ul className="mt-3 space-y-1.5 text-[13px] c-ink">
                    <li>· Βάλε διεύθυνση για ακριβή χρόνο παράδοσης</li>
                    <li>· Πρόσθεσε προϊόντα και επίλεξε επιλογές όπου υπάρχουν</li>
                    <li>· Δες σε ποιο στάδιο είναι η παραγγελία σου</li>
                  </ul>
                  <button
                    type="button"
                    className="mt-5 w-full h-12 rounded-2xl bg-primary text-primary-foreground font-heading font-extrabold"
                    onClick={() => {
                      try { localStorage.setItem('customer_welcome_seen', '1'); } catch {}
                      setShowWelcome(false);
                      if (!deliveryAddress) setAddressOpen(true);
                    }}
                  >
                    Ξεκίνα
                  </button>
                </div>
              </div>
            )}

            {showAddressTip && (
              <div className="mx-4 mb-3 rounded-2xl border border-primary/25 bg-primary/10 px-3.5 py-3 flex items-start gap-3">
                <span className="text-xl leading-none" aria-hidden>📍</span>
                <div className="flex-1 min-w-0">
                  <p className="font-heading font-extrabold text-[13px] c-ink">Βάλε τη διεύθυνσή σου</p>
                  <p className="text-[12px] c-soft mt-0.5">Για ακριβή χρόνο παράδοσης και καταστήματα κοντά σου.</p>
                  <button
                    type="button"
                    className="mt-2 text-[12px] font-heading font-bold text-primary"
                    onClick={() => setAddressOpen(true)}
                  >
                    Επιλογή διεύθυνσης
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Κλείσιμο"
                  className="text-muted-foreground text-sm px-1"
                  onClick={() => {
                    try { localStorage.setItem('customer_address_tip_seen', '1'); } catch {}
                    setShowAddressTip(false);
                  }}
                >
                  ✕
                </button>
              </div>
            )}

            <PromoBannerCarousel />

        {!isSearching && selectedCategory === 'all' && cfg.sections.show_ai_spotlight && (
          <AiSpotlightCard />
        )}

        {/* Roulette/games disabled for now
        {!isSearching && selectedCategory === 'all' && cfg.games.enabled && <CustomerGames />}
        */}

        {/* Free-delivery rail */}
        {!isSearching && selectedCategory === 'all' && freeDeliveryStores.length >= 2 && (
          <section className="pt-4">
            <div className="px-4 mb-3">
              <h2 className="font-heading font-extrabold text-[20px] c-ink tracking-tight">
                {t('customer.free_delivery')}
              </h2>
              <p className="text-[12px] c-soft mt-0.5">{t('customer.free_delivery_sub')}</p>
            </div>
            <div className={railOuter}>
              <div className={`${railInner} ${isWeb ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4' : ''}`}>
                {freeDeliveryStores.slice(0, 10).map((store) => {
                  const cover = store.cover_image_url || store.image_url;
                  const se = storeEtas[store.id];
                  const etaLow = Math.min((se?.min ?? baseEta.min + (store.prep_buffer_minutes ?? 0)), etaCap);
                  const etaHigh = Math.min((se?.max ?? baseEta.max + (store.prep_buffer_minutes ?? 0)), etaCap);
                  const rating = ratings[store.id];
                  return (
                    <button
                      key={store.id}
                      type="button"
                      onClick={() => navigate(`/restaurant/${store.id}`)}
                      className={railCard160}
                    >
                      <div className="relative h-[100px] rounded-2xl overflow-hidden mb-2 bg-[hsl(var(--c-surface-muted))] shadow-[0_10px_22px_-14px_hsl(25_39%_18%/0.25)]">
                        {cover ? (
                          <SafeImage src={cover} alt={store.name} className="w-full h-full object-cover" fallback="🍽️" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Utensils className="h-7 w-7 text-[hsl(var(--c-text-muted))]" />
                          </div>
                        )}
                        <span className="absolute bottom-2 left-2 text-[10px] font-extrabold text-orange-800 bg-orange-100/95 px-2 py-0.5 rounded-md shadow">
                          0€ {t('customer.delivery')}
                        </span>
                        <div className="absolute top-1.5 left-1.5">
                          {rating?.count > 0 ? (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-[hsl(var(--c-accent-dark))] shadow">
                              <Star className="h-2.5 w-2.5 fill-[hsl(var(--c-accent))] text-[hsl(var(--c-accent))]" />
                              {rating.avg.toFixed(1)}
                              <span className="font-bold text-[hsl(var(--c-text-muted))]">({rating.count})</span>
                            </span>
                          ) : (
                            (() => {
                              const created = store.created_at ? new Date(store.created_at).getTime() : 0;
                              const isNew = created > 0 && Date.now() - created < 30 * 24 * 60 * 60 * 1000;
                              return isNew ? (
                                <span className="inline-flex items-center rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-[hsl(var(--c-accent-dark))] shadow">
                                  Νέο
                                </span>
                              ) : null;
                            })()
                          )}
                        </div>
                      </div>
                      <div className="text-[13px] font-extrabold c-ink truncate">{prettyStoreName(store.name)}</div>
                      <div className="flex items-center gap-1 mt-0.5 text-[11px] c-soft">
                        <span>{etaLow}–{etaHigh} {t('customer.min')}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Featured stores */}
        {cfg.sections.show_promoted &&
          !isSearching &&
          selectedCategory === 'all' &&
          promotedStores.length > 0 && (
            <section className="pt-5">
              <div className="px-4 mb-3">
                <h2 className="font-heading font-extrabold text-[20px] c-ink tracking-tight">
                  {t('customer.popular')}
                </h2>
              </div>
              <div className={railOuter}>
                <div className={`${railInner} ${isWeb ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4' : ''}`}>
                  {promotedStores.map((store) => {
                    const cover = store.cover_image_url || store.image_url;
                    const open = isStoreOpenNow(store.opening_hours, store.holiday_dates, store.status_override, new Date(), (store as any).pause_until);
                    const closedLabel = open ? null : nextOpeningLabel(store.opening_hours);
                    const se = storeEtas[store.id];
                    const etaLow = Math.min((se?.min ?? baseEta.min + (store.prep_buffer_minutes ?? 0)), etaCap);
                    const etaHigh = Math.min((se?.max ?? baseEta.max + (store.prep_buffer_minutes ?? 0)), etaCap);
                    return (
                    <button
                      key={store.id}
                      type="button"
                      onClick={() => navigate(`/restaurant/${store.id}`)}
                      className={railCard200}
                    >
                      <div className="relative h-[120px] rounded-2xl overflow-hidden mb-2 bg-[hsl(var(--c-surface-muted))] shadow-[0_12px_26px_-14px_hsl(25_39%_18%/0.28)]">
                        {cover ? (
                          <img
                            src={cover}
                            alt={`Φωτογραφία εστιατορίου ${store.name}`}
                            className={`w-full h-full object-cover transition-transform duration-500 ${
                              open ? '' : 'grayscale opacity-60'
                            }`}
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Utensils className="h-8 w-8 text-[hsl(var(--c-text-muted))]" />
                          </div>
                        )}
                        {!open && (
                          <span className="absolute top-2 left-2 text-[10px] font-extrabold uppercase tracking-wide text-white bg-neutral-600/95 px-2 py-0.5 rounded-md shadow">
                            Κλειστό{closedLabel ? ` · ${closedLabel}` : ''}
                          </span>
                        )}
{open && (
                          <span className="absolute bottom-2 right-2 text-[10px] font-extrabold c-ink bg-white/95 px-2 py-0.5 rounded-md shadow">
                            {etaLow}–{etaHigh}′
                          </span>
                        )}
                        <div className="absolute top-2 right-2">
                          {ratings[store.id]?.count > 0 ? (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-[hsl(var(--c-accent-dark))] shadow">
                              <Star className="h-2.5 w-2.5 fill-[hsl(var(--c-accent))] text-[hsl(var(--c-accent))]" />
                              {ratings[store.id].avg.toFixed(1)}
                              <span className="font-bold text-[hsl(var(--c-text-muted))]">({ratings[store.id].count})</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-[hsl(var(--c-accent-dark))] shadow">
                              Νέο
                            </span>
                          )}
                        </div>
                        {cfg.sections.show_store_badges && store.promo_badge && (
                          <span className="absolute bottom-2 left-2 text-[10px] font-extrabold uppercase tracking-wide text-white bg-[hsl(var(--c-accent))] px-2 py-0.5 rounded-md shadow">
                            {store.promo_badge}
                          </span>
                        )}
                      </div>
                      <div className={`text-[14px] font-extrabold c-ink truncate ${open ? '' : 'opacity-60'}`}>
                        {store.name}
                      </div>
                      <div className="mt-1 flex items-center gap-1">
                        {(store.fulfilment_mode ?? 'platform') !== 'store' ? (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-orange-50 px-1.5 py-0.5 text-[10px] font-extrabold text-orange-800">
                            <Bike className="h-3 w-3" />
                            Fresh2GO
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-orange-50 px-1.5 py-0.5 text-[10px] font-extrabold text-orange-800">
                            <Store className="h-3 w-3" />
                            Κατάστημα
                          </span>
                        )}
                      </div>
                      <p className={`text-[12px] c-soft mt-0.5 truncate ${open ? '' : 'opacity-60'}`}>
                        {store.tagline ? (
                          <>{store.tagline}</>
                        ) : (
                          <>
                            {deliveryEnabled && (
                              <>
                                {etaLow}–{etaHigh} {t('customer.min')}
                                {' · '}
                                {(store as any).covers_delivery_fee ? 'Δωρεάν' : (Number((store as any).delivery_fee ?? 0) > 0 ? `${Number((store as any).delivery_fee).toFixed(2)}€` : 'Κατάστημα')}{(Number((store as any).min_order_amount ?? 0) > 0) ? ` · Ελάχ. ${Number((store as any).min_order_amount).toFixed(0)}€` : ''}
                              </>
                            )}
                          </>
                        )}
                      </p>
                    </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

        {!isSearching && selectedCategory === 'all' && cfg.sections.show_ai_strip && (
          <AiCardStrip />
        )}

        {/* Main feed */}
        {cfg.sections.show_nearby && (
          <section id="nearby-stores" className={`pt-6 scroll-mt-28 pb-4 ${isWeb ? '' : 'px-4'}`}>
            <div className="flex items-end justify-between mb-4">
              <h2 className="font-heading font-black text-[22px] md:text-[26px] c-ink tracking-tight">
                {isSearching
                  ? `${t('customer.results_for')} "${debouncedSearch}"`
                  : selectedCategory !== 'all'
                    ? selectedCategory
                    : deliveryAddress
                      ? t('customer.near_you')
                      : t('customer.nearby')}
              </h2>
              <span className="text-[12px] c-soft font-semibold tabular-nums">
                {filtered.length}
              </span>
            </div>

            <div
              className={
                isWeb
                  ? 'sticky top-[72px] z-20 -mx-6 px-6 py-2.5 mb-1 flex gap-2 flex-wrap bg-[hsl(var(--c-bg)/0.92)] backdrop-blur-md border-b border-[hsl(var(--c-border)/0.6)]'
                  : 'sticky top-[108px] z-20 flex gap-2 overflow-x-auto no-scrollbar py-2.5 -mx-4 px-4 mb-1 bg-[hsl(var(--c-bg)/0.92)] backdrop-blur-md border-b border-[hsl(var(--c-border)/0.6)]'
              }
            >
              {[
                {
                  key: 'open',
                  label: 'Ανοιχτά',
                  on: filterOpenOnly,
                  toggle: () => setFilterOpenOnly((v) => !v),
                },
                {
                  key: 'offers',
                  label: t('customer.filter_offers'),
                  on: filterOffers,
                  toggle: () => setFilterOffers((v) => !v),
                },
                {
                  key: 'top',
                  label: t('customer.filter_top'),
                  on: filterTopRated,
                  toggle: () => setFilterTopRated((v) => !v),
                },
                {
                  key: 'fast',
                  label: t('customer.filter_under_30'),
                  on: filterFast,
                  toggle: () => setFilterFast((v) => !v),
                },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={f.toggle}
                  className={`shrink-0 h-9 px-3.5 rounded-full text-[13px] font-bold border transition-colors active:scale-95 ${
                    f.on
                      ? 'bg-[hsl(var(--c-text))] text-[hsl(var(--c-bg))] border-[hsl(var(--c-text))]'
                      : 'bg-[hsl(var(--c-surface))] c-ink border-[hsl(var(--c-border))]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              {(filterOffers || filterTopRated || filterFast || filterOpenOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterOffers(false);
                    setFilterTopRated(false);
                    setFilterFast(false);
                    setFilterOpenOnly(false);
                  }}
                  className="shrink-0 h-9 px-3 text-[13px] font-semibold c-soft"
                >
                  {t('customer.clear_filters')}
                </button>
              )}
            </div>

            {loading ? (
              <div className={loadingGridClass}>
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="animate-pulse">
                    <div className="aspect-[16/10] bg-[hsl(var(--c-surface-muted))] rounded-[20px] mb-2.5" />
                    <div className="h-4 bg-[hsl(var(--c-surface-muted))] rounded w-2/3 mb-1.5" />
                    <div className="h-3 bg-[hsl(var(--c-surface-muted))] rounded w-1/2" />
                  </div>
                ))}
              </div>
            ) : loadError ? (
              <div className="text-center py-16 px-4">
                <p className="font-heading font-extrabold c-ink">Δεν φορτώθηκαν τα καταστήματα</p>
                <p className="text-sm c-soft mt-1 mb-4">{loadError}</p>
                <button
                  type="button"
                  className="h-10 px-5 rounded-full bg-primary text-primary-foreground font-heading font-bold text-sm"
                  onClick={() => { setLoading(true); setReloadTick((n) => n + 1); }}
                >
                  Δοκίμασε ξανά
                </button>
              </div>
            ) : displayStores.length === 0 ? (
              <div className="text-center py-16">
                <div className="h-14 w-14 rounded-full bg-[hsl(var(--c-surface-muted))] flex items-center justify-center mx-auto mb-3">
                  <MapPin className="h-6 w-6 c-soft" />
                </div>
                <p className="font-heading font-extrabold c-ink">{t('customer.no_results')}</p>
                <p className="text-sm c-soft mt-1">
                  {isSearching ? t('customer.try_search') : t('customer.check_back')}
                </p>
              </div>
            ) : (
              <>
              {adBanners.length > 0 && !isSearching && (
                <div className="mb-4 flex gap-3 overflow-x-auto pb-1">
                  {adBanners.map((ad) => {
                    const st = stores.find((x) => x.id === ad.store_id);
                    if (!st) return null;
                    const stOpen = isStoreOpenNow(st.opening_hours, st.holiday_dates, st.status_override, new Date(), (st as any).pause_until);
                    const opens = stOpen ? null : nextOpeningLabel(st.opening_hours);
                    return (
                      <AdBannerCard
                        key={ad.id}
                        title={ad.headline || st.name}
                        storeName={st.name}
                        closedLabel={stOpen ? null : opens ? `Κλειστό · ${opens}` : 'Κλειστό'}
                        image={ad.image_url || st.cover_image_url || st.image_url || null}
                        onShow={() => logAd(ad.id, 'view')}
                        onClick={() => { logAd(ad.id, 'click'); navigate(`/restaurant/${st.id}`); }}
                      />
                    );
                  })}
                </div>
              )}
              <div className={feedGridClass}>
                {displayStores.map((store) => {
                  const open = isStoreOpenNow(store.opening_hours, store.holiday_dates, store.status_override, new Date(), (store as any).pause_until);
                  const closedLabel = open ? null : nextOpeningLabel(store.opening_hours);
                  const platformDelivers =
                    deliveryEnabled && (store.fulfilment_mode ?? 'platform') !== 'store';
                  const se = storeEtas[store.id];
                  const etaLow = Math.min((se?.min ?? baseEta.min + (store.prep_buffer_minutes ?? 0)), etaCap);
                  const etaHigh = Math.min((se?.max ?? baseEta.max + (store.prep_buffer_minutes ?? 0)), etaCap);
                  const fee = platformDelivers && !store.covers_delivery_fee ? (Number((store as any).delivery_fee ?? 0) || 0) : 0;
                  const rating = ratings[store.id];
                  const cover = store.cover_image_url || store.image_url;
                  const highlight = store.highlight_color?.trim();
                  const listAd = listAdByStore.get(store.id);

                  return (
                    <button
                      key={store.id}
                      type="button"
                      onClick={() => {
                        if (listAd) logAd(listAd.id, 'click');
                        navigate(`/restaurant/${store.id}`);
                      }}
                      onPointerEnter={() => {
                        try {
                          void import('@/pages/RestaurantPage');
                        } catch { /* ignore */ }
                      }}
                      className="w-full text-left group active:opacity-95"
                    >
                      <div
                        className={`relative aspect-[16/10] rounded-[20px] overflow-hidden mb-2.5 bg-[hsl(var(--c-surface-muted))] shadow-[0_14px_30px_-16px_hsl(25_39%_18%/0.3)] transition-all duration-300 ${
                          open ? '' : 'grayscale opacity-70'
                        }`}
                      >
                        {cover ? (
                          <SafeImage
                            src={cover}
                            alt={`Φωτογραφία εστιατορίου ${store.name}`}
                            className="w-full h-full object-cover transition-transform duration-500 group-active:scale-[1.02]"
                            fallback="🍽️"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Utensils className="h-10 w-10 text-[hsl(var(--c-text-muted))]" />
                          </div>
                        )}
                        {store.image_url && (
                          <div className="absolute bottom-2.5 left-2.5 z-[2] h-14 w-14 rounded-2xl overflow-hidden border-[3px] border-white shadow-[0_6px_16px_-4px_rgba(0,0,0,0.35)] bg-white ring-1 ring-black/5">
                            <SafeImage
                              src={store.image_url}
                              alt=""
                              className="h-full w-full object-cover"
                              fallback="🍴"
                            />
                          </div>
                        )}
                        {!open && (
                          <span className="absolute top-2.5 right-2.5 text-white bg-neutral-700/95 rounded-md px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide shadow">
                            Κλειστό{closedLabel ? ` · ${closedLabel}` : ''}
                          </span>
                        )}
                        {open && (
                          <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 bg-orange-600/95 text-white rounded-md px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide shadow">
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                            Ανοιχτό
                          </span>
                        )}
                        {highlight && (
                          <div
                            className="absolute inset-x-0 bottom-0 h-1.5"
                            style={{ background: `hsl(${highlight})` }}
                          />
                        )}
                        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                          <FavoriteButton storeId={store.id} size="sm" />
                          {rating?.count > 0 ? (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-[hsl(var(--c-accent-dark))] shadow">
                              <Star className="h-3 w-3 fill-[hsl(var(--c-accent))] text-[hsl(var(--c-accent))]" />
                              {rating.avg.toFixed(1)}
                              <span className="font-bold text-[hsl(var(--c-text-muted))]">({rating.count})</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-[hsl(var(--c-accent-dark))] shadow">
                              Νέο
                            </span>
                          )}
                        </div>
                        {store.busy_mode && (
                          <div className="absolute top-10 right-2.5 bg-[hsl(var(--c-text)/0.9)] text-[hsl(var(--c-bg))] rounded-md px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide">
                            {t('customer.busy')}
                          </div>
                        )}
                        {cfg.sections.show_store_badges && (
                          <div className="absolute bottom-2.5 right-2.5 flex flex-wrap gap-1.5 justify-end max-w-[60%]">
                            {listAd && (
                              <span className="text-[10px] font-extrabold uppercase tracking-wide text-[hsl(var(--c-text))] bg-[hsl(var(--c-surface)/0.95)] px-2 py-0.5 rounded-md shadow">
                                {listAd.product === 'new_store' ? 'Νέο στο Fresh2GO' : 'Χορηγούμενο'}
                              </span>
                            )}
                            {store.promo_badge && (
                              <span className="text-[10px] font-extrabold uppercase tracking-wide text-white bg-[hsl(var(--c-accent))] px-2 py-0.5 rounded-md shadow">
                                {store.promo_badge}
                              </span>
                            )}
                            {platformDelivers && fee === 0 && (
                              <span className="text-[10px] font-extrabold uppercase tracking-wide text-[hsl(var(--c-accent-dark))] bg-[hsl(var(--c-surface)/0.95)] px-2 py-0.5 rounded-md shadow">
                                0€ {t('customer.delivery')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className={`font-heading font-extrabold text-[16px] c-ink truncate leading-tight ${open ? '' : 'opacity-60'}`}>
                            {prettyStoreName(store.name)}
                          </h3>
                          {store.tagline && (
                            <p className={`text-[12px] c-soft mt-0.5 truncate ${open ? '' : 'opacity-60'}`}>{store.tagline}</p>
                          )}
                          <p className={`text-[13px] mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${open ? 'c-soft' : 'opacity-60 c-soft'}`}>
                            {deliveryEnabled && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-1.5 py-0.5 font-extrabold text-orange-800">
                                <Clock className="h-3 w-3" />
                                {etaLow}–{etaHigh} {t('customer.min')}
                              </span>
                            )}
                            {store.covers_delivery_fee ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-1.5 py-0.5 font-extrabold text-orange-800">
                                Δωρεάν
                              </span>
                            ) : platformDelivers ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-1.5 py-0.5 font-extrabold text-orange-800">
                                <Bike className="h-3 w-3" />
                                {fee > 0 ? `${fee.toFixed(2)}€` : 'Fresh2GO'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-1.5 py-0.5 font-extrabold text-orange-800">
                                <Store className="h-3 w-3" />
                                Κατάστημα
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              </>
            )}
          </section>
        )}
        </div>
        </div>
      </main>

      <Sheet open={addressOpen} onOpenChange={setAddressOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>Διεύθυνση παράδοσης</SheetTitle>
          </SheetHeader>
          <div className="mt-4 space-y-3">
            <Suspense fallback={<div className="h-12 rounded-lg bg-muted animate-pulse" />}>
              <AddressAutocomplete
                value={pendingAddress}
                onChange={(addr, lat, lon) => {
                  setPendingAddress(addr);
                  if (lat != null && lon != null) setPendingCoords({ lat, lon });
                  else if (!addr) setPendingCoords(null);
                }}
              />
            </Suspense>
            <div className="flex justify-end gap-2 pt-2">
              {deliveryAddress && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingCoords(null);
                    saveAddress('', null);
                  }}
                  className="text-sm font-semibold c-muted px-3 py-2"
                >
                  Καθαρισμός
                </button>
              )}
              <button
                type="button"
                onClick={() => saveAddress(pendingAddress, pendingCoords)}
                disabled={!pendingAddress.trim()}
                className="bg-[hsl(var(--c-text))] text-[hsl(var(--c-bg))] rounded-full px-5 py-2 text-sm font-extrabold disabled:opacity-50"
              >
                Αποθήκευση
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function AdBannerCard({ title, storeName, closedLabel, image, onShow, onClick }: {
  title: string; storeName: string; closedLabel: string | null; image: string | null; onShow: () => void; onClick: () => void;
}) {
  useEffect(() => { onShow(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative shrink-0 w-[300px] h-[140px] rounded-2xl overflow-hidden text-left shadow-md bg-[hsl(var(--c-surface))]"
    >
      {image && <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
      <span className="absolute top-2 left-2 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-black">Χορηγούμενο</span>
      {closedLabel && (
        <span className="absolute top-2 right-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-extrabold text-white">{closedLabel}</span>
      )}
      <div className="absolute bottom-2.5 left-3 right-3">
        <p className="text-white font-heading font-extrabold text-base leading-tight line-clamp-2">{title}</p>
        <p className="text-white/80 text-xs">{storeName}</p>
      </div>
    </button>
  );
}
