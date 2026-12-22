import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Logo } from '@/components/brand/Logo';
import { useAuth } from '@/hooks/useAuth';
import { SEO } from '@/components/SEO';
import { supabase } from '@/integrations/supabase/client';
import { isStoreOpenNow, nextOpeningLabel } from '@/lib/store-hours';
import { useActiveAds } from '@/hooks/useActiveAds';

const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.freshdelivery.customer';

type PublicStore = {
  id: string;
  name: string | null;
  tagline: string | null;
  cover_image_url: string | null;
  image_url: string | null;
  covers_delivery_fee: boolean | null;
  delivery_fee: number | null;
  opening_hours: unknown;
  holiday_dates: string[] | null;
  status_override: string | null;
  pause_until: string | null;
};

const INK = '#1C1917';
const MUTED = '#57534E';
const ORANGE = '#EA580C';
const CREAM = '#FFF7EC';

const pill =
  'inline-flex items-center justify-center rounded-full font-extrabold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

const Index = () => {
  const navigate = useNavigate();
  const { user, isAdmin, isSupport } = useAuth();
  const [stores, setStores] = useState<PublicStore[]>([]);
  const { listAdByStore, banners: adBanners, log: logAd } = useActiveAds();
  // Sponsored stores (paid first place, then the free new-store boost) go first among open stores.
  const adRank = (id: string) => { const ad = listAdByStore.get(id); return !ad ? 2 : ad.product === 'top_list' ? 0 : 1; };
  const shownStores = [...stores].sort((a, b) => {
    const oa = isOpen(a) ? 0 : 1, ob = isOpen(b) ? 0 : 1;
    if (oa !== ob) return oa - ob;
    return adRank(a.id) - adRank(b.id);
  });
  const liveBanners = adBanners
    .map((ad) => ({ ad, store: stores.find((x) => x.id === ad.store_id) }))
    .filter((x): x is { ad: typeof adBanners[number]; store: PublicStore } => !!x.store);
  useEffect(() => {
    for (const s of stores) { const ad = listAdByStore.get(s.id); if (ad) logAd(ad.id, 'view'); }
    for (const b of liveBanners) logAd(b.ad.id, 'view');
  }); // logAd only sends each view once per page load
  const scrollToStores = () =>
    document.getElementById('stores')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // Coming back from a store page lands on /#stores: show the store list.
  useEffect(() => {
    if (window.location.hash !== '#stores' || stores.length === 0) return;
    requestAnimationFrame(() => document.getElementById('stores')?.scrollIntoView({ block: 'start' }));
  }, [stores.length]);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase as any)
        .from('stores_public')
        .select('id,name,tagline,cover_image_url,image_url,covers_delivery_fee,delivery_fee,opening_hours,holiday_dates,status_override,pause_until')
        .eq('is_active', true)
        .order('name')
        .limit(12);
      const rows = (data ?? []) as PublicStore[];
      // Open stores first.
      rows.sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)));
      setStores(rows);
    })();
  }, []);

  const storeNames = stores.map((s) => s.name).filter(Boolean) as string[];
  const storesSentence =
    storeNames.length === 0
      ? 'Παράγγειλε από τα αγαπημένα σου μαγαζιά.'
      : storeNames.length === 1
        ? `Παράγγειλε από ${storeNames[0]}.`
        : `Παράγγειλε από ${storeNames.slice(0, -1).join(', ')} και ${storeNames[storeNames.length - 1]}.`;

  return (
    <div className="min-h-screen overflow-x-hidden" style={{ background: CREAM, color: INK, fontFamily: "'Commissioner', 'DM Sans', system-ui, sans-serif" }}>
      <SEO
        title="Fresh2GO — Φαγητό από τα αγαπημένα σου μαγαζιά στα Ιωάννινα"
        description="Παράγγειλε από τα μαγαζιά των Ιωαννίνων. Πλήρωσε με μετρητά ή κάρτα και δες σε ποιο στάδιο είναι η παραγγελία σου."
        path="/"
      />

      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b" style={{ borderColor: '#F1E7DA' }}>
        <nav className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-2 sm:gap-4" aria-label="Κύριο μενού">
          <Link to="/" aria-label="Fresh2GO αρχική" style={{ color: INK }}>
            <Logo withWordmark size={36} />
          </Link>
          <div className="flex-1" />
          <a href="#stores" className="hidden sm:inline px-2 py-2 font-semibold hover:text-[#C2410C]">Καταστήματα</a>
          <a href="#partners" className="hidden md:inline px-2 py-2 font-semibold hover:text-[#C2410C]">Για καταστήματα</a>
          <button type="button" onClick={() => navigate(user ? '/orders' : '/auth')} className="px-2 py-2 font-semibold hover:text-[#C2410C]">
            {user ? 'Οι παραγγελίες μου' : 'Σύνδεση'}
          </button>
          <button type="button" onClick={scrollToStores} className={`${pill} px-5 py-2.5 text-white hover:bg-[#C2410C]`} style={{ background: ORANGE }}>
            Παράγγειλε
          </button>
        </nav>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-12 flex flex-wrap items-center gap-12">
        <div className="flex-[999_1_460px] min-w-0 flex flex-col gap-5">
          <p className="text-sm font-extrabold tracking-[0.1em]" style={{ color: '#C2410C' }}>ΙΩΑΝΝΙΝΑ</p>
          <h1 className="font-black tracking-tight leading-[1.02] text-[clamp(2.5rem,6vw,4.25rem)]">
            Τα αγαπημένα σου μαγαζιά, στην πόρτα σου.
          </h1>
          <p className="text-lg sm:text-xl leading-relaxed max-w-xl" style={{ color: MUTED }}>
            {storesSentence} Πλήρωσε με μετρητά ή κάρτα και δες σε ποιο στάδιο είναι η παραγγελία σου.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={scrollToStores} className={`${pill} px-7 py-4 text-lg text-white hover:bg-[#C2410C]`} style={{ background: ORANGE }}>
              Δες τα καταστήματα
            </button>
            <a href="#app" className={`${pill} px-6 py-4 text-lg bg-white border-[1.5px] hover:border-[#EA580C]`} style={{ borderColor: '#E7DCCD', color: INK }}>
              Κατέβασε την εφαρμογή
            </a>
          </div>
          {(isAdmin || isSupport) && (
            <div className="flex flex-wrap gap-3 text-sm font-semibold">
              {isAdmin && <Link to="/admin" className="underline" style={{ color: '#C2410C' }}>Admin</Link>}
              <Link to="/support" className="underline" style={{ color: '#C2410C' }}>Υποστήριξη</Link>
            </div>
          )}
        </div>
        <div className="flex-[1_1_360px] flex justify-center gap-4 py-3" aria-hidden="true">
          <PhoneShot src="/brand/screens/home.jpg" tilt={-4} />
          <PhoneShot src="/brand/screens/store.jpg" tilt={4} drop />
        </div>
      </section>

      {/* Stores */}
      <section id="stores" className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-14 scroll-mt-20">
        <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-6">Καταστήματα</h2>
        {liveBanners.length > 0 && (
          <div className="mb-6 flex gap-4 overflow-x-auto pb-1">
            {liveBanners.map(({ ad, store }) => {
              const img = ad.image_url || store.cover_image_url || store.image_url;
              return (
                <Link
                  key={ad.id}
                  to={`/restaurant/${store.id}`}
                  onClick={() => logAd(ad.id, 'click')}
                  className="relative shrink-0 w-[320px] sm:w-[420px] aspect-[16/7] rounded-[22px] overflow-hidden"
                  style={{ background: '#FFEDD5' }}
                >
                  {img && <img src={img} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />}
                  <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0.1) 60%, transparent)' }} />
                  <span className="absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-extrabold bg-white" style={{ color: INK }}>Χορηγούμενο</span>
                  {!isOpen(store) && (
                    <span className="absolute right-3 top-3 rounded-full px-3 py-1 text-xs font-extrabold text-white" style={{ background: 'rgba(28,25,23,0.85)' }}>
                      {nextOpeningLabel(store.opening_hours) ? `Κλειστό · ${nextOpeningLabel(store.opening_hours)}` : 'Κλειστό'}
                    </span>
                  )}
                  <div className="absolute left-4 right-4 bottom-3 text-white">
                    <p className="text-xl font-extrabold leading-tight">{ad.headline || store.name}</p>
                    <p className="text-sm opacity-90">{store.name}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
        <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(280px,1fr))]">
          {shownStores.map((s) => {
            const img = s.cover_image_url || s.image_url;
            const free = s.covers_delivery_fee || !s.delivery_fee || s.delivery_fee <= 0;
            const open = isOpen(s);
            const opensAt = !open && s.status_override === 'open' ? nextOpeningLabel(s.opening_hours) : null;
            const listAd = listAdByStore.get(s.id);
            return (
              <Link
                key={s.id}
                to={`/restaurant/${s.id}`}
                onClick={() => { if (listAd) logAd(listAd.id, 'click'); }}
                className="block bg-white rounded-[22px] overflow-hidden hover:shadow-lg transition-shadow"
                style={{ color: INK, opacity: open ? 1 : 0.7 }}
              >
                <div className="relative w-full aspect-[16/7]" style={{ background: '#FFEDD5' }}>
                  {img && <img src={img} alt="" loading="lazy" className="w-full h-full object-cover" style={open ? undefined : { filter: 'grayscale(1)' }} />}
                  {listAd && (
                    <span className={`absolute ${open ? 'left-3' : 'right-3'} top-3 rounded-full px-3 py-1 text-xs font-extrabold bg-white`} style={{ color: INK }}>
                      {listAd.product === 'new_store' ? 'Νέο στο Fresh2GO' : 'Χορηγούμενο'}
                    </span>
                  )}
                  {!open && (
                    <span className="absolute left-3 top-3 rounded-full px-3 py-1 text-sm font-extrabold text-white" style={{ background: 'rgba(28,25,23,0.85)' }}>
                      {opensAt ? `Κλειστό · ${opensAt}` : 'Κλειστό'}
                    </span>
                  )}
                </div>
                <div className="px-5 py-4 flex flex-col gap-1">
                  <p className="text-xl font-extrabold">{s.name}</p>
                  <p style={{ color: MUTED }}>
                    {[s.tagline, free ? 'Δωρεάν παράδοση' : `Παράδοση €${Number(s.delivery_fee).toFixed(2)}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </Link>
            );
          })}
          {stores.length === 0 && (
            <div className="rounded-[22px] bg-white p-6" style={{ color: MUTED }}>Φόρτωση καταστημάτων…</div>
          )}
        </div>
      </section>

      {/* How it works */}
      <section className="bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-7">Πώς δουλεύει</h2>
          <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(230px,1fr))]">
            {[
              ['Διάλεξε μαγαζί', 'Μενού με φωτογραφίες και τις τιμές του καταστήματος.'],
              ['Πλήρωσε όπως θες', 'Μετρητά στην πόρτα ή κάρτα μέσα στην εφαρμογή.'],
              ['Έρχεται από το μαγαζί', 'Το κατάστημα την ετοιμάζει και τη φέρνει. Βλέπεις κάθε βήμα.'],
            ].map(([title, text], i) => (
              <div key={title} className="flex flex-col gap-2.5">
                <span className="w-12 h-12 rounded-[14px] flex items-center justify-center text-xl font-black" style={{ background: '#FFEDD5', color: '#C2410C' }}>
                  {i + 1}
                </span>
                <h3 className="text-xl font-extrabold">{title}</h3>
                <p className="text-[17px] leading-relaxed" style={{ color: MUTED }}>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* App download */}
      <section id="app" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 scroll-mt-20">
        <div className="rounded-[28px] p-8 sm:p-10 flex flex-wrap items-center gap-6 text-white" style={{ background: ORANGE }}>
          <div className="flex-[999_1_380px] min-w-0">
            <h2 className="text-3xl font-black tracking-tight mb-2">Κατέβασε την εφαρμογή</h2>
            <p className="text-lg" style={{ color: '#FFF7ED' }}>Ειδοποιήσεις για κάθε βήμα της παραγγελίας σου.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={PLAY_URL} target="_blank" rel="noopener noreferrer" className="rounded-[14px] px-6 py-3.5 font-extrabold text-white hover:opacity-90" style={{ background: '#171412' }}>
              Google Play
            </a>
            <span className="rounded-[14px] px-6 py-3.5 font-extrabold text-white" style={{ background: 'rgba(23,20,18,0.25)' }}>
              iPhone · σύντομα
            </span>
          </div>
        </div>
      </section>

      {/* Partners */}
      <section id="partners" className="text-white scroll-mt-20" style={{ background: '#171412' }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 flex flex-wrap items-center gap-6">
          <div className="flex-[999_1_380px] min-w-0 flex flex-col gap-2.5">
            <h2 className="text-3xl font-black tracking-tight">Έχεις μαγαζί στα Ιωάννινα;</h2>
            <p className="text-lg leading-relaxed" style={{ color: '#D6D3D1' }}>
              Δέξου παραγγελίες από το Fresh2GO με ήχο ειδοποίησης, άλλαξε το μενού και τις τιμές σου όποτε θες, και κάνε εσύ την παράδοση.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/partners" className={`${pill} px-7 py-4 text-lg hover:opacity-90`} style={{ background: '#FDE68A', color: '#171412' }}>
              Γίνε συνεργάτης
            </Link>
            <button type="button" onClick={() => navigate('/store')} className={`${pill} px-6 py-4 text-lg border border-white/30 hover:bg-white/10`}>
              Είσοδος καταστήματος
            </button>
          </div>
        </div>
      </section>

      {/* ─── FOOTER ─── */}
      <footer className="border-t border-white/10" style={{ background: '#0B0B0D' }}>
        <div className="max-w-6xl mx-auto px-4 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-sm">
            <div>
              <h4 className="font-semibold text-white mb-3">Fresh2GO</h4>
              <ul className="space-y-2 text-white/55">
                <li><Link to="/presentation" className="hover:text-[#F29912]">Παρουσίαση</Link></li>
                <li><Link to="/download" className="hover:text-[#F29912]">Κατέβασε την εφαρμογή</Link></li>
                <li><a href="mailto:support@fresh2go.gr" className="hover:text-[#F29912]">Επικοινωνία</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-3">Για συνεργάτες</h4>
              <ul className="space-y-2 text-white/55">
                <li><Link to="/partners" className="hover:text-[#F29912]">Είμαι κατάστημα</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-3">Νομικά</h4>
              <ul className="space-y-2 text-white/55">
                <li><Link to="/legal/terms" className="hover:text-[#F29912]">Όροι Χρήσης</Link></li>
                <li><Link to="/legal/privacy" className="hover:text-[#F29912]">Απόρρητο</Link></li>
                <li><Link to="/legal/refunds" className="hover:text-[#F29912]">Επιστροφές</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-3">Εφαρμογή</h4>
              <div className="flex flex-col gap-2">
                <a href="https://play.google.com/store" target="_blank" rel="noreferrer" className="inline-flex items-center justify-center rounded-lg bg-white/10 px-3 py-2 text-xs text-white hover:bg-white/20">Google Play</a>
              </div>
            </div>
          </div>
          <div className="mt-10 pt-6 border-t border-white/10 text-center text-xs text-white/40">
            © 2026 Fresh2GO. Με ❤️ για την Ελλάδα.
          </div>
        </div>
      </footer>
    </div>
  );
};

function isOpen(s: PublicStore) {
  return isStoreOpenNow(s.opening_hours, s.holiday_dates, s.status_override, new Date(), s.pause_until);
}

function PhoneShot({ src, tilt, drop = false }: { src: string; tilt: number; drop?: boolean }) {
  return (
    <div
      className="w-[180px] sm:w-[210px] aspect-[210/456] rounded-[36px] p-[7px] shrink-0"
      style={{
        background: '#1C1917',
        transform: `rotate(${tilt}deg)${drop ? ' translateY(28px)' : ''}`,
        boxShadow: '0 24px 50px rgba(120,53,15,0.22)',
      }}
    >
      <img src={src} alt="" className="w-full h-full object-cover object-top rounded-[30px] block" />
    </div>
  );
}

export default Index;
