import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

type Row = {
  status: string | null;
  payment_method: string | null;
  total_amount: number | null;
  store_charge: number | null;
  refunded_amount: number | null;
};

export function StoreDayClose({
  storeId,
  onCloseStore,
}: {
  storeId: string;
  onCloseStore: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    void supabase
      .from('orders')
      .select('status, payment_method, total_amount, store_charge, refunded_amount')
      .eq('store_id', storeId)
      .gte('created_at', start.toISOString())
      .then(({ data }) => setRows((data as Row[]) ?? []));
  }, [storeId]);

  // Only delivered orders count as money in. Orders still being prepared or on the
  // road are shown separately so the day's totals don't include unfinished orders.
  const done = rows.filter((r) => r.status === 'delivered');
  const inProgress = rows.filter((r) => !['delivered', 'cancelled', 'rejected', 'pending'].includes(String(r.status)));
  const cancelled = rows.filter((r) => r.status === 'cancelled');
  const cash = done.filter((r) => String(r.payment_method).toLowerCase() === 'cash');
  const card = done.filter((r) => String(r.payment_method).toLowerCase() !== 'cash');
  const sum = (list: Row[], key: 'total_amount' | 'store_charge' | 'refunded_amount') =>
    list.reduce((s, r) => s + Number(r[key] ?? 0), 0);
  // Card money kept after partial refunds on delivered orders.
  const cardNet = Math.max(0, sum(card, 'total_amount') - sum(card, 'refunded_amount'));
  const euro = (n: number) => `${n.toFixed(2)}€`;

  const exportMonth = async () => {
    const start = new Date();
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    const { data } = await supabase
      .from('orders')
      .select('status, payment_method, total_amount, store_charge, created_at')
      .eq('store_id', storeId)
      .gte('created_at', start.toISOString());
    const header = 'created_at,status,payment_method,total_amount,store_charge';
    const lines = (data ?? []).map((r: any) => [r.created_at, r.status, r.payment_method, r.total_amount, r.store_charge].join(','));
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fresh2go-month-${start.toISOString().slice(0, 7)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Το μηνιαίο CSV κατέβηκε');
  };

  const exportCsv = () => {
    const header = 'status,payment_method,total_amount,store_charge';
    const lines = rows.map((r) => [r.status, r.payment_method, r.total_amount, r.store_charge].join(','));
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fresh2go-day-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Το CSV κατέβηκε');
  };

  return (
    <div className="mb-4 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="font-heading font-bold">Σήμερα</p>
        <Button size="sm" variant="outline" onClick={exportCsv} className="mr-2">Εξαγωγή CSV</Button>
      <Button size="sm" variant="outline" onClick={() => void exportMonth()} className="mr-2">Μήνας CSV</Button>
      <Button
          type="button"
          variant="outline"
          className="h-9 text-destructive border-destructive/40"
          onClick={() => {
            if (!window.confirm('Κλείσιμο καταστήματος για σήμερα; Οι πελάτες δεν θα μπορούν να παραγγείλουν.')) return;
            onCloseStore();
            toast.success('Το κατάστημα έκλεισε');
          }}
        >
          Κλείσιμο ημέρας
        </Button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
        <Stat label="Μετρητά (παραδόθηκαν)" value={euro(sum(cash, 'total_amount'))} />
        <Stat label="Κάρτα (μετά επιστροφές)" value={euro(cardNet)} />
        <Stat label="Σε εξέλιξη" value={String(inProgress.length)} />
        <Stat label="Ακυρώσεις" value={String(cancelled.length)} />
        <Stat label="Οφειλή Fresh2GO" value={euro(sum(done, 'store_charge'))} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/40 px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="font-heading font-bold text-base tabular-nums">{value}</p>
    </div>
  );
}
