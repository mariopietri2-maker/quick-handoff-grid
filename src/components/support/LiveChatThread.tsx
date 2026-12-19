import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { openRealtimeChannel } from '@/lib/realtime-channel';
import { useAuth } from '@/hooks/useAuth';
import { Loader2, Send, Package, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface LiveMessage {
  id: string;
  driver_id: string | null;
  customer_id: string | null;
  store_id?: string | null;
  order_id?: string | null;
  sender_id: string;
  sender_role: string;
  topic?: string | null;
  message: string;
  created_at: string;
}

const ROLE_LABELS: Record<string, string> = {
  support: 'Υποστήριξη',
  admin: 'Διαχειριστής',
  driver: 'Οδηγός',
  customer: 'Πελάτης',
  store: 'Κατάστημα',
  bot: 'Βοηθός',
};

export const TOPIC_LABELS: Record<string, string> = {
  late_delivery: 'Αργεί η παραγγελία',
  missing_items: 'Λείπει προϊόν',
  wrong_order: 'Λάθος προϊόν',
  quality: 'Πρόβλημα με το φαγητό',
  refund: 'Χρέωση / επιστροφή',
  cancel_order: 'Θέλει ακύρωση',
  address_issue: 'Διεύθυνση',
  driver_issue: 'Οδηγός',
  payment: 'Πληρωμή / κάρτα',
  account: 'Λογαριασμός',
  app_issue: 'Εφαρμογή',
  other: 'Άλλο',
};

type CannedReply = { id: string; label: string; body: string };

interface LiveChatThreadProps {
  /** Exactly one of driverId / customerId / storeId identifies the channel. */
  driverId?: string | null;
  customerId?: string | null;
  storeId?: string | null;
  orderId?: string | null;
  viewerRole: 'support' | 'admin' | 'driver' | 'customer' | 'store';
  /** Read-only when the session is closed. */
  disabled?: boolean;
  onReopen?: () => void;
  title?: string;
  subtitle?: string;
  className?: string;
}

export function LiveChatThread({
  driverId,
  customerId,
  storeId,
  orderId,
  viewerRole,
  disabled = false,
  onReopen,
  title,
  subtitle,
  className,
}: LiveChatThreadProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [sessionClosed, setSessionClosed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sendingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isStaff = viewerRole === 'admin' || viewerRole === 'support';
  const [canned, setCanned] = useState<CannedReply[]>([]);
  useEffect(() => {
    if (!isStaff) return;
    void (supabase as any)
      .from('canned_replies')
      .select('id, label, body')
      .order('sort_order', { ascending: true })
      .limit(20)
      .then(({ data }: { data: CannedReply[] | null }) => setCanned(data ?? []));
  }, [isStaff]);

  const participantId = driverId ?? customerId ?? storeId;
  const topic = messages.find((m) => m.topic)?.topic ?? null;
  const effectivelyDisabled = disabled || sessionClosed;

  useEffect(() => {
    if (!participantId) return;
    let active = true;
    setLoading(true);

    const load = async () => {
      let q: any = (supabase as any).from('live_chat_messages').select('*').order('created_at', { ascending: true });
      if (driverId) q = q.eq('driver_id', driverId);
      else if (storeId) q = q.eq('store_id', storeId);
      else q = q.eq('customer_id', customerId);
      const { data } = await q.limit(200);
      if (active) {
        setMessages((data ?? []) as LiveMessage[]);
        setLoading(false);
      }
    };
    load();

    const filter = driverId
      ? `driver_id=eq.${driverId}`
      : storeId
        ? `store_id=eq.${storeId}`
        : `customer_id=eq.${customerId}`;
    const channel = openRealtimeChannel(`live-thread-${participantId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'live_chat_messages', filter },
        (payload) => {
          const incoming = payload.new as LiveMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            // Drop optimistic temp bubble for the same sender+text (was causing double messages)
            const withoutOptimistic = prev.filter(
              (m) =>
                !(
                  m.id.startsWith('tmp-') &&
                  m.sender_id === incoming.sender_id &&
                  m.message === incoming.message
                ),
            );
            if (withoutOptimistic.some((m) => m.id === incoming.id)) return withoutOptimistic;
            return [...withoutOptimistic, incoming];
          });
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [driverId, customerId, storeId, participantId]);


  useEffect(() => {
    if (!participantId) return;
    let active = true;
    const applyStatus = (status: string | null | undefined) => {
      if (!active) return;
      setSessionClosed(status === 'closed');
    };
    const loadSession = async () => {
      let q: any = (supabase as any)
        .from('live_chat_sessions')
        .select('id, status, closed_at')
        .order('created_at', { ascending: false })
        .limit(1);
      if (driverId) q = q.eq('driver_id', driverId);
      else if (storeId) q = q.eq('store_id', storeId);
      else q = q.eq('customer_id', customerId);
      const { data } = await q.maybeSingle();
      applyStatus((data as { status?: string } | null)?.status ?? null);
    };
    void loadSession();
    const filter = driverId
      ? `driver_id=eq.${driverId}`
      : storeId
        ? `store_id=eq.${storeId}`
        : `customer_id=eq.${customerId}`;
    const channel = openRealtimeChannel(`live-session-${participantId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_chat_sessions', filter },
        (payload) => {
          const row = (payload.new ?? payload.old) as { status?: string } | null;
          if (row?.status) applyStatus(row.status);
          else void loadSession();
        },
      )
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [driverId, customerId, storeId, participantId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    const msg = text.trim();
    if (!msg || !user || !participantId || sending || sendingRef.current || effectivelyDisabled) return;
    sendingRef.current = true;
    setSending(true);
    const tempId = `tmp-${crypto.randomUUID()}`;
    const optimistic: LiveMessage = {
      id: tempId,
      driver_id: driverId ?? null,
      customer_id: customerId ?? null,
      store_id: storeId ?? null,
      order_id: orderId ?? null,
      sender_id: user.id,
      sender_role: viewerRole,
      message: msg,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setText('');
    const { data, error } = await (supabase as any)
      .from('live_chat_messages')
      .insert({
        driver_id: driverId ?? null,
        customer_id: customerId ?? null,
        store_id: storeId ?? null,
        order_id: orderId ?? null,
        sender_id: user.id,
        sender_role: viewerRole,
        message: msg,
      })
      .select('*')
      .single();
    setSending(false);
    sendingRef.current = false;
    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setText(msg);
      const errText = String(error.message || error).toLowerCase();
      if (errText.includes('closed') || errText.includes('κλειστ')) {
        setSessionClosed(true);
      }
      return;
    }
    if (data) {
      const real = data as LiveMessage;
      setMessages((prev) => {
        const cleaned = prev.filter((m) => m.id !== tempId && m.id !== real.id);
        return [...cleaned, real];
      });
    }
  };

  return (
    <div className={cn('flex flex-col min-h-0', className)}>
      {(title || subtitle || orderId) && (
        <div className="shrink-0 border-b bg-card/70 px-3 py-2 flex items-center gap-2">
          <div className="flex-1 min-w-0">
            {title && <p className="font-heading font-bold text-sm truncate">{title}</p>}
            {subtitle && <p className="text-[10px] text-muted-foreground truncate">{subtitle}</p>}
            {orderId && (
              <p className="text-[10px] text-muted-foreground truncate flex items-center gap-1">
                <Package className="h-3 w-3" /> Παραγγελία #{orderId.slice(0, 8)}
              </p>
            )}
            {topic && (
              <p className="text-[10px] text-primary font-bold truncate flex items-center gap-1">
                <Tag className="h-3 w-3" /> {TOPIC_LABELS[topic] ?? topic}
              </p>
            )}
          </div>
        </div>
      )}

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 scrollbar-thin">
        {loading ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <p className="text-center text-xs text-muted-foreground py-8">
            Καμία συνομιλία ακόμα. Στείλτε το πρώτο μήνυμα.
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[78%] rounded-2xl px-3.5 py-2',
                    mine ? 'bg-primary text-primary-foreground rounded-br-sm' : 'bg-muted text-foreground rounded-bl-sm',
                  )}
                >
                  <p className="text-sm whitespace-pre-wrap break-words">{m.message}</p>
                  <p
                    className={cn(
                      'text-[10px] mt-1 flex items-center gap-1',
                      mine ? 'text-primary-foreground/70' : 'text-muted-foreground',
                    )}
                  >
                    {ROLE_LABELS[m.sender_role] ?? m.sender_role}
                    {' · '}
                    {format(new Date(m.created_at), 'HH:mm')}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {effectivelyDisabled ? (
        <div className="shrink-0 border-t bg-card p-3 space-y-2">
          <p className="text-center text-xs text-muted-foreground">
            Η συνομιλία έκλεισε από την υποστήριξη — μόνο για ανάγνωση.
          </p>
          {onReopen && (viewerRole === 'customer' || viewerRole === 'driver' || viewerRole === 'store') && (
            <Button type="button" className="w-full h-10 text-sm font-bold" onClick={() => onReopen()}>
              Ξεκίνα νέα συνομιλία
            </Button>
          )}
        </div>
      ) : (
        <div className="shrink-0 border-t bg-card">
        {isStaff && canned.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto px-2 pt-2 scrollbar-thin">
            {canned.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.body}
                onClick={() => { setText(c.body); inputRef.current?.focus(); }}
                className="shrink-0 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-semibold hover:bg-muted"
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
        <div className="p-2 flex items-center gap-2">
          <Input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Γράψτε ένα μήνυμα..."
            className="h-10 text-sm bg-muted/40 border-0 focus-visible:ring-1"
          />
          <Button size="icon" onClick={() => void send()} disabled={sending || !text.trim()} className="h-10 w-10 shrink-0">
            <Send className="h-4 w-4" />
          </Button>
        </div>
        </div>
      )}
    </div>
  );
}
