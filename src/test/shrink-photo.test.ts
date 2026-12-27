import { describe, expect, it } from 'vitest';
import { fitInside } from '@/lib/shrink-photo';

describe('dish photo size', () => {
  it('brings a phone photo down to 1200 on its longest side, keeping its shape', () => {
    expect(fitInside(4000, 3000)).toEqual({ width: 1200, height: 900 });
    expect(fitInside(3000, 4000)).toEqual({ width: 900, height: 1200 });
  });
  it('never makes a small photo bigger', () => {
    expect(fitInside(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
