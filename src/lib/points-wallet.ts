import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

/** Reserved code: place_order takes the discount from the customer's points. */
export const POINTS_CODE = 'ΠΟΝΤΟΙ';

export type PointsWallet = { points: number; balance: number; minUse: number; minOrder: number; per10: number };

const eur = (n: number) => `€${n.toFixed(2).replace('.', ',')}`;
const short = (n: number) => (Number.isInteger(n) ? `€${n}` : eur(n));

/** Same rule as the server: from the minimum balance and order, at least €1 stays to pay. */
export function pointsDiscount(w: PointsWallet | null, subtotal: number): number {
  if (!w || w.balance < w.minUse || subtotal < w.minOrder) return 0;
  return Math.max(0, Math.min(w.balance, Math.floor((subtotal - 1) * 100 + 1e-6) / 100));
}

export function pointsText(w: PointsWallet, subtotal: number): string {
  if (w.balance < w.minUse) return `Έχεις ${eur(w.balance)} · τα χρησιμοποιείς από ${short(w.minUse)}`;
  if (subtotal < w.minOrder) return `Έχεις ${eur(w.balance)} · για παραγγελία από ${short(w.minOrder)}`;
  return `Έχεις ${eur(w.balance)} · δεν συνδυάζονται με προσφορές ή κωδικούς`;
}

/** Null for visitors, when points are off, or before the server knows balances. */
export function usePointsWallet(): PointsWallet | null {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<PointsWallet | null>(null);
  const uid = user?.id;
  useEffect(() => {
    let alive = true;
    setWallet(null);
    if (!uid) return;
    void (supabase as any).rpc('get_loyalty_status').then(({ data }: { data: any }) => {
      if (!alive || !data?.enabled || data.balance_euro == null) return;
      setWallet({
        points: Number(data.points ?? 0),
        balance: Number(data.balance_euro),
        minUse: Number(data.min_use_euro ?? 1),
        minOrder: Number(data.redeem_min_order ?? 10),
        per10: Number(data.point_euro ?? 0.03) * Number(data.points_per_euro ?? 1) * 10,
      });
    });
    return () => { alive = false; };
  }, [uid]);
  return wallet;
}
