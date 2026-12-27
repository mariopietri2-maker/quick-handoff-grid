import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { SEO } from '@/components/SEO';
import { WELCOME_CODE, rememberFlyerCode } from '@/lib/flyer-code';

const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.freshdelivery.customer';

type Flyer = {
  storeId: string;
  store: string;
  from: string;
  title: string;
  /** Same colours as the printed flyer. */
  bg: string;
  ink: string;
  panel: string;
  panelInk: string;
  accent: string;
  accentInk: string;
  /** Size of the whole picture (dish + slice pulled out) and where the slice goes, in the same units. */
  stage: { w: number; h: number; dishW: number; x: number; y: number; w2: number; dx: string; dy: string };
};

const FLYERS: Record<string, Flyer> = {
  'pizza-pan': {
    storeId: '6f1bd04b-5092-41a7-b68f-e3f40d63d904',
    store: 'Pizza Pan 1+1',
    from: 'από το Pizza Pan 1+1',
    title: 'Το κομμάτι είναι δικό σου.',
    bg: '#C8141B', ink: '#FFF1D6', panel: '#FFF1D6', panelInk: '#2B1012', accent: '#C8141B', accentInk: '#FFFFFF',
    stage: { w: 1481, h: 889, dishW: 1352, x: 819, y: 456, w2: 662, dx: '-25.5%', dy: '-19.1%' },
  },
  'mamma-mia': {
    storeId: '09d86fc1-e82c-4884-8c54-d13fe0701e9e',
    store: 'Ma Mamma Mia',
    from: 'από το Ma Mamma Mia',
    title: 'Το κομμάτι είναι δικό σου.',
    bg: '#0E5C3C', ink: '#FFF4DC', panel: '#FFF4DC', panelInk: '#1C1410', accent: '#0E5C3C', accentInk: '#FFFFFF',
    stage: { w: 1237, h: 1103, dishW: 1093, x: 681, y: 161, w2: 556, dx: '-26.1%', dy: '14.5%' },
  },
  'los-andreas': {
    storeId: '3712ed58-0b5a-45f9-b944-2ba9f4a39a9a',
    store: 'Los Andreas',
    from: 'από το Los Andreas',
    title: 'Η μπουκιά είναι δική σου.',
    bg: '#F6BECC', ink: '#34160F', panel: '#34160F', panelInk: '#FFEFE6', accent: '#F6BECC', accentInk: '#34160F',
    stage: { w: 1336, h: 962, dishW: 1017, x: 938, y: 520, w2: 398, dx: '-28.1%', dy: '-10.4%' },
  },
};

const isAndroid = () => /android/i.test(navigator.userAgent);
const pct = (part: number, whole: number) => `${((part / whole) * 100).toFixed(2)}%`;

/** The dish from the flyer: the piece slides out once both pictures are there. */
function Dish({ slug, flyer }: { slug: string; flyer: Flyer }) {
  const [loaded, setLoaded] = useState(0);
  const s = flyer.stage;
  const ready = loaded >= 2;
  return (
    <div className="relative mx-auto w-[94%] max-w-[430px]" style={{ aspectRatio: `${s.w} / ${s.h}` }}>
      <img
        src={`/welcome/${slug}-dish.webp`}
        alt=""
        onLoad={() => setLoaded((n) => n + 1)}
        className="absolute left-0 top-0 h-auto max-w-none"
        style={{ width: pct(s.dishW, s.w) }}
      />
      <img
        src={`/welcome/${slug}-slice.webp`}
        alt=""
        onLoad={() => setLoaded((n) => n + 1)}
        className="absolute h-auto max-w-none transition-transform delay-500 duration-1000 ease-out motion-reduce:transition-none"
        style={{
          left: pct(s.x, s.w),
          top: pct(s.y, s.h),
          width: pct(s.w2, s.w),
          transform: ready ? 'none' : `translate(${s.dx}, ${s.dy})`,
        }}
      />
    </div>
  );
}

