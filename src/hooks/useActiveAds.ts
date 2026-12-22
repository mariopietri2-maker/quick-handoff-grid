import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type ActiveAd = { id: string; store_id: string; product: 'top_list' | 'home_banner' | 'new_store'; headline: string | null; image_url: string | null };

const seen = new Set<string>();
function viewerKey(): string {
  try {
    let k = localStorage.getItem('f2g_viewer');
    if (!k) { k = crypto.randomUUID(); localStorage.setItem('f2g_viewer', k); }
    return k;
  } catch { return 'web'; }
}

/** Paid placements live right now (store app → Προβολή). */
export function useActiveAds() {
  const q = useQuery({
    queryKey: ['active-ads'],
    queryFn: async () => {
      const { data } = await (supabase as any).rpc('get_active_ads');
      return (data ?? []) as ActiveAd[];
    },
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  const ads = q.data ?? [];
  const listAdByStore = useMemo(() => {
    const m = new Map<string, ActiveAd>();
    // Paid "top_list" wins over the free "new_store" boost.
    for (const a of ads) if (a.product === 'new_store' && !m.has(a.store_id)) m.set(a.store_id, a);
    for (const a of ads) if (a.product === 'top_list') m.set(a.store_id, a);
    return m;
  }, [ads]);
  const banners = useMemo(() => ads.filter((a) => a.product === 'home_banner'), [ads]);
  // All placements for the separate «Χορηγούμενα» row: paid first place, banners, then new stores.
  const sponsored = useMemo(() => {
    const order: Record<string, number> = { top_list: 0, home_banner: 1, new_store: 2 };
    const seenNew = new Set(ads.filter((a) => a.product !== 'new_store').map((a) => a.store_id));
    return ads
      .filter((a) => a.product !== 'new_store' || !seenNew.has(a.store_id))
      .sort((a, b) => order[a.product] - order[b.product]);
  }, [ads]);

  const log = useCallback((adId: string, kind: 'view' | 'click') => {
    const key = `${adId}:${kind}`;
    if (kind === 'view' && seen.has(key)) return;
    seen.add(key);
    // The query only runs once awaited/then'd.
    (supabase as any).rpc('log_ad_event', { p_ad_id: adId, p_kind: kind, p_viewer: viewerKey() }).then(() => {}, () => {});
  }, []);

  return { listAdByStore, banners, sponsored, log };
}
