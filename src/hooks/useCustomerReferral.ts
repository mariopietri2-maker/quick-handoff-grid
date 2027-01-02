import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

/** Invite-a-friend status (get_my_invite RPC): €3 for the friend, €3 for you after their first order. */
export interface InviteStatus {
  enabled: boolean;
  code: string | null;
  reward_euro: number;
  min_order: number;
  invited: number;
  completed: number;
  earned_euro: number;
  can_apply: boolean;
  unused_code: string | null;
}

const PENDING_KEY = 'f2g_pending_invite';

/** Invite codes the server makes: F2G and six letters or digits. */
export const isInviteCode = (code: string) => /^F2G[A-Z0-9]{6}$/i.test(code.trim());

export function pendingInvite(): string {
  try { return localStorage.getItem(PENDING_KEY) ?? ''; } catch { return ''; }
}

/** A friend's code → the new customer's own gift code, or why the server refused it. */
export async function redeemInvite(code: string): Promise<{ code?: string; error?: string }> {
  const { data, error } = await (supabase as any).rpc('apply_invite_code', { p_code: code.trim() });
  // Used or refused for good: don't try the same link again.
  if (!error || error.code === 'P0001') {
    try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
  }
  if (error) return { error: error.message };
  return { code: (data as { code?: string })?.code };
}

/** Remember ?ref=CODE from an invite link until the visitor has an account. */
export function rememberInviteFromUrl() {
  try {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref && /^[A-Za-z0-9-]{5,20}$/.test(ref)) localStorage.setItem(PENDING_KEY, ref.toUpperCase());
  } catch { /* ignore */ }
}

export function useCustomerReferral() {
  const { user } = useAuth();
  const [invite, setInvite] = useState<InviteStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    const { data } = await (supabase as any).rpc('get_my_invite');
    setInvite((data as InviteStatus) ?? null);
    setLoading(false);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = useCallback(async (code: string): Promise<{ code?: string; error?: string }> => {
    setApplying(true);
    const res = await redeemInvite(code);
    setApplying(false);
    if (!res.error) await refresh();
    return res;
  }, [refresh]);

  useEffect(() => { refresh(); }, [refresh]);

  // Invite link opened before sign-up → apply it once the new customer is signed in.
  useEffect(() => {
    if (!invite?.can_apply) return;
    const pending = pendingInvite();
    if (pending && pending !== invite.code) {
      apply(pending).catch(() => undefined);
    }
  }, [invite?.can_apply]); // eslint-disable-line react-hooks/exhaustive-deps

  return { invite, loading, applying, apply, refresh };
}
