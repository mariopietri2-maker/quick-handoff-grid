import { Power } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { nextOpeningLabel, type OpeningHours } from '@/lib/store-hours';

interface Props {
  /** Open per the weekly schedule only (no manual override). */
  scheduleOpen: boolean;
  /** stores.status_override — 'open' | 'closed' | null. */
  statusOverride: string | null;
  openingHours: OpeningHours | unknown;
  holidayDates?: string[] | null;
  isActive: boolean | null;
  /** stores.auto_close_at — when the store closes by itself. */
  autoCloseAt?: string | null;
  /** Persist the next override (null = follow schedule). */
  onChange: (override: string | null) => void;
}

/**
 * Prominent manual open/closed switch for store owners.
 * Effective status = schedule, unless the owner left a manual override:
 *   'open'   → force open now (works even outside schedule hours)
 *   'closed' → force closed now
 *   null     → follow the weekly schedule
 */
export function StoreOpennessToggle({
  scheduleOpen,
  statusOverride,
  openingHours,
  holidayDates,
  isActive,
  autoCloseAt,
  onChange,
}: Props) {
  const effectiveOpen = statusOverride === 'open' && isActive !== false;

  const handleToggle = (target: boolean) => {
    onChange(target ? 'open' : 'closed');
  };

  const sub = (() => {
    if (isActive === false) return 'Απενεργοποιημένο από τη διαχείριση';
    if (statusOverride === 'open') {
      const t = autoCloseAt ? new Date(autoCloseAt) : null;
      return t && !Number.isNaN(t.getTime())
        ? `Οι πελάτες παραγγέλνουν · κλείνει αυτόματα στις ${t.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Athens' })}`
        : 'Ανοιχτό — οι πελάτες μπορούν να παραγγείλουν';
    }
    return 'Κλειστό. Πάτα για να ανοίξεις — δεν ανοίγει μόνο του';
  })();

  return (
    <Card className="mb-4 shadow-[0_1px_2px_rgba(15,23,42,.05),0_8px_24px_-12px_rgba(15,23,42,.12)]">
      <CardContent className="p-4 flex items-center gap-3">
        <div
          className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
            effectiveOpen ? 'bg-emerald-500/10' : 'bg-muted'
          }`}
        >
          <Power className={`h-5 w-5 ${effectiveOpen ? 'text-emerald-600' : 'text-muted-foreground'}`} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-heading font-semibold text-foreground">
            {effectiveOpen ? 'Ανοιχτό για παραγγελίες' : 'Κλειστό'}
          </p>
          <p className="text-xs text-muted-foreground">{sub}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant={effectiveOpen ? 'default' : 'secondary'}>
            {effectiveOpen ? 'OPEN' : 'CLOSED'}
          </Badge>
          <Switch
            checked={effectiveOpen}
            onCheckedChange={handleToggle}
            disabled={isActive === false}
            aria-label="Ανοιχτό / Κλειστό καταστήματος"
          />
        </div>
      </CardContent>
    </Card>
  );
}