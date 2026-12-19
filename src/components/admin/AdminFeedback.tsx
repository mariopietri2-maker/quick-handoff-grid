import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

type Row = {
  id: string;
  user_id: string;
  rating: number | null;
  kind: string;
  message: string | null;
  app_version: string | null;
  status: 'new' | 'seen' | 'done';
  created_at: string;
};

const KIND: Record<string, string> = {
  idea: '💡 Ιδέα',
  problem: '🐞 Πρόβλημα',
  praise: '❤️ Θετικό',
  store: '🏪 Πρόταση καταστήματος',
  other: 'Άλλο',
};

/** Customer feedback from the app ("Πες μας τη γνώμη σου"). Separate from support chats. */
export default function AdminFeedback() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['admin-feedback'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('app_feedback')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      const rows = (data ?? []) as Row[];
      const ids = [...new Set(rows.map((r) => r.user_id))];
      const names: Record<string, string> = {};
      if (ids.length) {
        const { data: profs } = await (supabase as any).from('profiles').select('user_id, full_name, phone').in('user_id', ids);
        for (const p of profs ?? []) names[p.user_id] = [p.full_name, p.phone].filter(Boolean).join(' · ');
      }
      return { rows, names };
    },
  });

  const setStatus = async (r: Row, status: Row['status']) => {
    const { error } = await (supabase as any).from('app_feedback').update({ status }).eq('id', r.id);
    if (error) return toast.error(error.message);
    void qc.invalidateQueries({ queryKey: ['admin-feedback'] });
  };

  const rows = q.data?.rows ?? [];
  const rated = rows.filter((r) => r.rating);
  const avg = rated.length ? rated.reduce((s, r) => s + (r.rating ?? 0), 0) / rated.length : null;
  const fresh = rows.filter((r) => r.status === 'new').length;

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-0">
            <p className="font-heading font-bold">Σχόλια πελατών {fresh > 0 && <Badge className="ml-1">{fresh} νέα</Badge>}</p>
            <p className="text-sm text-muted-foreground">Από την εφαρμογή (Λογαριασμός → Πες μας τη γνώμη σου). Τα προβλήματα παραγγελιών έρχονται στην Υποστήριξη.</p>
          </div>
          {avg !== null && (
            <div className="text-right">
              <p className="text-2xl font-black tabular-nums">{avg.toFixed(1)} ★</p>
              <p className="text-xs text-muted-foreground">{rated.length} βαθμολογίες</p>
            </div>
          )}
        </div>
        {q.isLoading && <p className="text-sm text-muted-foreground">Φόρτωση…</p>}
        {!q.isLoading && rows.length === 0 && (
          <p className="text-sm text-muted-foreground rounded-lg border border-dashed border-border px-3 py-6 text-center">Κανένα σχόλιο ακόμα.</p>
        )}
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className={`rounded-lg border p-3 text-sm space-y-1.5 ${r.status === 'new' ? 'border-primary/40 bg-primary/5' : 'border-border'}`}>
              <div className="flex items-center gap-2 flex-wrap">
                {r.rating && <span className="text-amber-500 font-bold">{'★'.repeat(r.rating)}<span className="text-muted-foreground/40">{'★'.repeat(5 - r.rating)}</span></span>}
                <Badge variant="outline">{KIND[r.kind] ?? r.kind}</Badge>
                <span className="text-muted-foreground text-xs">{q.data?.names[r.user_id] || 'Πελάτης'}</span>
                <span className="ml-auto text-muted-foreground text-xs">
                  {new Date(r.created_at).toLocaleString('el-GR', { dateStyle: 'short', timeStyle: 'short' })}
                  {r.app_version ? ` · v${r.app_version}` : ''}
                </span>
              </div>
              {r.message && <p className="whitespace-pre-wrap">{r.message}</p>}
              <div className="flex gap-2">
                {r.status !== 'done' && <Button size="sm" variant="outline" onClick={() => void setStatus(r, 'done')}>Ολοκληρώθηκε</Button>}
                {r.status === 'new' && <Button size="sm" variant="ghost" onClick={() => void setStatus(r, 'seen')}>Το είδα</Button>}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
