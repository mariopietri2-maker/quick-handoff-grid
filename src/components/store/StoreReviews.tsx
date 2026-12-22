import { useQuery } from '@tanstack/react-query';
import { Star, MessageSquare } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';

type Review = { id: string; rating: number; comment: string | null; created_at: string; order_id: string | null };

/** The store's customer ratings: average, how they split across 1–5 stars, and the latest comments.
 *  No customer names are shown. */
export default function StoreReviews({ storeId }: { storeId: string }) {
  const { data: reviews = [] } = useQuery({
    queryKey: ['store-reviews', storeId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('reviews')
        .select('id, rating, comment, created_at, order_id')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false })
        .limit(200);
      return (data ?? []) as Review[];
    },
  });

  const n = reviews.length;
  const avg = n ? reviews.reduce((s, r) => s + (r.rating || 0), 0) / n : 0;
  const split = [5, 4, 3, 2, 1].map((st) => ({ st, c: reviews.filter((r) => Math.round(r.rating) === st).length }));
  const comments = reviews.filter((r) => r.comment && r.comment.trim()).slice(0, 30);

  return (
    <Card className="mb-4">
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Star className="h-5 w-5 text-amber-500 fill-amber-500" />
          <h2 className="font-heading font-bold">Αξιολογήσεις πελατών</h2>
        </div>
        {n === 0 ? (
          <p className="text-sm text-muted-foreground">
            Δεν υπάρχουν αξιολογήσεις ακόμα. Οι πελάτες βαθμολογούν το κατάστημα μετά την παράδοση.
          </p>
        ) : (
          <>
            <div className="flex items-center gap-5">
              <div className="text-center">
                <p className="text-4xl font-heading font-bold leading-none">{avg.toFixed(1)}</p>
                <div className="flex mt-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} className={`h-3.5 w-3.5 ${i <= Math.round(avg) ? 'text-amber-500 fill-amber-500' : 'text-muted-foreground/40'}`} />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-1">{n} αξιολογήσεις</p>
              </div>
              <div className="flex-1 space-y-1">
                {split.map(({ st, c }) => (
                  <div key={st} className="flex items-center gap-2 text-xs">
                    <span className="w-3 text-right">{st}</span>
                    <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-amber-500" style={{ width: `${n ? (c / n) * 100 : 0}%` }} />
                    </div>
                    <span className="w-6 text-muted-foreground">{c}</span>
                  </div>
                ))}
              </div>
            </div>
            {comments.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                  <MessageSquare className="h-3.5 w-3.5" /> Σχόλια
                </p>
                {comments.map((r) => (
                  <div key={r.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <Star key={i} className={`h-3 w-3 ${i <= r.rating ? 'text-amber-500 fill-amber-500' : 'text-muted-foreground/40'}`} />
                        ))}
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(r.created_at).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                    <p className="text-sm mt-1.5 whitespace-pre-wrap">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
