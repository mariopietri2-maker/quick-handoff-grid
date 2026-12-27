import { describe, expect, it } from 'vitest';
import { splitOrderNotes } from '@/lib/money';

describe('order notes on the receipt', () => {
  it('puts each choice under its dish and the doorbell apart', () => {
    const r = splitOrderNotes(
      'ΚΟΥΔΟΥΝΙ: Καλύβας\n1ος όροφος\n2 Πίτσες 30cm + 1 Ακόμη ΔΩΡΟ: 1η Πίτσα: Σπέσιαλ · 3η Πίτσα (ΔΩΡΟ): BBQ · 2η Πίτσα: Pollo',
      ['Coca-Cola 0.33L', '2 Πίτσες 30cm + 1 Ακόμη ΔΩΡΟ (Σπέσιαλ, BBQ, Pollo)'],
    );
    expect(r.doorbell).toBe('Καλύβας');
    expect(r.rest).toEqual(['1ος όροφος']);
    expect(r.choices).toEqual([[], ['1η Πίτσα: Σπέσιαλ', '2η Πίτσα: Pollo', '3η Πίτσα (ΔΩΡΟ): BBQ']]);
  });
  it('keeps the extras next to their pizza', () => {
    const r = splitOrderNotes(
      '2 Πίτσες: Πρόσθεσε τυριά (2η πίτσα): μοτσαρέλα · Επίλεξε coca cola 1 l: coca cola · Επίλεξε 2η πίτσα 30cm: μαργαρίτα · Πρόσθεσε extra (1η πίτσα): τόνος · Επίλεξε 1η πίτσα 30cm: BBQ',
      ['2 Πίτσες (μοτσαρέλα, coca cola, μαργαρίτα, τόνος, BBQ)'],
    );
    expect(r.choices[0]).toEqual([
      'Επίλεξε 1η πίτσα 30cm: BBQ', 'Πρόσθεσε extra (1η πίτσα): τόνος',
      'Επίλεξε 2η πίτσα 30cm: μαργαρίτα', 'Πρόσθεσε τυριά (2η πίτσα): μοτσαρέλα',
      'Επίλεξε coca cola 1 l: coca cola',
    ]);
  });
  it('does not mix the same dish ordered twice, whatever the order of the lines', () => {
    const r = splitOrderNotes('Goat: Μέγεθος: 40cm | Note: καλοψημένη\nGoat: Μέγεθος: 26cm', ['Goat (26cm)', 'Goat (40cm)']);
    expect(r.choices).toEqual([['Μέγεθος: 26cm'], ['Μέγεθος: 40cm', 'Σημείωση: καλοψημένη']]);
  });
  it('shows a note on a dish without options', () => {
    expect(splitOrderNotes('Goat: Note: χωρίς κρεμμύδι', ['Goat']).choices).toEqual([['Σημείωση: χωρίς κρεμμύδι']]);
  });
  it('leaves plain customer text alone', () => {
    expect(splitOrderNotes('Χωρίς κρεμμύδι', ['Goat'])).toEqual({ doorbell: '', choices: [[]], rest: ['Χωρίς κρεμμύδι'] });
  });
});
