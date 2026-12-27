import { beforeEach, describe, expect, it } from 'vitest';
import { flyerCode, forgetFlyerCode, hasUsedCode, rememberFlyerCode } from '@/lib/flyer-code';

describe('flyer code', () => {
  beforeEach(() => localStorage.clear());

  it('is remembered from the welcome page until it is used or removed', () => {
    expect(flyerCode()).toBe('');
    rememberFlyerCode();
    expect(flyerCode()).toBe('WELCOME');
    forgetFlyerCode();
    expect(flyerCode()).toBe('');
  });

  it('counts as used exactly when the server would refuse it', () => {
    const used = (promo_code: string | null, status: string) => hasUsedCode('WELCOME', [{ promo_code, status }]);
    expect(used('WELCOME', 'delivered')).toBe(true);
    expect(used('welcome', 'preparing')).toBe(true);
    expect(used('OTHER|WELCOME', 'delivered')).toBe(true);
    expect(used('WELCOME', 'cancelled')).toBe(false);
    expect(used('WELCOME', 'pending')).toBe(false);
    expect(used('WELCOME10', 'delivered')).toBe(false);
    expect(used(null, 'delivered')).toBe(false);
    expect(hasUsedCode('WELCOME', [])).toBe(false);
  });
});
