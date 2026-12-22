import { useQuery } from '@tanstack/react-query';
import { Landmark } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

/** Stores paid by bank transfer but with no IBAN saved: a reminder at the top of the app until they add one. */
export default function StoreIbanReminder({ storeId, onOpen }: { storeId: string; onOpen: () => void }) {
  const { data: missing } = useQuery({
    queryKey: ['store-iban-missing', storeId],
    queryFn: async () => {
      const { data: s } = await (supabase as any).from('stores').select('payout_method').eq('id', storeId).maybeSingle();
      if (s?.payout_method !== 'manual') return false;
      const { data: b } = await (supabase as any).from('store_bank_details').select('iban').eq('store_id', storeId).maybeSingle();
      return !b?.iban;
    },
    staleTime: 60_000,
  });
  if (!missing) return null;
  return (
    <div className="mb-3 flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5">
      <Landmark className="h-5 w-5 text-amber-600 shrink-0" />
      <p className="flex-1 text-sm font-heading font-semibold">Πρόσθεσε το IBAN σου για να σου στέλνουμε τα χρήματα (1η και 16η κάθε μήνα).</p>
      <Button size="sm" onClick={onOpen}>Προσθήκη</Button>
    </div>
  );
}
