import { describe, expect, it } from 'vitest';
import { isValidAfm } from '@/lib/afm';
import { splitVat } from '@/lib/invoice-split';

describe('tax number', () => {
  it('checks the last digit', () => {
    expect(isValidAfm('094014201')).toBe(true); // Εθνική Τράπεζα
    expect(isValidAfm('094014202')).toBe(false);
    expect(isValidAfm('12345678')).toBe(false);
    expect(isValidAfm('000000000')).toBe(false);
  });
});

describe('invoice amounts', () => {
  it('always add up to the cent', () => {
    expect(splitVat(12.4, true)).toEqual({ net: 10, vat: 2.4, total: 12.4 });
    expect(splitVat(10, false)).toEqual({ net: 10, vat: 2.4, total: 12.4 });
    for (let c = 1; c < 3000; c += 7) {
      const s = splitVat(c / 100, true);
      expect(Math.round(s.net * 100) + Math.round(s.vat * 100)).toBe(c);
    }
  });
});
