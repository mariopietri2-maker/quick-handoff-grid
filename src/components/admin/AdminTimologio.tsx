import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { splitVat } from '@/lib/invoice-split';

type Charge = {
  store_id: string; name: string; legal_name: string | null; afm: string | null; doy: string | null; address: string | null;
  orders: number; commission: number; card_fees: number; ads: number;
};
type Invoice = { id: string; store_id: string; net: number; vat: number; total: number; number: string | null; mark: string; issued_on: string };

const eur = (n: number) => `€${Number(n).toFixed(2)}`;
const plain = (n: number) => n.toFixed(2).replace('.', ',');
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const VAT_KEY = 'timologio_vat_included';

function Line({ label, value, copy }: { label: string; value: string; copy?: string }) {
  return (
    <button
      type="button"
      className="flex min-h-10 w-full items-center gap-2 border-b border-border py-1.5 text-left text-sm last:border-0"
      onClick={() => { void navigator.clipboard?.writeText(copy ?? value); toast.success('Αντιγράφηκε'); }}
    >
      <span className="w-28 shrink-0 text-muted-foreground">{label}</span>
      <b className="min-w-0 flex-1 break-words">{value}</b>
      <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** What to type into AADE's free e-timologio for each store, and the ΜΑΡΚ it gives back. */
export default function AdminTimologio() {
  const qc = useQueryClient();
  const now = new Date();
  const [month, setMonth] = useState(monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
  const [included, setIncluded] = useState(() => { try { return localStorage.getItem(VAT_KEY) !== '0'; } catch { return true; } });
  const [form, setForm] = useState<Record<string, { mark: string; number: string }>>({});
  const first = `${month}-01`;
  const running = month >= monthKey(now);
  const monthName = new Date(`${first}T12:00:00`).toLocaleDateString('el-GR', { month: 'long', year: 'numeric' });

  const { data, isLoading, error } = useQuery({
    queryKey: ['timologio', month],
    enabled: /^\d{4}-\d{2}$/.test(month),
    queryFn: async () => {
      const [c, i] = await Promise.all([
        (supabase as any).rpc('admin_month_charges', { p_month: first }),
        (supabase as any).from('platform_invoices').select('*').eq('month', first),
      ]);
      if (c.error) throw c.error;
      if (i.error) throw i.error;
      return { charges: (c.data ?? []) as Charge[], invoices: (i.data ?? []) as Invoice[] };
    },
  });

  const save = async (c: Charge, amounts: { net: number; vat: number; total: number }) => {
    const f = form[c.store_id];
    const mark = (f?.mark ?? '').replace(/\s/g, '');
    if (!/^\d{15}$/.test(mark)) return toast.error('Ο ΜΑΡΚ έχει 15 ψηφία. Αντίγραψέ τον από το e-timologio.');
    const { error } = await (supabase as any).from('platform_invoices').insert({
      store_id: c.store_id, month: first, ...amounts, mark, number: f?.number?.trim() || null,
    });
    if (error) return toast.error(error.message);
    toast.success('Αποθηκεύτηκε');
    void qc.invalidateQueries({ queryKey: ['timologio', month] });
  };

  const undo = async (inv: Invoice) => {
    if (!window.confirm('Να σβηστεί ο ΜΑΡΚ από εδώ; Το τιμολόγιο στην ΑΑΔΕ δεν αλλάζει.')) return;
    const { error } = await (supabase as any).from('platform_invoices').delete().eq('id', inv.id);
    if (error) return toast.error(error.message);
    void qc.invalidateQueries({ queryKey: ['timologio', month] });
  };

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <h2 className="font-heading text-lg font-bold">e-timologio</h2>
        <p className="text-sm text-muted-foreground">
          Τι κράτησε το Fresh2GO από κάθε κατάστημα. Γράψε το στο e-timologio της ΑΑΔΕ και βάλε εδώ τον ΜΑΡΚ.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Input type="month" aria-label="Μήνας" className="h-11 w-44" value={month} max={monthKey(now)} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <Button asChild variant="outline" className="min-h-11">
          <a href="https://mydata.aade.gr/timologio" target="_blank" rel="noreferrer">Άνοιγμα e-timologio <ExternalLink className="ml-1.5 h-4 w-4" /></a>
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={included} onCheckedChange={(v) => { setIncluded(v); try { localStorage.setItem(VAT_KEY, v ? '1' : '0'); } catch { /* only this visit */ } }} />
        Τα ποσά περιλαμβάνουν ήδη ΦΠΑ 24% (ρώτησε τον λογιστή)
      </label>
      {running && <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">Ο μήνας δεν έχει τελειώσει. Τα ποσά θα αλλάξουν.</p>}
      {isLoading && <p className="text-sm text-muted-foreground">Φόρτωση…</p>}
      {error && <p className="text-sm text-destructive">Δεν φορτώθηκε: {(error as Error).message}</p>}

      {data?.charges.map((c) => {
        const amount = Number(c.commission) + Number(c.card_fees) + Number(c.ads);
        const inv = data.invoices.find((i) => i.store_id === c.store_id);
        const s = splitVat(amount, included);
        const parts = [
          Number(c.commission) ? `προμήθεια ${eur(c.commission)}` : '',
          Number(c.card_fees) ? `χρεώσεις κάρτας ${eur(c.card_fees)}` : '',
          Number(c.ads) ? `διαφημίσεις ${eur(c.ads)}` : '',
        ].filter(Boolean).join(' · ');
        const f = form[c.store_id] ?? { mark: '', number: '' };
        return (
          <Card key={c.store_id}>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-heading font-bold">{c.name}</h3>
                <span className="text-sm text-muted-foreground">{c.orders} {c.orders === 1 ? 'παραγγελία' : 'παραγγελίες'}</span>
              </div>
              {inv ? (
                <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                  <p><b>Εκδόθηκε</b> · {eur(inv.total)}{inv.number ? ` · αρ. ${inv.number}` : ''}</p>
                  <p className="break-all">ΜΑΡΚ {inv.mark}</p>
                  {Math.abs(Number(inv.total) - s.total) > 0.009 && <p className="text-destructive">Τώρα το ποσό βγαίνει {eur(s.total)}. Έλεγξέ το.</p>}
                  <button type="button" className="mt-1 min-h-9 underline" onClick={() => void undo(inv)}>Διόρθωση</button>
                </div>
              ) : amount <= 0 ? (
                <p className="text-sm text-muted-foreground">Καμία χρέωση, δεν χρειάζεται τιμολόγιο.</p>
              ) : (
                <>
                  {!c.afm && <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">Λείπει το ΑΦΜ. Συμπλήρωσέ το στα Καταστήματα → Μητρώο.</p>}
                  <div>
                    {c.afm && <Line label="ΑΦΜ" value={c.afm} />}
                    {c.legal_name && <Line label="Επωνυμία" value={c.legal_name} />}
                    <Line label="Περιγραφή" value={`Υπηρεσίες πλατφόρμας Fresh2GO, ${monthName}`} />
                    <Line label="Καθαρή αξία" value={eur(s.net)} copy={plain(s.net)} />
                    <Line label="ΦΠΑ 24%" value={eur(s.vat)} copy={plain(s.vat)} />
                    <Line label="Σύνολο" value={eur(s.total)} copy={plain(s.total)} />
                  </div>
                  <p className="text-xs text-muted-foreground">Από: {parts}</p>
                  {!running && (
                    <div className="flex flex-wrap gap-2">
                      <Input className="h-11 min-w-40 flex-1" inputMode="numeric" placeholder="ΜΑΡΚ (15 ψηφία)" aria-label={`ΜΑΡΚ ${c.name}`} value={f.mark}
                        onChange={(e) => setForm((p) => ({ ...p, [c.store_id]: { ...f, mark: e.target.value } }))} />
                      <Input className="h-11 w-28" placeholder="Αριθμός" aria-label={`Αριθμός τιμολογίου ${c.name}`} value={f.number}
                        onChange={(e) => setForm((p) => ({ ...p, [c.store_id]: { ...f, number: e.target.value } }))} />
                      <Button className="min-h-11" onClick={() => void save(c, s)}>Αποθήκευση</Button>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        );
      })}
      <p className="text-xs text-muted-foreground">
        Το είδος παραστατικού και τον ΦΠΑ τα ορίζει ο λογιστής. Η αυτόματη έκδοση μέσω Epsilon Digital μένει στη δική της σελίδα. Μην εκδώσεις το ίδιο ποσό και από τα δύο.
      </p>
    </div>
  );
}
