import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/brand/Logo';
import { SEO } from '@/components/SEO';
import { supabase } from '@/integrations/supabase/client';

const INK = '#1C1917';
const MUTED = '#57534E';
const ORANGE = '#EA580C';
const CREAM = '#FFF7EC';
const LINE = '#E7DCCD';

const CATEGORIES = ['Πίτσα', 'Κρέπες', 'Σουβλάκια / Grill', 'Burger', 'Καφές', 'Γλυκά', 'Ασιατική', 'Μαγειρευτά', 'Άλλο'];

type Form = {
  shop_name: string;
  category: string;
  address: string;
  contact_name: string;
  phone: string;
  email: string;
  afm: string;
  self_delivery: boolean;
  notes: string;
};

const EMPTY: Form = {
  shop_name: '', category: '', address: '', contact_name: '', phone: '', email: '', afm: '', self_delivery: true, notes: '',
};

export default function PartnerApplyPage() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    const { error: err } = await (supabase as any).rpc('submit_store_application', {
      p_shop_name: form.shop_name,
      p_category: form.category,
      p_address: form.address,
      p_contact_name: form.contact_name,
      p_phone: form.phone,
      p_email: form.email,
      p_afm: form.afm || null,
      p_self_delivery: form.self_delivery,
      p_notes: form.notes || null,
    });
    setSending(false);
    if (err) {
      setError(err.message || 'Κάτι πήγε στραβά. Δοκίμασε ξανά.');
      return;
    }
    setDone(true);
    window.scrollTo({ top: 0 });
  };

  const field = 'w-full rounded-[14px] border-[1.5px] bg-white px-4 py-3 text-[17px] outline-none focus:border-[#EA580C]';
  const label = 'flex flex-col gap-1.5 font-bold text-[15px]';

  return (
    <div className="min-h-screen" style={{ background: CREAM, color: INK, fontFamily: "'Commissioner', 'DM Sans', system-ui, sans-serif" }}>
      <SEO
        title="Γίνε συνεργάτης — Fresh2GO Ιωάννινα"
        description="Βάλε το κατάστημά σου στο Fresh2GO. Δέξου παραγγελίες με ήχο, άλλαξε μενού και τιμές όποτε θες."
        path="/partners"
      />
      <header className="bg-white/95 border-b" style={{ borderColor: '#F1E7DA' }}>
        <nav className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <Link to="/" aria-label="Fresh2GO αρχική" style={{ color: INK }}>
            <Logo withWordmark size={36} />
          </Link>
          <div className="flex-1" />
          <Link to="/auth?next=%2Fstore" className="px-2 py-2 font-semibold hover:text-[#C2410C]">Είσοδος καταστήματος</Link>
        </nav>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {done ? (
          <div className="bg-white rounded-[24px] p-8 sm:p-10 flex flex-col gap-4">
            <span className="w-14 h-14 rounded-full flex items-center justify-center text-2xl font-black" style={{ background: '#DCFCE7', color: '#15803D' }}>✓</span>
            <h1 className="text-3xl font-black tracking-tight">Πήραμε την αίτησή σου</h1>
            <p className="text-lg leading-relaxed" style={{ color: MUTED }}>
              Θα σε πάρουμε τηλέφωνο στο {form.phone} μέσα σε 1–2 εργάσιμες. Μόλις εγκριθεί, θα λάβεις σύνδεσμο για να μπεις στην εφαρμογή καταστήματος και να ανεβάσεις το μενού σου.
            </p>
            <Link to="/" className="self-start rounded-full px-6 py-3 font-extrabold text-white" style={{ background: ORANGE }}>Επιστροφή στην αρχική</Link>
          </div>
        ) : (
          <>
            <p className="text-sm font-extrabold tracking-[0.1em]" style={{ color: '#C2410C' }}>ΓΙΑ ΚΑΤΑΣΤΗΜΑΤΑ</p>
            <h1 className="mt-2 font-black tracking-tight leading-[1.05] text-[clamp(2rem,5vw,3rem)]">Βάλε το μαγαζί σου στο Fresh2GO</h1>
            <ul className="mt-5 grid gap-2 text-[17px]" style={{ color: MUTED }}>
              <li>• Παραγγελίες με ήχο ειδοποίησης στο κινητό ή tablet σου</li>
              <li>• Αλλάζεις μενού, φωτογραφίες και τιμές όποτε θες</li>
              <li>• Κάνεις εσύ την παράδοση, πληρωμή με μετρητά ή κάρτα</li>
              <li>• Εβδομαδιαία εκκαθάριση με παραστατικό</li>
            </ul>

            <form onSubmit={submit} className="mt-8 bg-white rounded-[24px] p-6 sm:p-8 grid gap-5">
              <label className={label}>
                Όνομα καταστήματος *
                <input required maxLength={120} className={field} style={{ borderColor: LINE }} value={form.shop_name} onChange={(e) => set('shop_name', e.target.value)} />
              </label>
              <label className={label}>
                Τι σερβίρεις
                <select className={field} style={{ borderColor: LINE }} value={form.category} onChange={(e) => set('category', e.target.value)}>
                  <option value="">Διάλεξε…</option>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className={label}>
                Διεύθυνση καταστήματος *
                <input required maxLength={200} placeholder="π.χ. Ιωάννου Βηλαρά 1, Ιωάννινα" className={field} style={{ borderColor: LINE }} value={form.address} onChange={(e) => set('address', e.target.value)} />
              </label>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className={label}>
                  Υπεύθυνος *
                  <input required maxLength={120} autoComplete="name" className={field} style={{ borderColor: LINE }} value={form.contact_name} onChange={(e) => set('contact_name', e.target.value)} />
                </label>
                <label className={label}>
                  Κινητό *
                  <input required type="tel" inputMode="tel" autoComplete="tel" placeholder="69xxxxxxxx" className={field} style={{ borderColor: LINE }} value={form.phone} onChange={(e) => set('phone', e.target.value)} />
                </label>
                <label className={label}>
                  Email *
                  <input required type="email" autoComplete="email" className={field} style={{ borderColor: LINE }} value={form.email} onChange={(e) => set('email', e.target.value)} />
                </label>
                <label className={label}>
                  ΑΦΜ επιχείρησης
                  <input inputMode="numeric" maxLength={9} placeholder="9 ψηφία" className={field} style={{ borderColor: LINE }} value={form.afm} onChange={(e) => set('afm', e.target.value.replace(/\D/g, ''))} />
                </label>
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="font-bold text-[15px] mb-1.5">Κάνεις δική σου διανομή;</legend>
                <div className="flex gap-3">
                  {[true, false].map((v) => (
                    <button
                      key={String(v)}
                      type="button"
                      onClick={() => set('self_delivery', v)}
                      className="rounded-full px-5 py-2.5 font-bold border-[1.5px]"
                      style={form.self_delivery === v ? { background: '#FFEDD5', borderColor: ORANGE, color: '#C2410C' } : { borderColor: LINE }}
                    >
                      {v ? 'Ναι' : 'Όχι ακόμα'}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className={label}>
                Κάτι άλλο που πρέπει να ξέρουμε
                <textarea rows={3} maxLength={1000} className={field} style={{ borderColor: LINE }} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
              </label>

              {error && <p className="rounded-[12px] px-4 py-3 font-semibold" style={{ background: '#FEE2E2', color: '#B91C1C' }}>{error}</p>}

              <button type="submit" disabled={sending} className="rounded-full px-7 py-4 text-lg font-extrabold text-white disabled:opacity-60" style={{ background: ORANGE }}>
                {sending ? 'Αποστολή…' : 'Στείλε αίτηση'}
              </button>
              <p className="text-sm" style={{ color: MUTED }}>
                Τα στοιχεία χρησιμοποιούνται μόνο για να επικοινωνήσουμε μαζί σου. <Link to="/legal/privacy" className="underline">Απόρρητο</Link>
              </p>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
