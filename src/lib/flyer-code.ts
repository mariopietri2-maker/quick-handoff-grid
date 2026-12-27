/**
 * The welcome code printed on the flyers in the stores (fresh2go.gr/welcome/…).
 * The page remembers it, and the checkout adds it for customers who have not
 * used it yet, so nobody loses the discount by forgetting to type it.
 */
export const WELCOME_CODE = 'WELCOME';

const KEY = 'fresh2go_flyer_code';

export function rememberFlyerCode(code: string = WELCOME_CODE): void {
  try { localStorage.setItem(KEY, code); } catch { /* private mode: they can still type it */ }
}

export function flyerCode(): string {
  try { return localStorage.getItem(KEY)?.trim().toUpperCase() ?? ''; } catch { return ''; }
}

export function forgetFlyerCode(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing saved */ }
}

type PastOrder = { promo_code: string | null; status: string | null };

/** Same rule as the server: cancelled and unpaid (pending) orders do not count. */
export function hasUsedCode(code: string, orders: PastOrder[]): boolean {
  const wanted = code.trim().toLowerCase();
  return orders.some(
    (o) =>
      o.status !== 'cancelled' &&
      o.status !== 'pending' &&
      (o.promo_code ?? '').split('|').some((c) => c.trim().toLowerCase() === wanted),
  );
}
