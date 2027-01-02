import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Gift, Copy, Share2, Check } from 'lucide-react';
import { useCustomerReferral } from '@/hooks/useCustomerReferral';
import { toast } from 'sonner';

export function CustomerReferralCard() {
  const { invite, loading, applying, apply } = useCustomerReferral();
  const [copied, setCopied] = useState(false);
  const [friend, setFriend] = useState('');

  if (loading || !invite?.enabled || !invite.code) return null;

  const euro = Number(invite.reward_euro ?? 3).toFixed(0);
  const min = Number(invite.min_order ?? 10).toFixed(0);
  const shareUrl = `${window.location.origin}/auth?ref=${invite.code}`;
  const shareText = `Παράγγειλε φαγητό στα Γιάννενα με το Fresh2GO και πάρε €${euro} έκπτωση στην πρώτη σου παραγγελία (από €${min}) με τον κωδικό μου ${invite.code}. Βάλ' τον όταν φτιάξεις λογαριασμό ή στο καλάθι.`;

  const copy = () => {
    navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
    setCopied(true);
    toast.success('Αντιγράφηκε');
    setTimeout(() => setCopied(false), 2000);
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Fresh2GO', text: shareText, url: shareUrl });
      } catch {
        copy();
      }
    } else {
      copy();
    }
  };

  const useFriend = async () => {
    const r = await apply(friend);
    if (r.error) toast.error(r.error);
    else toast.success(`Ο κωδικός ${r.code} (−€${euro}) είναι δικός σου και μπαίνει μόνος του στο καλάθι, από €${min}.`);
  };

  return (
    <Card className="shadow-[var(--shadow-md)] border-primary/20 bg-gradient-to-br from-primary/10 to-transparent">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Gift className="h-5 w-5 text-primary" />
          <span className="font-heading font-semibold text-foreground">Κάλεσε φίλους · κερδίστε €{euro}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          Ο φίλος σου παίρνει €{euro} στην πρώτη του παραγγελία. Εσύ παίρνεις €{euro} μόλις την παραλάβει.
        </p>
        <div className="flex items-center gap-2">
          <div className="flex-1 bg-muted rounded-lg px-3 py-2 font-mono text-sm font-bold text-foreground tracking-wider text-center">
            {invite.code}
          </div>
          <Button size="sm" variant="outline" onClick={copy} className="shrink-0" aria-label="Αντιγραφή">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
          <Button size="sm" onClick={share} className="shrink-0" aria-label="Κοινοποίηση">
            <Share2 className="h-4 w-4" />
          </Button>
        </div>
        {invite.unused_code && (
          <p className="text-xs font-semibold text-primary">
            🎁 Έχεις κωδικό {invite.unused_code} (−€{euro}, από €{min}) · μπαίνει μόνος του στο καλάθι.
          </p>
        )}
        {invite.can_apply && (
          <div className="flex items-center gap-2 pt-2 border-t border-border">
            <Input
              value={friend}
              onChange={(e) => setFriend(e.target.value.toUpperCase())}
              placeholder="Κωδικός φίλου"
              className="h-9"
            />
            <Button size="sm" disabled={applying || friend.trim().length < 5} onClick={useFriend}>OK</Button>
          </div>
        )}
        {invite.invited > 0 && (
          <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
            <span className="text-muted-foreground">Ήρθαν {invite.invited} · παρήγγειλαν {invite.completed}</span>
            <span className="font-heading font-bold text-primary">+€{Number(invite.earned_euro).toFixed(0)}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
