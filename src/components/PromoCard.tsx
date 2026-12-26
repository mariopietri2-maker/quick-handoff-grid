import { useEffect, useRef, useState } from 'react';
import type { AnimationItem } from 'lottie-web';
import type { CustomerAppConfig } from '@/hooks/useCustomerAppConfig';

export type Promo = CustomerAppConfig['promos'][number];

/** Plays a Lottie file on top of the still picture. If it can't load, the still picture simply stays. */
function MovingArt({ src, active }: { src: string; active: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const anim = useRef<AnimationItem | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let gone = false;
    setReady(false);
    (async () => {
      const [{ default: lottie }, res] = await Promise.all([import('lottie-web/build/player/lottie_light'), fetch(src)]);
      if (!res.ok) return;
      const animationData = await res.json();
      if (gone || !box.current) return;
      const a = lottie.loadAnimation({
        container: box.current,
        renderer: 'svg',
        loop: true,
        autoplay: false,
        animationData,
        rendererSettings: { preserveAspectRatio: 'xMaxYMid slice' },
      });
      anim.current = a;
      if (a.isLoaded) setReady(true);
      else a.addEventListener('DOMLoaded', () => setReady(true));
    })().catch(() => { /* still picture stays */ });
    return () => {
      gone = true;
      anim.current?.destroy();
      anim.current = null;
    };
  }, [src]);

  useEffect(() => {
    if (!ready) return;
    if (active) anim.current?.goToAndPlay(0, true);
    else anim.current?.pause();
  }, [active, ready]);

  return <div ref={box} aria-hidden className={`absolute inset-0 ${ready ? '' : 'invisible'}`} />;
}

const STAR = Array.from({ length: 36 }, (_, i) => {
  const r = i % 2 === 0 ? 50 : 43.5;
  const a = (Math.PI * i) / 18;
  return `${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');

function Sticker({ text }: { text: string }) {
  const size = text.length <= 3 ? 30 : text.length <= 5 ? 23 : text.length <= 8 ? 17 : 13;
  return (
    <div className="promo-pop absolute right-3 top-2.5 h-[68px] w-[68px]">
      <svg viewBox="0 0 100 100" className="promo-sway h-full w-full" role="img" aria-label={text}>
        <polygon points={STAR} fill="#FFD228" />
        <text x="50" y="51" textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight={900} fill="#701C0A">{text}</text>
      </svg>
    </div>
  );
}

/**
 * One offer card, same look as the Android app (PromoCarousel.kt).
 * - `animation_url` (Lottie): plays over the still picture.
 * - only a photo: it zooms in slowly by itself, so every card moves.
 * - `sticker`: short text on a yellow star that pops in.
 */
export default function PromoCard({ promo, fallbackImage, active, load = true, phone = false, onClick }: {
  promo: Promo;
  fallbackImage?: string;
  active: boolean;
  /** false = don't download the animation yet */
  load?: boolean;
  /** true = phone sizes on any screen (admin preview) */
  phone?: boolean;
  onClick?: () => void;
}) {
  const animation = promo.animation_url?.trim() || null;
  const image = promo.image_url?.trim() || (animation ? null : fallbackImage) || null;
  return (
    <div
      className={`absolute inset-0 bg-[#1c120d] ${onClick ? 'cursor-pointer' : ''}`}
      onClick={onClick}
      role={onClick ? 'link' : undefined}
      tabIndex={onClick && active ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter') onClick(); } : undefined}
    >
      {animation ? (
        // 3:1 art stuck to the right: cut on the left on phones, melting into the dark card on wide screens.
        <div className={`absolute right-0 top-0 h-full aspect-[3/1] ${phone ? '' : 'sm:[mask-image:linear-gradient(to_right,transparent,black_22%)]'}`}>
          {image && <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          {load && <MovingArt src={animation} active={active} />}
        </div>
      ) : (
        image && <img key={active ? 'on' : 'off'} src={image} alt="" className={`absolute inset-0 h-full w-full object-cover object-right ${active ? 'promo-zoom' : ''}`} />
      )}
      <div className={`absolute inset-0 bg-gradient-to-r ${animation ? 'from-black/40 via-black/10 via-40% to-transparent to-50%' : 'from-black/75 via-black/40 to-transparent'}`} />
      <div className={`absolute inset-y-0 left-[18px] flex w-[52%] max-w-[420px] flex-col items-start justify-center text-white ${phone ? '' : 'sm:left-7'}`}>
        {promo.tag && <span className="text-[12px] font-bold tracking-[0.04em] text-white/90">{promo.tag}</span>}
        <h3 className={`font-heading text-[16px] font-extrabold leading-tight ${phone ? '' : 'sm:text-[26px]'}`}>{promo.title}</h3>
        {promo.subtitle && <p className={`text-[12px] leading-[15px] text-white/90 ${phone ? '' : 'sm:text-[15px] sm:leading-5'}`}>{promo.subtitle}</p>}
        {promo.code && !promo.subtitle?.includes(promo.code) ? (
          <span className="mt-1.5 rounded-md bg-black/45 px-2 py-0.5 text-[12px] font-extrabold tracking-wide">Κωδικός {promo.code}</span>
        ) : (
          <span className="promo-pulse mt-1.5 rounded-full bg-[#FDE047] px-2.5 py-1 text-[12px] font-extrabold text-[#7C2D12]">Παράγγειλε →</span>
        )}
      </div>
      {promo.sticker?.trim() && active && <Sticker text={promo.sticker.trim()} />}
    </div>
  );
}
