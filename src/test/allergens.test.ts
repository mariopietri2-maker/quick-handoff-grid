import { describe, expect, it } from 'vitest';
import { ALLERGENS, allergenLabel, plainGreek, suggestAllergens } from '@/lib/allergens';

describe('allergen suggestions', () => {
  it('reads Greek with accents, capitals and final sigma', () => {
    expect(plainGreek('ΜΟΤΣΑΡΈΛΑ  Τόνος')).toBe('μοτσαρελα τονοσ');
  });

  it('starts from what the dish is made on', () => {
    expect(suggestAllergens({ name: 'Goat', category: 'Πίτσες', description: 'Chorizo, κατσικίσιο τυρί' }).likely).toEqual(['gluten', 'dairy']);
    expect(suggestAllergens({ name: 'Φτιάξε Τη Δική Σου Αλμυρή Κρέπα', category: 'My Crepa' }).likely).toEqual(['gluten', 'dairy', 'eggs']);
    expect(suggestAllergens({ name: 'Γίγας Τόνος', category: 'Πίτσες Super Γίγας 40cm' }).likely).toEqual(['gluten', 'dairy', 'fish']);
  });

  it('knows sauces and spreads', () => {
    expect(suggestAllergens({ name: 'Σαλάτα Caesar`s', category: 'Σαλάτες', description: 'κρουτόν' }).likely)
      .toEqual(['gluten', 'dairy', 'eggs', 'fish', 'mustard']);
    expect(suggestAllergens({ name: 'Σπαγγέτι Al Pesto', category: 'Ζυμαρικά' }).likely).toContain('nuts');
    expect(suggestAllergens({ name: 'Καλτσόνε Sugar Mamma', description: 'Με πραλίνα φουντουκιού και μπισκότο' }).likely).toContain('nuts');
  });

  it('asks for the label on meat products instead of guessing', () => {
    const s = suggestAllergens({ name: 'Pizza Ζαμπόν', category: 'Πίτσες' });
    expect(s.likely).not.toContain('soy');
    expect(s.check).toContain('soy');
  });

  it('truffle oil is not chocolate truffle, coconut is not walnut', () => {
    expect(suggestAllergens({ name: 'Στρουμφόσπιτο', category: 'Πίτσες', description: 'Μανιτάρια, λάδι τρούφας' }).check).toEqual([]);
    expect(suggestAllergens({ name: 'Κρέπα', description: 'ινδική καρύδα' }).likely).not.toContain('nuts');
    expect(suggestAllergens({ name: 'Κρέπα', description: 'καρύδι' }).likely).toContain('nuts');
  });

  it('packaged drinks have none; beer has gluten; wine has sulphites, not gluten', () => {
    expect(suggestAllergens({ name: 'Coca-Cola 0.33 l', category: 'Αναψυκτικά', description: 'με υπέροχη γεύση' })).toEqual({ likely: [], check: [], none: true });
    expect(suggestAllergens({ name: 'Amstel 0.33 l', category: 'Μπύρες & ποτά' }).likely).toEqual(['gluten']);
    expect(suggestAllergens({ name: 'Imperator Λευκός Ξηρός Οίνος', category: 'Μπύρες & ποτά' }).likely).toEqual(['sulphites']);
  });

  it('an offer with pizza and a drink is not treated as a drink', () => {
    expect(suggestAllergens({ name: '2 Πίτσες 30cm + Βίκος Cola 1.5L ΔΩΡΟ', category: '! Προσφορές' }).likely).toEqual(['gluten', 'dairy']);
  });

  it('says nothing when it does not know', () => {
    expect(suggestAllergens({ name: 'Μαρούλι', category: 'Σαλάτες', description: 'Μαρούλι, κρεμμύδι' })).toEqual({ likely: [], check: [], none: false });
  });

  it('only uses the keys the customer apps know', () => {
    const keys = ALLERGENS.map(([k]) => k);
    expect(keys).toHaveLength(14);
    const s = suggestAllergens({ name: 'Κρέπα με όλα', description: 'μουστάρδα, σουσάμι, τόνος, γαρίδες, μύδια, σόγια, φιστίκι, αυγό, κρασί, bbq' });
    [...s.likely, ...s.check].forEach((k) => expect(keys).toContain(k));
    expect(allergenLabel('milk')).toBe('Γαλακτοκομικά');
  });
});
