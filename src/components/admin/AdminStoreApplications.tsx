import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';

type AppRow = {
  id: string;
  shop_name: string;
  category: string | null;
  address: string;
  contact_name: string;
  phone: string;
  email: string;
  afm: string | null;
  self_delivery: boolean;
  notes: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reject_reason: string | null;
  store_id: string | null;
  created_at: string;
  stores: { is_active: boolean | null } | null;
};

const STATUS: Record<AppRow['status'], { label: string; cls: string }> = {
  pending: { label: 'Νέα', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  approved: { label: 'Εγκρίθηκε', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  rejected: { label: 'Απορρίφθηκε', cls: 'bg-muted text-muted-foreground' },
};

/** Store applications from fresh2go.gr/partners: approve (creates a hidden, closed store + owner login) or reject. */
export default function AdminStoreApplications() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});

  const apps = useQuery({
    queryKey: ['admin-store-applications'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('store_applications')
        .select('*, stores(is_active)')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as AppRow[];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-store-applications'] });

  const approve = async (a: AppRow) => {
    if (!confirm(`Έγκριση «${a.shop_name}»;\nΘα δημιουργηθεί κατάστημα (κρυφό και κλειστό) και λογαριασμός για ${a.email}.`)) return;
    setBusy(a.id);
    const { data, error } = await supabase.functions.invoke('approve-store-application', { body: { application_id: a.id } });
    setBusy(null);
    if (error || !data?.ok) {
      toast.error(`Αποτυχία έγκρισης: ${data?.detail || data?.error || error?.message || ''}`);
      return;
    }
    if (data.login_link) setLinks((l) => ({ ...l, [a.id]: data.login_link }));
    toast.success('Εγκρίθηκε. Στείλε στον ιδιοκτήτη τον σύνδεσμο σύνδεσης.');
    void refresh();
  };

  const reject = async (a: AppRow) => {
    const reason = prompt(`Απόρριψη «${a.shop_name}». Λόγος (προαιρετικά):`);
    if (reason === null) return;
    setBusy(a.id);
    const { error } = await (supabase as any).rpc('admin_reject_store_application', { p_id: a.id, p_reason: reason || null });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success('Απορρίφθηκε');
    void refresh();
  };

  const newLink = async (a: AppRow) => {
    if (!a.store_id) return;
    setBusy(a.id);
    const { data: st } = await (supabase as any).from('stores').select('owner_id').eq('id', a.store_id).maybeSingle();
    const { data, error } = await supabase.functions.invoke('admin-send-password-reset', {
      body: { user_id: st?.owner_id, redirectTo: 'https://fresh2go.gr/auth?reset=1&next=%2Fstore' },
    });
    setBusy(null);
    if (error || data?.error) return toast.error('Αποτυχία αποστολής');
    toast.success(`Στάλθηκε email ορισμού κωδικού στο ${a.email}`);
  };

  const setVisible = async (a: AppRow, on: boolean) => {
    if (!a.store_id) return;
    const { error } = await (supabase as any).from('stores').update({ is_active: on }).eq('id', a.store_id);
    if (error) return toast.error(error.message);
    toast.success(on ? 'Το κατάστημα φαίνεται στους πελάτες' : 'Το κατάστημα κρύφτηκε');
    void refresh();
  };

  const shareText = (a: AppRow, link: string) =>
    `Καλώς ήρθες στο Fresh2GO! Η αίτηση για το ${a.shop_name} εγκρίθηκε. Όρισε κωδικό εδώ: ${link}\nΜετά μπαίνεις στο https://fresh2go.gr/store με το email ${a.email}.`;

  const rows = apps.data ?? [];
  const pending = rows.filter((r) => r.status === 'pending').length;

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div>
          <p className="font-heading font-bold">Αιτήσεις καταστημάτων {pending > 0 && <Badge className="ml-1">{pending} νέες</Badge>}</p>
          <p className="text-sm text-muted-foreground">
            Από τη φόρμα «Γίνε συνεργάτης» (fresh2go.gr/partners). Η έγκριση φτιάχνει το κατάστημα κρυφό και κλειστό και λογαριασμό για τον ιδιοκτήτη.
            Όταν ανεβάσει μενού, άναψε «Φαίνεται στους πελάτες».
          </p>
        </div>

        {rows.length === 0 && !apps.isLoading && (
          <p className="text-sm text-muted-foreground rounded-lg border border-dashed border-border px-3 py-6 text-center">Καμία αίτηση ακόμα.</p>
        )}
        {apps.isLoading && <p className="text-sm text-muted-foreground">Φόρτωση…</p>}

        <div className="space-y-3">
          {rows.map((a) => {
            const link = links[a.id];
            return (
              <div key={a.id} className="rounded-lg border border-border p-3 text-sm space-y-2">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-base">{a.shop_name}</p>
                    <p className="text-muted-foreground">
                      {[a.category, a.address].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <Badge variant="outline" className={STATUS[a.status].cls}>{STATUS[a.status].label}</Badge>
                </div>
                <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                  <span>👤 {a.contact_name}</span>
                  <a className="underline" href={`tel:${a.phone}`}>📞 {a.phone}</a>
                  <a className="underline truncate" href={`mailto:${a.email}`}>✉️ {a.email}</a>
                  <span>ΑΦΜ: {a.afm || '—'}</span>
                  <span>Δική του διανομή: {a.self_delivery ? 'Ναι' : 'Όχι'}</span>
                  <span className="text-muted-foreground">{new Date(a.created_at).toLocaleString('el-GR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </div>
                {a.notes && <p className="rounded bg-muted px-2 py-1.5 whitespace-pre-wrap">{a.notes}</p>}
                {a.status === 'rejected' && a.reject_reason && <p className="text-muted-foreground">Λόγος: {a.reject_reason}</p>}

                {a.status === 'pending' && (
                  <div className="flex gap-2 pt-1">
                    <Button size="sm" disabled={busy === a.id} onClick={() => void approve(a)}>Έγκριση</Button>
                    <Button size="sm" variant="outline" disabled={busy === a.id} onClick={() => void reject(a)}>Απόρριψη</Button>
                  </div>
                )}

                {a.status === 'approved' && (
                  <div className="space-y-2 pt-1">
                    {link && (
                      <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2 space-y-2">
                        <p className="font-semibold text-emerald-900">Σύνδεσμος ορισμού κωδικού (στείλ’ τον τώρα, λήγει σύντομα)</p>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(shareText(a, link)); toast.success('Αντιγράφηκε'); }}>Αντιγραφή μηνύματος</Button>
                          <Button size="sm" variant="outline" asChild>
                            <a href={`viber://forward?text=${encodeURIComponent(shareText(a, link))}`}>Viber</a>
                          </Button>
                          <Button size="sm" variant="outline" asChild>
                            <a href={`sms:${a.phone}?&body=${encodeURIComponent(shareText(a, link))}`}>SMS</a>
                          </Button>
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2">
                        <Switch checked={!!a.stores?.is_active} onCheckedChange={(v) => void setVisible(a, v)} />
                        Φαίνεται στους πελάτες
                      </label>
                      <Button size="sm" variant="ghost" disabled={busy === a.id} onClick={() => void newLink(a)}>Email ορισμού κωδικού</Button>
                    </div>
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
