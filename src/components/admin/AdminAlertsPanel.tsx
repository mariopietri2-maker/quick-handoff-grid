import { useMemo, useState } from 'react';
import { formatDistanceToNow, format } from 'date-fns';
import { el } from 'date-fns/locale';
import { AlertCircle, AlertTriangle, BellRing, CheckCircle2, Info, Loader2, RefreshCw, Send, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useAlertAlerts, type AlertRow } from '@/hooks/useAlertAlerts';

const severityMeta: Record<string, { label: string; cls: string; icon: any }> = {
  critical: { label: 'Κρίσιμο', cls: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30', icon: XCircle },
  error:    { label: 'Σφάλμα',  cls: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/30', icon: AlertTriangle },
  warn:     { label: 'Προσοχή', cls: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/30', icon: AlertCircle },
  info:     { label: 'Πληροφορία', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30', icon: Info },
};

const NOISE = new Set(['store_idle_open', 'daily_summary']);

function deliveryLabel(a: AlertRow): { label: string; cls: string } {
  if (a.sent_at) return { label: 'Στάλθηκε', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' };
  if (a.error === 'sending') return { label: 'Αποστολή…', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30' };
  if (a.error === 'no_webhook_url') return { label: 'Χωρίς webhook', cls: 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/30' };
  if (a.error) return { label: `Απέτυχε (${a.attempts}x)`, cls: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30' };
  return { label: 'Εκκρεμεί', cls: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/30' };
}

export default function AdminAlertsPanel() {
  const { alerts, loading, refresh } = useAlertAlerts();
  const [filter, setFilter] = useState('actionable');

  const rows = useMemo(() => {
    let list = alerts;
    if (filter === 'actionable') {
      list = alerts.filter((a) => !NOISE.has(a.event_type) && a.severity !== 'info');
    } else if (filter === 'all') {
      list = alerts;
    } else if (filter === 'failed') {
      list = alerts.filter((a) => !a.sent_at && !!a.error && a.error !== 'sending');
    } else if (filter === 'noise') {
      list = alerts.filter((a) => NOISE.has(a.event_type));
    }
    return list;
  }, [alerts, filter]);

  const actionableCount = alerts.filter((a) => !NOISE.has(a.event_type) && a.severity !== 'info').length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <BellRing className="h-5 w-5 text-amber-500" />
            Προβλήματα
            {actionableCount > 0 && (
              <Badge className="bg-red-500 text-white">{actionableCount}</Badge>
            )}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Εμφανίζονται μόνο θέματα που χρειάζονται ενέργεια. Οι ειδοποιήσεις «ανοιχτό χωρίς παραγγελίες» είναι κρυμμένες.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-[160px] h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="actionable">Χρειάζονται ενέργεια</SelectItem>
              <SelectItem value="failed">Αποτυχίες αποστολής</SelectItem>
              <SelectItem value="noise">Θόρυβος (idle / σύνοψη)</SelectItem>
              <SelectItem value="all">Όλα</SelectItem>
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={() => refresh()} disabled={loading} className="h-8">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span className="ml-1.5">Ανανέωση</span>
          </Button>
        </div>
      </div>

      {rows.length === 0 && !loading && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            <CheckCircle2 className="h-8 w-8 mx-auto mb-2 text-emerald-500" />
            Δεν υπάρχουν ενεργά προβλήματα.
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {rows.map((a) => {
          const sev = severityMeta[a.severity] ?? severityMeta.info;
          const SevIcon = sev.icon;
          const dl = deliveryLabel(a);
          return (
            <Card key={a.id} className={cn('border', a.severity === 'critical' && 'border-red-500/40')}>
              <CardContent className="p-3">
                <div className="flex items-start gap-2.5">
                  <SevIcon className={cn('h-4 w-4 mt-0.5 shrink-0', sev.cls.split(' ').find(c => c.startsWith('text-')))} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold">{a.title ?? a.event_type}</span>
                      <Badge variant="outline" className={cn('h-5 text-[10px]', sev.cls)}>{sev.label}</Badge>
                      <Badge variant="outline" className={cn('h-5 text-[10px]', dl.cls)}>{dl.label}</Badge>
                    </div>
                    {a.body && <p className="text-xs text-muted-foreground mt-1">{a.body}</p>}
                    <div className="flex items-center gap-2 mt-1.5 text-[11px] text-muted-foreground">
                      <span className="font-mono">{a.event_type}</span>
                      <span>·</span>
                      <span title={a.created_at ? format(new Date(a.created_at), 'dd/MM HH:mm') : ''}>
                        {a.created_at ? formatDistanceToNow(new Date(a.created_at), { addSuffix: true, locale: el }) : ''}
                      </span>
                      {a.error && a.error !== 'sending' && (
                        <>
                          <span>·</span>
                          <span className="truncate max-w-[280px] text-red-600 dark:text-red-400">{a.error}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {a.sent_at ? <Send className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> : null}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
