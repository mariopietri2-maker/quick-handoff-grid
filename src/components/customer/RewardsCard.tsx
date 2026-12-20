import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Gift, Copy } from 'lucide-react';

type Status = {
  enabled: boolean;
  points: number;
  redeem_points: number;
  redeem_euro: number;
  redeem_min_order: number;
  coupon_code: string | null;
  coupon_euro: number | null;
  coupon_min_order: number | null;
  coupon_expires_at: string | null;
};

/** Points: 1 point per €1 of food on delivered orders; 100 points = one personal €3 code. */
export function RewardsCard() {
  const [s, setS] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await (supabase as any).rpc('get_loyalty_status');
    if (data && typeof data === 'object') {
      setS({
        enabled: data.enabled !== false,
        points: Number(data.points ?? 0),
        redeem_points: Number(data.redeem_points ?? 100),
        redeem_euro: Number(data.redeem_euro ?? 3),
        redeem_min_order: Number(data.redeem_min_order ?? 10),
        coupon_code: data.coupon_code ?? null,
        coupon_euro: data.coupon_euro != null ? Number(data.coupon_euro) : null,
        coupon_min_order: data.coupon_min_order != null ? Number(data.coupon_min_order) : null,
        coupon_expires_at: data.coupon_expires_at ?? null,
      });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (!s || !s.enabled) return null;

  const progress = Math.min(100, (s.points / Math.max(1, s.redeem_points)) * 100);

  const redeem = async () => {
    setBusy(true);
    const { data, error } = await (supabase as any).rpc('redeem_points_coupon');
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Το κουπόνι ${data?.code} είναι έτοιμο — βάλ' το στο καλάθι.`);
    void load();
  };

  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(code); toast.success('Αντιγράφηκε'); } catch { /* ignore */ }
  };

  const exp = s.coupon_expires_at ? new Date(s.coupon_expires_at).toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit' }) : null;

  return (
    <div className="rounded-[22px] p-5 text-white shadow-md" style={{ background: 'linear-gradient(135deg,#3B1A0B,#7C2D12)' }}>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-[#F0C9A5]">Πόντοι Fresh2GO</p>
          <p className="text-sm font-semibold">1 πόντος για κάθε €1 · {s.redeem_points} πόντοι = €{s.redeem_euro.toFixed(0)}</p>
        </div>
        <p className="text-3xl font-black text-[#F7B955] tabular-nums">{s.points}</p>
      </div>

      {s.coupon_code ? (
        <div className="mt-4 rounded-2xl bg-white/10 p-3">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-[#F7B955]" />
            <span className="font-black tracking-wider flex-1">{s.coupon_code}</span>
            <span className="font-black text-[#F7B955]">−€{(s.coupon_euro ?? s.redeem_euro).toFixed(0)}</span>
          </div>
          <p className="mt-1 text-[11px] text-[#F0C9A5]">
            Για παραγγελία από €{(s.coupon_min_order ?? s.redeem_min_order).toFixed(0)}{exp ? ` · λήγει ${exp}` : ''} · δεν συνδυάζεται με άλλες προσφορές
          </p>
          <button type="button" onClick={() => void copy(s.coupon_code!)} className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#F7B955] px-3 py-1.5 text-sm font-bold text-[#3B1A0B]">
            <Copy className="h-3.5 w-3.5" /> Αντιγραφή κωδικού
          </button>
        </div>
      ) : (
        <>
          <div className="mt-4 h-2 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full rounded-full bg-[#F7B955]" style={{ width: `${progress}%` }} />
          </div>
          {s.points >= s.redeem_points ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void redeem()}
              className="mt-3 w-full rounded-xl bg-[#F7B955] py-2.5 text-sm font-bold text-[#3B1A0B] disabled:opacity-60"
            >
              {busy ? '…' : `Εξαργύρωσε ${s.redeem_points} πόντους → €${s.redeem_euro.toFixed(0)} έκπτωση`}
            </button>
          ) : (
            <p className="mt-2 text-sm text-[#F0C9A5]">{s.redeem_points - s.points} πόντοι ακόμα για κουπόνι €{s.redeem_euro.toFixed(0)}</p>
          )}
        </>
      )}
    </div>
  );
}
