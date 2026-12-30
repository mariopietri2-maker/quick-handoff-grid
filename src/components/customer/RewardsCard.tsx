import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Copy } from 'lucide-react';
import { usePointsWallet } from '@/lib/points-wallet';

const eur = (n: number) => `€${n.toFixed(2).replace('.', ',')}`;

/** What the customer can spend. Points are used with the switch at checkout. */
export function RewardsCard() {
  const w = usePointsWallet();
  const [coupon, setCoupon] = useState<{ code: string; euro: number; min: number } | null>(null);

  // A €3 code made before points became money still works.
  const load = useCallback(async () => {
    const { data } = await (supabase as any).rpc('get_loyalty_status');
    if (data?.coupon_code) setCoupon({ code: data.coupon_code, euro: Number(data.coupon_euro ?? 3), min: Number(data.coupon_min_order ?? 10) });
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (!w) return null;

  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(code); toast.success('Αντιγράφηκε'); } catch { /* ignore */ }
  };

  return (
    <div className="rounded-[22px] bg-[#C2410C] p-5 text-white">
      <p className="text-sm font-semibold">Έχεις να ξοδέψεις</p>
      <p className="text-3xl font-black tabular-nums">{eur(w.balance)}</p>
      <p className="mt-1 text-sm">
        {w.balance >= w.minUse
          ? 'Άνοιξε τον διακόπτη «Χρήση πόντων» στην ολοκλήρωση της παραγγελίας.'
          : `Κάθε €10 φαγητού σου δίνουν ${eur(w.per10)}. Τα χρησιμοποιείς από ${eur(w.minUse)}.`}
      </p>
      {coupon && (
        <button type="button" onClick={() => void copy(coupon.code)} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/15 px-3 text-sm font-bold">
          <Copy className="h-4 w-4" /> {coupon.code} · −€{coupon.euro.toFixed(0)} από €{coupon.min.toFixed(0)}
        </button>
      )}
    </div>
  );
}
