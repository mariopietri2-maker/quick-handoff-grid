/**
 * The EU's 14 allergens, and suggestions for a dish from its own name, category and description.
 *
 * Suggestions only save the store typing: customers see allergens after the store has checked and
 * confirmed them (menu_items.allergens_confirmed_at), never straight from here.
 */

/** Keys match the customer apps. */
export const ALLERGENS: [string, string][] = [
  ['gluten', 'Γλουτένη'], ['dairy', 'Γαλακτοκομικά'], ['eggs', 'Αυγά'], ['nuts', 'Ξηροί καρποί'],
  ['peanuts', 'Φιστίκια'], ['soy', 'Σόγια'], ['fish', 'Ψάρι'], ['shellfish', 'Οστρακοειδή'],
  ['molluscs', 'Μαλάκια'], ['sesame', 'Σουσάμι'], ['mustard', 'Μουστάρδα'], ['celery', 'Σέλινο'],
  ['sulphites', 'Θειώδη'], ['lupin', 'Λούπινο'],
];

const LABELS: Record<string, string> = { ...Object.fromEntries(ALLERGENS), milk: 'Γαλακτοκομικά', egg: 'Αυγά' };
export const allergenLabel = (key: string): string => LABELS[key.toLowerCase()] ?? key;

export type AllergenSuggestion = {
  /** In the dish by its ingredients. */
  likely: string[];
  /** Often in a ready-made ingredient: only its label can tell. */
  check: string[];
  /** Packaged drink with none of the 14. */
  none: boolean;
};

/** Lower case, no accents, final ς as σ: "Μοτσαρέλα" and "ΜΟΤΣΑΡΕΛΑ" read the same. */
export function plainGreek(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ').replace(/\s+/g, ' ').trim();
}

type Rule = [words: RegExp, likely: string, check?: string];

// Written without accents and with σ for ς (see plainGreek). A leading (^|[^α-ωa-z]) keeps short words
// from matching inside longer ones.
const START = '(?:^|[^α-ωa-z])';
const word = (source: string) => new RegExp(START + '(?:' + source + ')');

