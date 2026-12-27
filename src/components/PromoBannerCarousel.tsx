import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import PromoCard from '@/components/PromoCard';
import { promoIsLive, useCustomerAppConfig } from '@/hooks/useCustomerAppConfig';
import promoHero1 from '@/assets/promo-hero-1.jpg';
import promoHero2 from '@/assets/promo-hero-2.jpg';
import promoHero3 from '@/assets/promo-hero-3.jpg';

const HERO_IMAGES = [promoHero1, promoHero2, promoHero3];
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

export default function PromoBannerCarousel() {
  const cfg = useCustomerAppConfig();
  const navigate = useNavigate();
  const promos = useMemo(() => cfg.promos.filter((p) => promoIsLive(p) && p.title?.trim()), [cfg.promos]);

  const [current, setCurrent] = useState(0);

  const next = useCallback(
    () => setCurrent((c) => (promos.length ? (c + 1) % promos.length : 0)),
    [promos.length],
  );

  // 5 s = one full round of a card's animation.
  useEffect(() => {
    if (promos.length <= 1) return;
    const t = setTimeout(next, 5000);
    return () => clearTimeout(t);
  }, [next, promos.length, current]);

  useEffect(() => {
    if (current >= promos.length) setCurrent(0);
  }, [promos.length, current]);

  if (promos.length === 0) return null;

  /** A card with a code copies it; a card of a store opens the store. */
  const open = (code: string, storeId: string) => {
    if (code) {
      navigator.clipboard?.writeText(code).then(
        () => toast.success(`Ο κωδικός ${code} αντιγράφηκε. Βάλε τον στο καλάθι.`),
        () => toast.info(`Γράψε τον κωδικό ${code} στο καλάθι.`),
      );
    }
    if (storeId) navigate(`/restaurant/${storeId}`);
  };

  return (
    <div className="-mx-2 pt-3 sm:mx-0 sm:px-4">
      <div className="relative h-[140px] overflow-hidden rounded-[24px] shadow-[0_10px_30px_-12px_hsl(0_0%_0%/0.25)] ring-1 ring-black/5 sm:h-[200px]">
        {promos.map((p, i) => {
          const storeId = UUID.test(p.store_id?.trim() ?? '') ? p.store_id!.trim() : '';
          const code = p.code?.trim() ?? '';
          return (
            <div
              key={i}
              aria-hidden={i !== current}
              className={`absolute inset-0 transition-opacity duration-500 ${i === current ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
            >
              <PromoCard
                promo={p}
                fallbackImage={HERO_IMAGES[i % HERO_IMAGES.length]}
                active={i === current}
                load={i === current || i === (current + 1) % promos.length}
                onClick={code || storeId ? () => open(code, storeId) : undefined}
              />
            </div>
          );
        })}
      </div>
      {promos.length > 1 && (
        <div className="mt-2 flex justify-center gap-1.5">
          {promos.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setCurrent(i)}
              className={`h-1.5 rounded-full transition-all ${i === current ? 'w-4 bg-[#EA580C]' : 'w-1.5 bg-slate-300'}`}
              aria-label={`Προσφορά ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
