import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, ChevronDown } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';

type Line = { line: number; date: string; order: string | null; type: string; description: string; amount: number };
type Totals = { food?: number; tips?: number; charges?: number; other?: number; payout?: number };
type Statement = {
  id: string;
  period_from: string;
  period_to: string;
  amount: number;
  status: string;
  number: string | null;
  fiscal_mark: string | null;
  fiscal_qr: string | null;
  totals: Totals | null;
  lines: Line[] | null;
  issued_at: string | null;
};

const eur = (n: unknown) => `€${Number(n ?? 0).toFixed(2)}`;
const day = (d: string) => new Date(d).toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit' });

/** Settlement statements that go with each payout (every 10 days). */
export default function StoreStatements({ storeId }: { storeId: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['store-statements', storeId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('store_payout_statements')
        .select('id, period_from, period_to, amount, status, number, fiscal_mark, fiscal_qr, totals, lines, issued_at')
        .eq('store_id', storeId)
        .order('period_from', { ascending: false })
        .limit(26);
      return (data ?? []) as Statement[];
    },
  });

  const rows = q.data ?? [];

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start gap-3">
          <span className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
            <FileText className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-heading font-bold">Εκκαθαρίσεις</p>
            <p className="text-sm text-muted-foreground">
              Πριν από κάθε πληρωμή (κάθε 10 ημέρες) εκδίδεται εκκαθάριση της περιόδου: πωλήσεις, φιλοδωρήματα και χρεώσεις.
            </p>
          </div>
        </div>

        {q.isLoading && <p className="text-sm text-muted-foreground">Φόρτωση…</p>}
        {!q.isLoading && rows.length === 0 && (
          <p className="text-sm text-muted-foreground rounded-lg border border-dashed border-border px-3 py-4 text-center">
            Δεν υπάρχουν εκκαθαρίσεις ακόμα. Η πρώτη βγαίνει με την πρώτη σου πληρωμή.
          </p>
        )}

        <div className="rounded-lg border border-border divide-y divide-border text-sm">
          {rows.map((s) => {
            const isOpen = open === s.id;
            const t = s.totals ?? {};
            const issued = s.status === 'issued';
            return (
              <div key={s.id}>
                <button type="button" className="w-full flex items-center gap-2 px-3 py-2.5 text-left" onClick={() => setOpen(isOpen ? null : s.id)}>
                  <span className="flex-1 min-w-0">
                    <span className="font-semibold">{day(s.period_from)} – {day(s.period_to)}</span>
                    <span className={`ml-2 text-xs ${issued ? 'text-emerald-700' : s.status === 'failed' ? 'text-destructive' : 'text-amber-700'}`}>
                      {issued ? `Εκδόθηκε${s.number ? ` · ${s.number}` : ''}` : s.status === 'failed' ? 'Σε έλεγχο' : 'Σε αναμονή'}
                    </span>
                  </span>
                  <b className="tabular-nums">{eur(s.amount)}</b>
                  <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-3 pb-3 space-y-2">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-md bg-muted/50 p-2">
                      <span>Πωλήσεις (μερίδιο σου)</span><span className="text-right tabular-nums">{eur(t.food)}</span>
                      <span>Φιλοδωρήματα</span><span className="text-right tabular-nums">{eur(t.tips)}</span>
                      <span>Χρεώσεις</span><span className="text-right tabular-nums">{eur(t.charges)}</span>
                      {Number(t.other ?? 0) !== 0 && (<><span>Λοιπά</span><span className="text-right tabular-nums">{eur(t.other)}</span></>)}
                      <span className="font-bold">Πληρωμή</span><span className="text-right font-bold tabular-nums">{eur(t.payout ?? s.amount)}</span>
                    </div>
                    {(s.lines ?? []).length > 0 && (
                      <div className="max-h-56 overflow-y-auto divide-y divide-border rounded-md border border-border text-xs">
                        {(s.lines ?? []).map((l) => (
                          <div key={l.line} className="flex items-center gap-2 px-2 py-1.5">
                            <span className="text-muted-foreground w-12 shrink-0">{day(l.date)}</span>
                            <span className="flex-1 min-w-0 truncate">{l.order ? `${l.order} · ` : ''}{l.description}</span>
                            <span className={`tabular-nums ${l.amount < 0 ? 'text-destructive' : ''}`}>{eur(l.amount)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {s.fiscal_mark && <p className="text-xs text-muted-foreground">ΜΑΡΚ: {s.fiscal_mark}</p>}
                    {s.fiscal_qr && /^https?:\/\//.test(s.fiscal_qr) && (
                      <a href={s.fiscal_qr} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-primary underline">Προβολή παραστατικού</a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
