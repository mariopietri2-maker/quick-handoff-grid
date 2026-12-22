import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type StoreTag = { label: string; color: string };

/** Same palette as the Android app (keep in sync). */
export const TAG_COLORS: Record<string, { bg: string; fg: string; name: string }> = {
  orange: { bg: '#EA580C', fg: '#FFFFFF', name: 'Πορτοκαλί' },
  red: { bg: '#DC2626', fg: '#FFFFFF', name: 'Κόκκινο' },
  green: { bg: '#16A34A', fg: '#FFFFFF', name: 'Πράσινο' },
  blue: { bg: '#2563EB', fg: '#FFFFFF', name: 'Μπλε' },
  purple: { bg: '#7C3AED', fg: '#FFFFFF', name: 'Μωβ' },
  pink: { bg: '#DB2777', fg: '#FFFFFF', name: 'Ροζ' },
  yellow: { bg: '#FACC15', fg: '#1C1917', name: 'Κίτρινο' },
  black: { bg: '#1C1917', fg: '#FFFFFF', name: 'Μαύρο' },
};

/** Admin-made store labels (admin → Διαφημίσεις → Ετικέτες), live without an app update. */
export function useStoreTags() {
  const q = useQuery({
    queryKey: ['store-tags-live'],
    queryFn: async () => {
      const { data } = await (supabase as any).rpc('get_store_tags');
      return (data ?? []) as { store_id: string; label: string; color: string }[];
    },
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  return useMemo(() => {
    const m = new Map<string, StoreTag[]>();
    for (const r of q.data ?? []) {
      const list = m.get(r.store_id) ?? [];
      list.push({ label: r.label, color: r.color });
      m.set(r.store_id, list);
    }
    return m;
  }, [q.data]);
}

export function StoreTagPills({ tags, max = 3, className = '' }: { tags?: StoreTag[]; max?: number; className?: string }) {
  if (!tags?.length) return null;
  return (
    <span className={`flex flex-wrap gap-1 ${className}`}>
      {tags.slice(0, max).map((t) => {
        const c = TAG_COLORS[t.color] ?? TAG_COLORS.orange;
        return (
          <span
            key={t.label}
            className="rounded-md px-2 py-0.5 text-[11px] font-extrabold leading-tight shadow-sm"
            style={{ background: c.bg, color: c.fg }}
          >
            {t.label}
          </span>
        );
      })}
    </span>
  );
}