export default function WelcomePage() {
  const { slug = '' } = useParams();
  const key = slug.toLowerCase();
  const flyer = FLYERS[key];
  const [copied, setCopied] = useState(false);
  const android = isAndroid();

  useEffect(() => { rememberFlyerCode(); }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(WELCOME_CODE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.info(`Ο κωδικός είναι ${WELCOME_CODE}`);
    }
  };

  const c = flyer ?? { bg: '#EA580C', ink: '#FFFFFF', panel: '#FFFBF5', panelInk: '#1C1917', accent: '#EA580C', accentInk: '#FFFFFF' };
  const orderPath = flyer ? `/restaurant/${flyer.storeId}` : '/order';
  const playUrl = `${PLAY_URL}&referrer=${encodeURIComponent(
    `utm_source=flyer&utm_medium=qr&utm_campaign=${flyer ? key : 'welcome'}`,
  )}`;

  const main: CSSProperties = { background: c.accent, color: c.accentInk };
  const second: CSSProperties = { border: `2px solid ${c.panelInk}`, color: c.panelInk };
  const button =
    'flex min-h-[52px] w-full items-center justify-center rounded-2xl px-5 text-center font-heading text-base font-extrabold';

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-hidden" style={{ background: c.bg, color: c.ink }}>
      <SEO
        title="10% έκπτωση στην πρώτη σου παραγγελία | Fresh2GO"
        description="Σκάναρες το φυλλάδιο; Με τον κωδικό WELCOME έχεις 10% έκπτωση στην πρώτη σου παραγγελία στο Fresh2GO, στα Ιωάννινα."
        path={flyer ? `/welcome/${key}` : '/welcome'}
        noindex
      />

      <header className="mx-auto w-full max-w-[460px] px-5 pt-6">
        <p className="flex items-center gap-2 font-heading text-sm font-extrabold">
          <img src="/brand/fresh2go-mark.svg" alt="" width={26} height={26} className="rounded-[7px]" />
          Fresh2GO{flyer ? ` · ${flyer.store}` : ''}
        </p>
        <h1 className="mt-4 font-heading text-[2.35rem] font-extrabold leading-[1.02] tracking-tight [text-wrap:balance]">
          {flyer ? flyer.title : 'Το 10% το κερνάμε εμείς.'}
        </h1>
      </header>

      {/* The panel covers the lower edge of the dish, like the printed flyer. */}
      <div className={flyer ? 'mt-3 h-[clamp(170px,31dvh,290px)]' : 'h-6'}>
        {flyer && <Dish slug={key} flyer={flyer} />}
      </div>

      <main className="relative flex-1 rounded-t-[28px] px-5 pb-8 pt-6" style={{ background: c.panel, color: c.panelInk }}>
        <div className="mx-auto w-full max-w-[420px]">
          <h2 className="font-heading text-xl font-extrabold leading-snug [text-wrap:balance]">
            10% έκπτωση στην πρώτη σου παραγγελία{flyer ? ` ${flyer.from}` : ''}
          </h2>

          <button
            type="button"
            onClick={copy}
            aria-label={`Αντιγραφή κωδικού ${WELCOME_CODE}`}
            className="mt-4 flex min-h-[52px] w-full items-center justify-between rounded-2xl border-2 border-dashed px-4"
            style={{ borderColor: c.panelInk }}
          >
            <span className="font-heading text-xl font-extrabold tracking-[0.08em]">{WELCOME_CODE}</span>
            <span className="flex items-center gap-1.5 text-sm font-bold" aria-live="polite">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Αντιγράφηκε' : 'Αντιγραφή'}
            </span>
          </button>

          <div className="mt-4 space-y-2.5">
            {android && (
              <a href={playUrl} className={button} style={main}>Κατέβασε την εφαρμογή</a>
            )}
            <Link to={orderPath} className={button} style={android ? second : main}>
              {android ? 'Παράγγειλε από το site' : 'Παράγγειλε τώρα'}
            </Link>
          </div>

          <p className="mt-4 text-sm leading-relaxed">
            {android
              ? 'Στην εφαρμογή γράψε τον κωδικό στο ταμείο. Στο site μπαίνει μόνος του.'
              : 'Ο κωδικός μπαίνει μόνος του στο ταμείο.'}{' '}
            Μία φορά ανά πελάτη, για παραγγελίες από 5€.
          </p>

          {/* fresh2go.gr/welcome is printed on every flyer, so people can come here without a store. */}
          {!flyer && (
            <nav aria-label="Καταστήματα" className="mt-7">
              <h3 className="font-heading text-base font-extrabold">Από πού θα παραγγείλεις;</h3>
              <ul className="mt-3 grid grid-cols-3 gap-2.5">
                {Object.entries(FLYERS).map(([k, f]) => (
                  <li key={k}>
                    <Link
                      to={`/restaurant/${f.storeId}`}
                      className="flex h-full flex-col overflow-hidden rounded-2xl"
                      style={{ background: f.bg, color: f.ink }}
                    >
                      <img src={`/welcome/${k}-dish.webp`} alt="" className="h-[96px] w-full object-contain px-1.5 pt-2.5" />
                      <span className="px-2 py-2.5 text-center font-heading text-[13px] font-extrabold leading-tight">{f.store}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </main>
    </div>
  );
}
