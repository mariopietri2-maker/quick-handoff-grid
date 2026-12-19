import { useEffect, useState } from 'react';
import { BellRing, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { playOrderSound, unlockAudio, startStoreKeepAlive } from '@/lib/notifications';
import { loadStoreSoundPrefs } from '@/lib/store-sound-prefs';

/**
 * Browsers block sound until someone taps the page (after every reload).
 * A kitchen tablet left untouched would stay silent on new orders, so this
 * card stays big and obvious until sound is actually allowed, then shrinks
 * to a small "test sound" row.
 */
function hasTapped(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua ? ua.hasBeenActive : false;
}

export function StoreSoundCheck({
  notificationsOn,
  onEnableNotifications,
}: {
  notificationsOn: boolean;
  onEnableNotifications: () => Promise<void> | void;
}) {
  const [tapped, setTapped] = useState(hasTapped);
  const chimeOn = loadStoreSoundPrefs().orderChimeEnabled;

  useEffect(() => {
    if (tapped) return;
    const mark = () => setTapped(true);
    window.addEventListener('pointerdown', mark, { passive: true });
    window.addEventListener('keydown', mark);
    return () => {
      window.removeEventListener('pointerdown', mark);
      window.removeEventListener('keydown', mark);
    };
  }, [tapped]);

  const testSound = () => {
    unlockAudio();
    startStoreKeepAlive();
    playOrderSound(loadStoreSoundPrefs().orderVolume);
  };

  const enableAll = async () => {
    testSound();
    setTapped(true);
    if (!notificationsOn) await onEnableNotifications();
  };

  if (!tapped || !notificationsOn) {
    return (
      <button
        type="button"
        onClick={() => void enableAll()}
        className="w-full mb-3 flex items-center gap-3 rounded-2xl border-2 border-amber-500 bg-amber-500/15 p-4 text-left active:scale-[0.99] transition"
      >
        <span className="h-12 w-12 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
          <BellRing className="h-6 w-6" />
        </span>
        <span className="min-w-0">
          <span className="block font-heading font-extrabold text-base text-foreground">
            Πάτα εδώ για να ακούς τις νέες παραγγελίες
          </span>
          <span className="block text-sm text-muted-foreground">
            {!tapped
              ? 'Ο ήχος είναι κλειστός μέχρι να πατήσεις την οθόνη.'
              : 'Ενεργοποίησε και τις ειδοποιήσεις για όταν η σελίδα είναι κλειστή.'}
          </span>
        </span>
      </button>
    );
  }

  return (
    <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
      <span className="flex items-center gap-2 text-sm font-heading">
        {chimeOn ? (
          <Volume2 className="h-4 w-4 text-emerald-600" />
        ) : (
          <VolumeX className="h-4 w-4 text-destructive" />
        )}
        {chimeOn ? 'Ήχος & ειδοποιήσεις ενεργά' : 'Ο ήχος παραγγελιών είναι κλειστός (Ρυθμίσεις)'}
      </span>
      <Button size="sm" variant="outline" className="h-8 font-heading" onClick={testSound}>
        Δοκιμή ήχου
      </Button>
    </div>
  );
}
