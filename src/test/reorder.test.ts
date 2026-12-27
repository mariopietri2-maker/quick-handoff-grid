import { describe, expect, it } from 'vitest';
import { matchOptions, rebuildOrder, type MenuOption } from '@/lib/reorder';

let n = 0;
const opt = (item: string, group: string, name: string, price = 0, required = false, multi = false): MenuOption => ({
  id: `o${++n}`, menu_item_id: item, group_name: group, option_name: name, price_delta: price, is_required: required, is_multi: multi, sort_order: n,
});
const GIFT = 'Δώρο αναψυκτικό 330ml (με 30cm)';
const goat = [
  opt('goat', 'Μέγεθος', '26cm', 0, true), opt('goat', 'Μέγεθος', '30cm', 3, true), opt('goat', 'Μέγεθος', '40cm', 5, true),
  opt('goat', GIFT, 'Coca-Cola 0.33L'), opt('goat', GIFT, 'Sprite 0.33L'),
];
const offer = ['1η Πίτσα', '2η Πίτσα', '3η Πίτσα (ΔΩΡΟ)'].flatMap((g) => ['Σπέσιαλ', 'BBQ', 'Pollo'].map((p) => opt('offer', g, p, 0, true)));
const crepe = [opt('crepe', 'Πραλίνες', 'φράουλα', 0.6, false, true), opt('crepe', 'Μαρμελάδες', 'φράουλα', 0.3, false, true), opt('crepe', 'Πραλίνες', 'merenda', 0.3, false, true)];
const menu = [{ id: 'goat', name: 'Goat' }, { id: 'offer', name: '2 Πίτσες 30cm + 1 Ακόμη ΔΩΡΟ' }, { id: 'crepe', name: 'Φτιάξε Τη Δική Σου Κρέπα' }, { id: 'cola', name: 'Coca-Cola 0.33L' }];
const options = new Map([['goat', goat], ['offer', offer], ['crepe', crepe]]);
const names = (o: MenuOption[]) => o.map((x) => `${x.group_name}: ${x.option_name}`);
const past = (menu_item_id: string | null, name: string, opts: [string, string][] = [], quantity = 1) =>
  ({ menu_item_id, name, quantity, options: opts.map(([group_name, option_name]) => ({ group_name, option_name })) });

describe('order again', () => {
  it('keeps the size and the extras, at today\'s price', () => {
    const r = rebuildOrder([past('goat', 'Goat (30cm, Coca-Cola 0.33L)', [['Μέγεθος', '30cm'], [GIFT, 'Coca-Cola 0.33L']], 2)], menu, options);
    expect(r.picks).toHaveLength(0);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0].quantity).toBe(2);
    expect(names(r.lines[0].options)).toEqual(['Μέγεθος: 30cm', `${GIFT}: Coca-Cola 0.33L`]);
    expect(r.lines[0].options.reduce((s, o) => s + o.price_delta, 0)).toBe(3);
  });
  it('keeps the same dish in two sizes as two lines and merges equal ones', () => {
    const r = rebuildOrder([past('goat', 'Goat (26cm)', [['Μέγεθος', '26cm']]), past('goat', 'Goat (40cm)', [['Μέγεθος', '40cm']]), past('goat', 'Goat (26cm)', [['Μέγεθος', '26cm']])], menu, options);
    expect(r.lines.map((l) => [names(l.options)[0], l.quantity])).toEqual([['Μέγεθος: 26cm', 2], ['Μέγεθος: 40cm', 1]]);
  });
  it('spreads the pizzas of an old offer over the three places', () => {
    const r = rebuildOrder([past('offer', 'x', [['1η Πίτσα', 'Σπέσιαλ'], ['1η Πίτσα', 'BBQ'], ['1η Πίτσα', 'Σπέσιαλ']])], menu, options);
    expect(names(r.lines[0].options)).toEqual(['1η Πίτσα: Σπέσιαλ', '2η Πίτσα: BBQ', '3η Πίτσα (ΔΩΡΟ): Σπέσιαλ']);
  });
  it('ignores options that were saved twice', () => {
    const twice: [string, string][] = [['1η Πίτσα', 'Σπέσιαλ'], ['1η Πίτσα', 'BBQ'], ['1η Πίτσα', 'Pollo']];
    const r = rebuildOrder([past('offer', 'x', [...twice, ...twice])], menu, options);
    expect(names(r.lines[0].options)).toEqual(['1η Πίτσα: Σπέσιαλ', '2η Πίτσα: BBQ', '3η Πίτσα (ΔΩΡΟ): Pollo']);
    expect(r.changed).toEqual([]);
  });
  it('asks again when a required choice is unknown or gone', () => {
    const r = rebuildOrder([past('offer', '2 Πίτσες 30cm + 1 Ακόμη ΔΩΡΟ'), past('goat', 'Goat (50cm)', [['Μέγεθος', '50cm']])], menu, options);
    expect(r.lines).toHaveLength(0);
    expect(r.picks.map((p) => p.item.id)).toEqual(['offer', 'goat']);
  });
  it('drops an extra that left the menu and says so', () => {
    const noGift = new Map([['goat', goat.slice(0, 3)]]);
    const r = rebuildOrder([past('goat', 'Goat (30cm, Coca-Cola 0.33L)', [['Μέγεθος', '30cm'], [GIFT, 'Coca-Cola 0.33L']])], menu, noGift);
    expect(names(r.lines[0].options)).toEqual(['Μέγεθος: 30cm']);
    expect(r.changed).toEqual(['Goat']);
  });
  it('never gives the gift without its size', () => {
    const m = matchOptions('Goat', [{ group_name: 'Μέγεθος', option_name: '26cm' }, { group_name: GIFT, option_name: 'Sprite 0.33L' }], goat);
    expect(names(m.options)).toEqual(['Μέγεθος: 26cm']);
    expect(m.complete).toBe(true);
  });
  it('uses the group when two options share a name', () => {
    const m = matchOptions('Φτιάξε Τη Δική Σου Κρέπα', [{ group_name: 'Μαρμελάδες', option_name: 'φράουλα' }], crepe);
    expect(m.options.map((o) => o.price_delta)).toEqual([0.3]);
  });
  it('asks for ingredients on an empty "build your own" dish', () => {
    expect(rebuildOrder([past('crepe', 'Φτιάξε Τη Δική Σου Κρέπα')], menu, options).picks).toHaveLength(1);
  });
  it('finds a dish by name when its id changed and reports missing ones', () => {
    const r = rebuildOrder([past(null, 'Coca-Cola 0.33L'), past('old', 'Goat (30cm)', [['Μέγεθος', '30cm']]), past('gone', 'Σουβλάκι')], menu, options);
    expect(r.lines.map((l) => l.item.id)).toEqual(['cola', 'goat']);
    expect(r.missing).toEqual(['Σουβλάκι']);
  });
  it('selects a required group with a single option by itself', () => {
    const m = matchOptions('Κρέπα', [], [opt('c', 'Βάση', 'Απλή', 0, true)]);
    expect([m.complete, names(m.options)]).toEqual([true, ['Βάση: Απλή']]);
  });
});