const RULES: Rule[] = [
  // What the dish is made on
  [word('πιτσ|pizza|γιγασ|καλτσονε|calzone|μαργαριτα'), 'gluten dairy'],
  [word('κρεπ|crep'), 'gluten dairy eggs'],
  [word('sandwich|σαντουιτσ|panini|club|glub|τοστ|toast|μπαγκετα|πιτα'), 'gluten', 'sesame'],
  [word('burger[^ ]* sauce|burger sauce'), 'eggs mustard'],
  [word('burgers?(?! sauce)|cheeseburger'), 'gluten', 'sesame eggs'],
  [word('σπαγγετι|ζυμαρικ|πεννεσ|pasta|λαζανια|ραβιολι|τορτελινι'), 'gluten', 'eggs'],
  [word('σκορδοψωμ|ψωμ|κρουτον|κρουασαν|φυλλο|πανε|κοτομπουκι|καταιφι|κανταιφι'), 'gluten', 'eggs'],
  // Cheese, cream, chocolate
  [word('cheese|cheddar|gouda|edam|μοτσαρελα|mozzarella|caprese|φετα|παρμεζανα|γραβιερα|χαλουμι|ροκφορ|κατσικισι|philadelphia|σαγανακι|τυρι|τυροσ|τυροκ|κεφαλοτυρι|μυζηθρα|goat'), 'dairy'],
  [word('κρεμα(?! βαλσαμ)|creme|crema|carbonara|καρμποναρα|γιαουρτι|βουτυρ|παγωτ|μπεσαμελ'), 'dairy'],
  [word('σοκολατ|choco|chocolate|πραλινα|ιον|merenda|kinder|bueno|ferrero|nutella|smarties|τρουφα(?!σ)|patisserie'), 'dairy', 'soy nuts gluten'],
  // Biscuits and sweets
  [word('digestive|πτι-?μπερ|μπισκοτ|cookie'), 'gluten', 'dairy soy'],
  [word('oreo|lotus'), 'gluten soy'],
  [word('caprice'), 'gluten nuts dairy', 'soy'],
  [word('cake|κεικ|σοκολατοπιτα|τσουρεκι|βαφλα|waffle|προφιτερολ|cheesecake'), 'gluten eggs dairy', 'nuts soy'],
  // Nuts, seeds
  [word('φουντουκ|αμυγδαλ|καρυδι|κασιουσ|ferrero|bueno|merenda|nutella|πραλινα (?:φουντουκ|φυστικ|φιστικ)|φυστικι αιγιν|φιστικι αιγιν|dubai'), 'nuts'],
  [word('φυστικ|φιστικ|peanut'), 'nuts', 'peanuts'],
  [word('pesto|πεστο'), 'dairy nuts'],
  [word('σουσαμ|ταχινι|χαλβα|sesame'), 'sesame'],
  [word('σογια|soy'), 'soy', 'gluten'],
  // Eggs and sauces
  [word('αυγο|αυγα|ομελετα|egg'), 'eggs'],
  [word('μαγιονεζ|mayo'), 'eggs', 'mustard'],
  [word('ουγγαρεζ|ουγγαρεαζ|chef sauce'), 'eggs', 'mustard dairy'],
  [word('c(?:ae|ea|e)sar|καισαρα'), 'eggs dairy mustard fish'],
  [word('μουσταρδ|mustard'), 'mustard'],
  [word('bbq|barbecue|μπαρμπεκιου'), '', 'mustard soy celery'],
  [word('tikka|κρεμα τυρι'), '', 'dairy mustard'],
  [word('βαλσαμικο|κρασι|οινοσ|ρετσινα|wine'), 'sulphites'],
  // Fish
  [word('τονοσ|τονο|tuna|σολομ|γαυρο|αντζουγ|μπακαλιαρ|ψαρι'), 'fish'],
  [word('γαριδ|καβουρ|αστακ|surimi'), 'shellfish'],
  [word('μυδι|καλαμαρ|χταποδ|σουπι'), 'molluscs'],
  // Meat products: the label decides
  [word('ζαμπον|μπεικον|bacon|λουκανικ|sausage|πεπερονι|pepperoni|γαλοπουλα|gobbler|chorizo|prosciutto|σαλαμι|special|σπεσιαλ'), '', 'soy dairy mustard'],
  [word('μπιφτεκι'), '', 'gluten eggs'],
  [word('πικλ|τουρσι'), '', 'mustard sulphites'],
  [word('πατατεσ τηγανητεσ|fries'), '', 'gluten'], // often fried in the same oil as breaded food
  // Beer
  [word('μπυρ|beer|amstel|hen+in?ger|kaiser|mythos|heineken|αλφα 0|φιξ|fix 0'), 'gluten'],
];

const WINE_OR_SPIRIT = word('κρασι|οινοσ|ρετσινα|wine|τσιπουρο|ουζο|vodka|gin|ρακι|λικερ');
const SOFT_DRINK_CATEGORY = /αναψυκτικ|νερα|χυμ|soft drink|ενεργειακ/;
const SOFT_DRINK_NAME = word('coca|cola|fanta|sprite|schweppes|pepsi|νερο|μεταλλικο|σοδα|soda|λεμοναδα|πορτοκαλαδα|orangeade|grapefruit|hell energy|energy drink|amita|χυμοσ');

export function suggestAllergens(dish: { name?: string | null; category?: string | null; description?: string | null }): AllergenSuggestion {
  const name = plainGreek(dish.name ?? '');
  const category = plainGreek(dish.category ?? '');
  // A packaged drink's advert text ("με χυμό…") says nothing about allergens.
  if (SOFT_DRINK_CATEGORY.test(category) || (SOFT_DRINK_NAME.test(name) && !/πιτσ|κρεπ|pizza|sandwich|burger/.test(name))) {
    return { likely: [], check: [], none: true };
  }
  // Wine and spirits often sit in the "Μπύρες & ποτά" category: that word is not about them.
  const isWineOrSpirit = WINE_OR_SPIRIT.test(name);
  const text = [name, isWineOrSpirit ? '' : category, plainGreek(dish.description ?? '')].join(' · ');
  const likely = new Set<string>();
  const check = new Set<string>();
  for (const [words, sure, maybe] of RULES) {
    if (!words.test(text)) continue;
    sure.split(' ').filter(Boolean).forEach((a) => likely.add(a));
    (maybe ?? '').split(' ').filter(Boolean).forEach((a) => check.add(a));
  }
  const order = (set: Set<string>) => ALLERGENS.map(([k]) => k).filter((k) => set.has(k));
  return { likely: order(likely), check: order(check).filter((k) => !likely.has(k)), none: false };
}
