import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null }) }));
import { pointsDiscount } from '@/lib/points-wallet';

const w = (balance: number) => ({ points: 0, balance, minUse: 1, minOrder: 10, per10: 0.3 });

describe('points as money', () => {
  it('follows the server rule', () => {
    expect(pointsDiscount(w(1.98), 22)).toBe(1.98);
    expect(pointsDiscount(w(0.99), 22)).toBe(0);
    expect(pointsDiscount(w(5), 9.99)).toBe(0);
    expect(pointsDiscount(w(60), 16)).toBe(15);
    expect(pointsDiscount(null, 50)).toBe(0);
  });
});
