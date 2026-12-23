import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Logo } from '@/components/brand/Logo';
import { useAuth } from '@/hooks/useAuth';
import { SEO } from '@/components/SEO';
import { supabase } from '@/integrations/supabase/client';
import { isStoreOpenNow, nextOpeningLabel } from '@/lib/store-hours';
import { useActiveAds } from '@/hooks/useActiveAds';
import { useStoreTags, StoreTagPills } from '@/hooks/useStoreTags';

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
const CREAM = '#FFFBF5';
const PEACH = '#FFEDD5';
const BUTTER = '#FDE68A';
const LINE = '#F0E6D8';

const pill =
  'inline-flex items-center justify-center rounded-full font-extrabold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

const Index = () => {
  const navigate = useNavigate();
  const { user, isAdmin, isSupport } = useAuth();
  const [stores, setStores] = useState<PublicStore[]>([]);
  const { sponsored: adCards, log: logAd } = useActiveAds();
  const tagsByStore = useStoreTags();
  // Every store keeps its own card in the list; paid placements get a separate «Χορηγούμενα» row.
  const shownStores = [...stores].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)));
  const liveAds = adCards
    .map((ad) => ({ ad, store: stores.find((x) => x.id === ad.store_id) }))
    .filter((x): x is { ad: typeof adCards[number]; store: PublicStore } => !!x.store);
  useEffect(() => {
    for (const b of liveAds) logAd(b.ad.id, 'view');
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
      <header className="sticky top-0 z-50 backdrop-blur border-b" style={{ background: 'rgba(255,251,245,0.92)', borderColor: LINE }}>
        <nav className="max-w-6xl mx-auto px-4 sm:px-6 h-[72px] flex items-center gap-2 sm:gap-6" aria-label="Κύριο μενού">
          <Link to="/" aria-label="Fresh2GO αρχική" style={{ color: INK }}>
            <Logo withWordmark size={38} />
          </Link>
          <div className="flex-1" />
          <a href="#stores" className="hidden md:inline px-1 py-2 font-semibold text-[15px] hover:text-[#C2410C]" style={{ color: '#44403C' }}>Καταστήματα</a>
          <a href="#how" className="hidden md:inline px-1 py-2 font-semibold text-[15px] hover:text-[#C2410C]" style={{ color: '#44403C' }}>Πώς δουλεύει</a>
          <a href="#partners" className="hidden lg:inline px-1 py-2 font-semibold text-[15px] hover:text-[#C2410C]" style={{ color: '#44403C' }}>Για καταστήματα</a>
          <button type="button" onClick={() => navigate(user ? '/orders' : '/auth')} className="px-2 py-2 font-bold text-[15px] hover:text-[#C2410C]">
            {user ? 'Οι παραγγελίες μου' : 'Σύνδεση'}
          </button>
          <button type="button" onClick={scrollToStores} className={`${pill} hidden sm:inline-flex min-h-[44px] px-5 text-[15px] text-white hover:bg-[#C2410C]`} style={{ background: ORANGE }}>
            Παράγγειλε
          </button>
        </nav>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 sm:pt-[72px] pb-16 flex flex-wrap items-center gap-14">
        <div className="flex-[999_1_520px] min-w-0 flex flex-col gap-6">
          <p className="self-start rounded-full px-3.5 py-2 text-[13px] font-extrabold tracking-[0.08em]" style={{ background: PEACH, color: '#9A3412' }}>ΙΩΑΝΝΙΝΑ</p>
          <h1 className="font-black tracking-[-0.03em] leading-[1.02] text-[clamp(2.6rem,5.2vw,4.4rem)]">
            Τα αγαπημένα σου μαγαζιά, στην πόρτα σου.
          </h1>
          <p className="text-lg sm:text-xl leading-relaxed max-w-xl" style={{ color: MUTED }}>
            {storesSentence} Πλήρωσε με μετρητά ή κάρτα και δες σε ποιο στάδιο είναι η παραγγελία σου.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={scrollToStores} className={`${pill} min-h-[56px] px-7 text-lg text-white hover:bg-[#C2410C]`} style={{ background: ORANGE, boxShadow: '0 10px 30px rgba(234,88,12,0.25)' }}>
              Δες τα καταστήματα
            </button>
            <a href="#app" className={`${pill} min-h-[56px] px-6 text-lg bg-white border-[1.5px] hover:border-[#EA580C]`} style={{ borderColor: '#E7DCCD', color: INK }}>
              Κατέβασε την εφαρμογή
            </a>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-semibold" style={{ color: '#44403C' }}>
            {['Μετρητά ή κάρτα', 'Βλέπεις κάθε βήμα', 'Οι τιμές του καταστήματος'].map((t) => (
              <li key={t} className="inline-flex items-center gap-2"><Check />{t}</li>
            ))}
          </ul>
          {(isAdmin || isSupport) && (
            <div className="flex flex-wrap gap-3 text-sm font-semibold">
              {isAdmin && <Link to="/admin" className="underline" style={{ color: '#C2410C' }}>Admin</Link>}
              <Link to="/support" className="underline" style={{ color: '#C2410C' }}>Υποστήριξη</Link>
            </div>
          )}
        </div>
        <div className="flex-[1_1_380px] flex justify-center gap-[18px] pt-2 pb-9" aria-hidden="true">
          <PhoneShot src="/brand/screens/home.jpg" tilt={-4} />
          <PhoneShot src="/brand/screens/store.jpg" tilt={4} drop />
        </div>
      </section>

      {/* Stores */}
      <section id="stores" className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-[72px] scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
          <div>
            <Eyebrow>ΚΑΤΑΣΤΗΜΑΤΑ</Eyebrow>
            <h2 className="text-3xl sm:text-[40px] leading-tight font-black tracking-[-0.02em]">Παράγγειλε από τη γειτονιά σου</h2>
          </div>
          <p className="text-[17px] max-w-md" style={{ color: MUTED }}>Κάθε κατάστημα ετοιμάζει και φέρνει μόνο του την παραγγελία σου.</p>
        </div>
        {liveAds.length > 0 && (
          <>
          <p className="text-lg font-extrabold mb-3" style={{ color: INK }}>Χορηγούμενα</p>
          <div className="mb-8 flex gap-4 overflow-x-auto pb-1">
            {liveAds.map(({ ad, store }) => {
              const isBanner = ad.product === 'home_banner' && !!ad.headline;
              const img = ad.image_url || store.cover_image_url || store.image_url;
              return (
                <Link
                  key={ad.id}
                  to={`/restaurant/${store.id}`}
                  onClick={() => logAd(ad.id, 'click')}
                  className="relative shrink-0 w-[320px] sm:w-[420px] aspect-[16/7] rounded-[24px] overflow-hidden"
                  style={{ background: PEACH }}
                >
                  {img && <img src={img} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />}
                  <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0.1) 60%, transparent)' }} />
                  <span className="absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-extrabold bg-white" style={{ color: INK }}>
                    {ad.product === 'new_store' ? 'Νέο στο Fresh2GO' : 'Χορηγούμενο'}
                  </span>
                  {!isOpen(store) && (
                    <span className="absolute right-3 top-3 rounded-full px-3 py-1 text-xs font-extrabold text-white" style={{ background: 'rgba(28,25,23,0.85)' }}>
                      {nextOpeningLabel(store.opening_hours) ? `Κλειστό · ${nextOpeningLabel(store.opening_hours)}` : 'Κλειστό'}
                    </span>
                  )}
                  <div className="absolute left-4 right-4 bottom-3 text-white">
                    <StoreTagPills tags={tagsByStore.get(store.id)} max={2} className="mb-1" />
                    <p className="text-xl font-extrabold leading-tight">{isBanner ? ad.headline : store.name}</p>
                    <p className="text-sm opacity-90">{isBanner ? store.name : (store.tagline || 'Παράγγειλε τώρα')}</p>
                  </div>
                </Link>
              );
            })}
          </div>
          </>
        )}
        <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(290px,1fr))]">
          {shownStores.map((s) => {
            const img = s.cover_image_url || s.image_url;
            const free = s.covers_delivery_fee || !s.delivery_fee || s.delivery_fee <= 0;
            const open = isOpen(s);
            const opensAt = !open && s.status_override === 'open' ? nextOpeningLabel(s.opening_hours) : null;
            return (
              <Link
                key={s.id}
                to={`/restaurant/${s.id}`}
                className="block bg-white rounded-[24px] overflow-hidden border transition-all duration-200 hover:-translate-y-[3px] hover:shadow-[0_18px_40px_rgba(28,25,23,0.10)]"
                style={{ color: INK, borderColor: LINE, opacity: open ? 1 : 0.75 }}
              >
                <div className="relative w-full aspect-[16/9]" style={{ background: PEACH }}>
                  {img && <img src={img} alt="" loading="lazy" className="w-full h-full object-cover" style={open ? undefined : { filter: 'grayscale(1)' }} />}
                  {!open && (
                    <span className="absolute left-3.5 top-3.5 rounded-full px-3 py-1 text-[13px] font-extrabold text-white" style={{ background: 'rgba(28,25,23,0.85)' }}>
                      {opensAt ? `Κλειστό · ${opensAt}` : 'Κλειστό'}
                    </span>
                  )}
                  <StoreTagPills tags={tagsByStore.get(s.id)} className="absolute right-3 bottom-3 justify-end max-w-[70%]" />
                </div>
                <div className="px-[22px] pt-5 pb-[22px] flex flex-col gap-1.5">
                  <p className="text-[22px] font-extrabold">{s.name}</p>
                  <p className="text-[15px]" style={{ color: MUTED }}>
                    {[s.tagline, free ? 'Δωρεάν παράδοση' : `Παράδοση €${Number(s.delivery_fee).toFixed(2)}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </Link>
            );
          })}
          {stores.length === 0 && (
            <div className="rounded-[24px] bg-white p-6" style={{ color: MUTED }}>Φόρτωση καταστημάτων…</div>
          )}
          <Link
            to="/partners"
            className="flex flex-col justify-between gap-6 rounded-[24px] p-7 min-h-[280px] text-white transition-transform duration-200 hover:-translate-y-[3px]"
            style={{ background: INK }}
          >
            <span className="w-[52px] h-[52px] rounded-2xl flex items-center justify-center" style={{ background: BUTTER }}>
              <Icon d="M3 9l1.5-5h15L21 9M4 9v11h16V9M9 20v-6h6v6" color={INK} />
            </span>
            <span className="flex flex-col gap-2">
              <span className="text-2xl font-extrabold leading-tight">Το μαγαζί σου εδώ</span>
              <span className="text-[15px] leading-relaxed" style={{ color: '#D6D3D1' }}>Έχεις κατάστημα στα Ιωάννινα; Γίνε συνεργάτης του Fresh2GO.</span>
              <span className="text-[15px] font-extrabold" style={{ color: BUTTER }}>Μάθε περισσότερα →</span>
            </span>
          </Link>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="bg-white border-y scroll-mt-20" style={{ borderColor: LINE }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
          <Eyebrow>ΠΩΣ ΔΟΥΛΕΥΕΙ</Eyebrow>
          <h2 className="text-3xl sm:text-[40px] leading-tight font-black tracking-[-0.02em] mb-10">Τρία βήματα, χωρίς εκπλήξεις</h2>
          <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(250px,1fr))]">
            {[
              ['1. Διάλεξε μαγαζί', 'Μενού με φωτογραφίες και τις τιμές του ίδιου του καταστήματος.', 'M7 3h10a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8 8h8M8 12h8M8 16h5'],
              ['2. Πλήρωσε όπως θες', 'Μετρητά στην πόρτα ή κάρτα μέσα στην εφαρμογή.', 'M5 5.5h14a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 16V8A2.5 2.5 0 0 1 5 5.5zM2.5 10h19M6.5 15h4'],
              ['3. Έρχεται από το μαγαζί', 'Το κατάστημα την ετοιμάζει και τη φέρνει. Βλέπεις κάθε βήμα.', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2'],
            ].map(([title, text, d]) => (
              <div key={title} className="rounded-[22px] border p-7 flex flex-col gap-3.5" style={{ background: CREAM, borderColor: LINE }}>
                <span className="w-[52px] h-[52px] rounded-2xl flex items-center justify-center" style={{ background: PEACH }}>
                  <Icon d={d} color="#C2410C" />
                </span>
                <h3 className="text-[21px] font-extrabold">{title}</h3>
                <p className="text-base leading-relaxed" style={{ color: MUTED }}>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* App download */}
      <section id="app" className="max-w-6xl mx-auto px-4 sm:px-6 py-20 scroll-mt-20">
        <div className="rounded-[32px] p-8 sm:p-12 flex flex-wrap items-center gap-9 text-white" style={{ background: ORANGE }}>
          <div className="flex-[999_1_420px] min-w-0 flex flex-col gap-3.5">
            <h2 className="text-3xl sm:text-[38px] leading-tight font-black tracking-[-0.02em]">Κατέβασε την εφαρμογή</h2>
            <p className="text-lg leading-relaxed max-w-lg" style={{ color: '#FFF7ED' }}>Ειδοποιήσεις για κάθε βήμα της παραγγελίας σου, και οι αγαπημένες σου παραγγελίες με ένα πάτημα.</p>
            <div className="flex flex-wrap gap-3 mt-2">
              <a href={PLAY_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2.5 min-h-[52px] rounded-[14px] px-[22px] font-extrabold text-white hover:opacity-90" style={{ background: '#171412' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M5 3.5v17l14-8.5z" /></svg>
                Google Play
              </a>
              <span className="inline-flex items-center min-h-[52px] rounded-[14px] px-[22px] font-extrabold text-white" style={{ background: 'rgba(23,20,18,0.22)' }}>
                iPhone · σύντομα
              </span>
            </div>
          </div>
          <div className="hidden md:flex flex-[1_1_220px] justify-center" aria-hidden="true">
            <div className="w-[200px] aspect-[210/456] rounded-[36px] p-[7px] -my-24" style={{ background: '#171412', boxShadow: '0 24px 50px rgba(0,0,0,0.25)' }}>
              <img src="/brand/screens/home.jpg" alt="" className="w-full h-full object-cover object-top rounded-[29px] block" />
            </div>
          </div>
        </div>
      </section>

      {/* Partners */}
      <section id="partners" className="text-white scroll-mt-20" style={{ background: '#171412' }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-[88px] flex flex-wrap items-center gap-12">
          <div className="flex-[999_1_440px] min-w-0 flex flex-col gap-[18px]">
            <p className="text-[13px] font-extrabold tracking-[0.08em]" style={{ color: BUTTER }}>ΓΙΑ ΚΑΤΑΣΤΗΜΑΤΑ</p>
            <h2 className="text-3xl sm:text-[40px] leading-tight font-black tracking-[-0.02em]">Έχεις μαγαζί στα Ιωάννινα;</h2>
            <p className="text-lg leading-relaxed max-w-xl" style={{ color: '#D6D3D1' }}>
              Δέξου παραγγελίες από το Fresh2GO, άλλαξε το μενού και τις τιμές σου όποτε θες, και κάνε εσύ την παράδοση.
            </p>
            <div className="flex flex-wrap gap-3 mt-1.5">
              <Link to="/partners" className={`${pill} min-h-[52px] px-7 text-[17px] hover:opacity-90`} style={{ background: BUTTER, color: '#171412' }}>
                Γίνε συνεργάτης
              </Link>
              <button type="button" onClick={() => navigate('/store')} className={`${pill} min-h-[52px] px-6 text-[17px] border border-white/30 hover:bg-white/10`}>
                Είσοδος καταστήματος
              </button>
            </div>
          </div>
          <ul className="flex-[1_1_340px] flex flex-col gap-3.5">
            {[
              ['Ήχος για κάθε νέα παραγγελία', 'Ειδοποίηση με ήχο μόλις έρθει παραγγελία.', 'M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0'],
              ['Το μενού στα χέρια σου', 'Αλλάζεις πιάτα, τιμές και ωράριο όποτε θες.', 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'],
              ['Εσύ κάνεις την παράδοση', 'Με τους δικούς σου ανθρώπους, όπως ήδη δουλεύεις.', 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 15.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM17 15.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z'],
            ].map(([title, text, d]) => (
              <li key={title} className="flex gap-3.5 items-start rounded-[18px] border px-5 py-[18px]" style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.1)' }}>
                <span className="shrink-0 mt-0.5"><Icon d={d} color={BUTTER} size={24} /></span>
                <span>
                  <span className="block font-extrabold text-[17px] mb-1">{title}</span>
                  <span className="block text-[15px]" style={{ color: '#A8A29E' }}>{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── FOOTER ─── */}
      <footer style={{ background: '#0C0A09', color: '#A8A29E' }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-[15px]">
            <div className="col-span-2 md:col-span-1 flex flex-col gap-3">
              <span style={{ color: "#fff" }}><Logo withWordmark size={32} /></span>
              <p className="leading-relaxed">Φαγητό από τα μαγαζιά των Ιωαννίνων.</p>
            </div>
            <div className="flex flex-col gap-2.5">
              <h4 className="font-bold text-white mb-1">Fresh2GO</h4>
              <Link to="/presentation" className="hover:text-white">Παρουσίαση</Link>
              <Link to="/download" className="hover:text-white">Κατέβασε την εφαρμογή</Link>
              <a href="mailto:support@fresh2go.gr" className="hover:text-white">support@fresh2go.gr</a>
            </div>
            <div className="flex flex-col gap-2.5">
              <h4 className="font-bold text-white mb-1">Για συνεργάτες</h4>
              <Link to="/partners" className="hover:text-white">Γίνε συνεργάτης</Link>
              <Link to="/store" className="hover:text-white">Είσοδος καταστήματος</Link>
            </div>
            <div className="flex flex-col gap-2.5">
              <h4 className="font-bold text-white mb-1">Νομικά</h4>
              <Link to="/legal/terms" className="hover:text-white">Όροι χρήσης</Link>
              <Link to="/legal/privacy" className="hover:text-white">Απόρρητο</Link>
              <Link to="/legal/refunds" className="hover:text-white">Επιστροφές</Link>
            </div>
          </div>
          <div className="mt-10 pt-6 border-t border-white/10 text-[13px]">
            © 2026 Fresh2GO · Ιωάννινα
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

function Eyebrow({ children }: { children: string }) {
  return <p className="mb-2 text-[13px] font-extrabold tracking-[0.08em]" style={{ color: '#C2410C' }}>{children}</p>;
}

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Icon({ d, color, size = 26 }: { d: string; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default Index;
