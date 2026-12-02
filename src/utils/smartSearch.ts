import { MenuItem, Shop } from '../types';

export type SmartSearchField =
  | 'title'
  | 'category'
  | 'shopName'
  | 'description'
  | 'unitLabel'
  | 'tags'
  | 'location'
  | 'shopBio';

export interface SmartSearchMatch<T> {
  item: T;
  score: number;
  matchedFields: SmartSearchField[];
  matchedTerms: string[];
  descriptionSnippet?: string;
}

export interface SmartSuggestion {
  id: string;
  text: string;
  kind: 'dish' | 'shop' | 'category' | 'keyword' | 'trending';
  subtitle?: string;
}

interface ParsedQuery {
  raw: string;
  normalizedFull: string;
  exactPhrases: string[];
  negatedTerms: string[];
  negatedPhrases: string[];
  terms: string[];
}

interface IndexedField {
  field: SmartSearchField;
  weight: number;
  rawText: string;
  normalizedText: string;
  tokens: string[];
  stems: string[];
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'with',
  'by',
  'from',
  'is',
  'are',
  'it',
  'this',
  'that',
  'near',
  'me',
]);

// Bidirectional culinary + Burmese/English transliteration synonym clusters
const SYNONYM_CLUSTERS: readonly (readonly string[])[] = [
  ['mohinga', 'mohingar', 'မုန့်ဟင်းခါး', 'catfish noodle', 'fish noodle'],
  ['laphet', 'lahpet', 'lephat', 'tea leaf', 'pickled tea', 'fermented tea', 'လက်ဖက်'],
  ['ohn no', 'ohnno', 'coconut noodle', 'coconut chicken', 'အုန်းနို့ခေါက်ဆွဲ', 'အုန်းနို့'],
  ['shan', 'shan noodle', 'tofu nway', 'ရှမ်းခေါက်ဆွဲ', 'ရှမ်း', 'တို့ဟူးနွေး'],
  ['nan gyi', 'nangyi', 'nan gyi thoke', 'နန်းကြီးသုပ်', 'နန်းကြီး'],
  ['kyay oh', 'kyayoh', 'ကြေးအိုး'],
  ['samosa', 'samusa', 'samossa', 'စမူဆာ'],
  ['biryani', 'biriyani', 'danbauk', 'danpauk', 'ဒံပေါက်'],
  ['thoke', 'thote', 'thouk', 'salad', 'salads', 'အသုပ်', 'သုပ်'],
  ['khao swe', 'khauk swe', 'khaoswe', 'noodle', 'noodles', 'ခေါက်ဆွဲ'],
  ['htamin', 'rice', 'ထမင်း'],
  ['hin', 'curry', 'curries', 'stew', 'stews', 'ဟင်း'],
  ['ngapi', 'ngapi chat', 'ngapichat', 'fish paste', 'shrimp paste', 'ငါးပိ', 'ငပိ'],
  ['balachaung', 'balachong', 'crispy shrimp', 'ဘာလချောင်'],
  ['chin baung', 'chinbaung', 'roselle', 'sour leaf', 'ချဉ်ပေါင်'],
  ['laphet yay', 'milk tea', 'burmese tea', 'chai', 'tea', 'လက်ဖက်ရည်'],
  ['coffee', 'ကော်ဖီ'],
  ['mont', 'dessert', 'desserts', 'sweet', 'sweets', 'snack', 'snacks', 'မုန့်', 'အချို'],
  ['vegetarian', 'veg', 'veggie', 'vegan', 'meatless', 'plant based', 'သက်သတ်လွတ်'],
  ['halal', 'muslim friendly', 'ဟလာလ်'],
  ['spicy', 'chili', 'chilli', 'hot', 'pepper', 'fiery', 'စပ်', 'ငရုတ်'],
  ['fish', 'catfish', 'seafood', 'nga', 'ငါး'],
  ['chicken', 'poultry', 'ကြက်', 'ကြက်သား'],
  ['pork', 'ဝက်', 'ဝက်သား'],
  ['beef', 'steak', 'အမဲ', 'အမဲသား'],
  ['goat', 'mutton', 'lamb', 'ဆိတ်', 'ဆိတ်သား'],
  ['shrimp', 'prawn', 'prawns', 'ပုစွန်'],
  ['tofu', 'bean curd', 'တို့ဟူး'],
  ['egg', 'eggs', 'ကြက်ဥ', 'ဘဲဥ'],
  ['coconut', 'အုန်း'],
  ['garlic', 'ကြက်သွန်ဖြူ'],
  ['lemongrass', 'lemon grass', 'စပါးလင်'],
  ['tamarind', 'မန်ကျည်း'],
  ['peanut', 'peanuts', 'groundnut', 'မြေပဲ'],
  ['sesame', 'နှမ်း'],
  ['ginger', 'ဂျင်း'],
  ['fried', 'crispy', 'fritter', 'fritters', 'tempura', 'ကြော်', 'အကြော်'],
  ['grilled', 'bbq', 'barbecue', 'roasted', 'roast', 'ကင်', 'အကင်'],
  ['soup', 'broth', 'hot pot', 'hotpot', 'ဟင်းရည်', 'စွပ်ပြုတ်'],
  ['breakfast', 'morning', 'brunch', 'မနက်စာ'],
  ['grocery', 'pantry', 'mart', 'jar', 'bottle', 'pack', 'packaged', 'ကုန်ခြောက်'],
  ['delivery', 'deliver', 'ပို့ဆောင်'],
  ['pickup', 'takeout', 'takeaway'],
  ['in stock', 'available', 'ready'],
  ['low stock', 'limited', 'almost gone'],
  ['weekly', 'rotating', 'weekend'],
  ['special', 'today special', 'daily special'],
  ['regular', 'permanent', 'everyday', 'daily'],
];

const SYNONYM_LOOKUP = new Map<string, string[]>();
const MYANMAR_CHAR_RE = /[\u1000-\u109F]/;

export function normalizeSearchText(input?: string | null): string {
  if (!input) return '';
  return String(input)
    .normalize('NFKD')
    // Strip combining Latin accents while keeping Myanmar vowel signs intact
    .replace(/[\u0300-\u036f]/g, '')
    // Normalize Myanmar zero-width characters
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\u1000-\u109F\s\-"]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const IRREGULAR_STEMS: Record<string, string> = {
  leaves: 'leaf',
  loaves: 'loaf',
  chillies: 'chili',
  chilies: 'chili',
  chilli: 'chili',
  tomatoes: 'tomato',
  potatoes: 'potato',
  mangoes: 'mango',
};

export function stemWord(token: string): string {
  if (!token || MYANMAR_CHAR_RE.test(token)) return token;
  let w = token.toLowerCase();
  if (IRREGULAR_STEMS[w]) return IRREGULAR_STEMS[w];
  if (w.length <= 3) return w;

  if (w.endsWith('ies') && w.length > 4) {
    w = `${w.slice(0, -3)}y`;
  } else if (w.endsWith('ches') || w.endsWith('shes') || w.endsWith('sses') || w.endsWith('xes')) {
    w = w.slice(0, -2);
  } else if (w.endsWith('ing') && w.length > 5) {
    w = w.slice(0, -3);
  } else if (w.endsWith('ied') && w.length > 4) {
    w = `${w.slice(0, -3)}y`;
  } else if (w.endsWith('ed') && w.length > 4 && !w.endsWith('eed')) {
    w = w.slice(0, -2);
  } else if (w.endsWith('ly') && w.length > 5) {
    w = w.slice(0, -2);
  } else if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss') && !w.endsWith('us')) {
    w = w.slice(0, -1);
  }
  return IRREGULAR_STEMS[w] || w;
}

export function tokenizeSearchText(input?: string | null): string[] {
  const norm = normalizeSearchText(input).replace(/["]/g, ' ');
  if (!norm) return [];

  const rawParts = norm.split(/[\s\-_/]+/).filter(Boolean);
  const tokens: string[] = [];
  const seen = new Set<string>();

  const pushToken = (tok: string) => {
    if (!tok) return;
    if (!seen.has(tok)) {
      seen.add(tok);
      tokens.push(tok);
    }
  };

  for (const part of rawParts) {
    pushToken(part);
    // Split glued quantity+unit tokens e.g. "500g" -> "500g", "500", "g"
    const unitMatch = /^(\d+)([a-z]{1,4})$/i.exec(part);
    if (unitMatch) {
      pushToken(unitMatch[1]);
      if (unitMatch[2].length >= 2) pushToken(unitMatch[2]);
    }
  }

  return tokens;
}

// Initialize bidirectional synonym lookup once
for (const cluster of SYNONYM_CLUSTERS) {
  const normalizedVariants = cluster.map((entry) => normalizeSearchText(entry)).filter(Boolean);
  for (const variant of normalizedVariants) {
    const existing = SYNONYM_LOOKUP.get(variant) || [];
    for (const peer of normalizedVariants) {
      if (peer !== variant && !existing.includes(peer)) {
        existing.push(peer);
      }
    }
    SYNONYM_LOOKUP.set(variant, existing);

    const stemmedVariant = stemWord(variant);
    if (stemmedVariant && stemmedVariant !== variant) {
      const existingStem = SYNONYM_LOOKUP.get(stemmedVariant) || [];
      for (const peer of normalizedVariants) {
        if (peer !== stemmedVariant && !existingStem.includes(peer)) {
          existingStem.push(peer);
        }
      }
      SYNONYM_LOOKUP.set(stemmedVariant, existingStem);
    }
  }
}

export function expandSynonymsForTerm(
  term: string,
  nextTerm?: string,
  prevTerm?: string
): string[] {
  const results = new Set<string>();
  const norm = normalizeSearchText(term);
  if (!norm) return [];

  const direct = SYNONYM_LOOKUP.get(norm);
  if (direct) direct.forEach((p) => results.add(p));

  const stemmed = stemWord(norm);
  const byStem = SYNONYM_LOOKUP.get(stemmed);
  if (byStem) byStem.forEach((p) => results.add(p));

  if (nextTerm) {
    const bigramNext = `${norm} ${normalizeSearchText(nextTerm)}`.trim();
    const byBigramNext = SYNONYM_LOOKUP.get(bigramNext);
    if (byBigramNext) byBigramNext.forEach((p) => results.add(p));
  }

  if (prevTerm) {
    const bigramPrev = `${normalizeSearchText(prevTerm)} ${norm}`.trim();
    const byBigramPrev = SYNONYM_LOOKUP.get(bigramPrev);
    if (byBigramPrev) byBigramPrev.forEach((p) => results.add(p));
  }

  return Array.from(results);
}

export function damerauLevenshteinBounded(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  const dp: number[][] = Array.from({ length: lenA + 1 }, () => new Array(lenB + 1).fill(0));
  for (let i = 0; i <= lenA; i++) dp[i][0] = i;
  for (let j = 0; j <= lenB; j++) dp[0][j] = j;

  for (let i = 1; i <= lenA; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }

  return dp[lenA][lenB];
}

export function parseSearchQuery(rawQuery: string): ParsedQuery {
  const raw = (rawQuery || '').trim();
  const exactPhrases: string[] = [];
  const negatedPhrases: string[] = [];
  const negatedTerms: string[] = [];

  // Extract negated quoted phrases: -"foo bar"
  let remainder = raw.replace(/-"([^"]+)"/g, (_, phrase: string) => {
    const norm = normalizeSearchText(phrase);
    if (norm) negatedPhrases.push(norm);
    return ' ';
  });

  // Extract quoted exact phrases: "foo bar"
  remainder = remainder.replace(/"([^"]+)"/g, (_, phrase: string) => {
    const norm = normalizeSearchText(phrase);
    if (norm) exactPhrases.push(norm);
    return ' ';
  });

  const allTokens: string[] = [];
  for (const chunk of remainder.split(/\s+/)) {
    if (!chunk) continue;
    if (chunk.startsWith('-') && chunk.length > 1) {
      const negTokens = tokenizeSearchText(chunk.slice(1));
      negatedTerms.push(...negTokens);
    } else {
      allTokens.push(...tokenizeSearchText(chunk));
    }
  }

  const nonStopTerms = allTokens.filter((t) => !STOP_WORDS.has(t));
  const terms = nonStopTerms.length > 0 ? nonStopTerms : allTokens;

  return {
    raw,
    normalizedFull: normalizeSearchText(raw.replace(/["]/g, '')),
    exactPhrases,
    negatedTerms,
    negatedPhrases,
    terms,
  };
}

function buildIndexedField(field: SmartSearchField, weight: number, rawText: string): IndexedField {
  const normalizedText = normalizeSearchText(rawText);
  const tokens = tokenizeSearchText(normalizedText);
  const stems = tokens.map(stemWord);
  return {
    field,
    weight,
    rawText,
    normalizedText,
    tokens,
    stems,
  };
}

function getStockHumanTerms(stockStatus?: string): string {
  if (stockStatus === 'OUT_OF_STOCK') return 'out of stock unavailable';
  if (stockStatus === 'LOW_STOCK') return 'low stock limited';
  if (stockStatus === 'IN_STOCK') return 'in stock available ready';
  return '';
}

function getMenuTypeHumanTerms(menuType?: string): string {
  if (menuType === 'WEEKLY') return 'weekly special rotating';
  if (menuType === 'PERMANENT') return 'regular permanent everyday menu';
  if (menuType === 'GROCERY') return 'grocery pantry mart packaged';
  if (menuType === 'SPECIAL') return 'today daily special';
  return '';
}

function formatServiceBadgesForSearch(badges?: string[]): string {
  if (!Array.isArray(badges) || badges.length === 0) return '';
  return badges
    .map((b) => {
      const spaced = String(b).replace(/_/g, ' ').toLowerCase();
      if (b === 'TAKE_OUT') return `${spaced} takeout pickup takeaway`;
      if (b === 'PHYSICAL_SHOP') return `${spaced} dine in storefront`;
      if (b === 'WOMEN_OPERATE') return `${spaced} women owned`;
      return spaced;
    })
    .join(' ');
}

function buildMenuItemFields(item: MenuItem, shop?: Shop): IndexedField[] {
  const dietaryTerms = [
    item.isVegetarian ? 'vegetarian veg veggie vegan meatless သက်သတ်လွတ်' : '',
    item.isHalal ? 'halal muslim friendly ဟလာလ်' : '',
    getMenuTypeHumanTerms(item.menuType),
    item.menuType === 'GROCERY' ? getStockHumanTerms(item.stockStatus) : '',
    item.availableDays?.join(' ') || '',
    item.specialDate || '',
    shop?.cuisineType || '',
    formatServiceBadgesForSearch(shop?.serviceBadges),
  ]
    .filter(Boolean)
    .join(' ');

  const locationTerms = [
    item.shopCountry || item.country || shop?.country || '',
    item.shopRegion || shop?.region || '',
    item.shopCity || shop?.city || '',
    shop?.locationArea || '',
    shop?.address || '',
  ]
    .filter(Boolean)
    .join(' ');

  return [
    buildIndexedField('title', 4.8, item.title || ''),
    buildIndexedField('category', 2.4, item.category || ''),
    buildIndexedField('shopName', 2.4, item.shopName || shop?.name || ''),
    buildIndexedField('description', 2.2, item.description || ''),
    buildIndexedField('unitLabel', 2.0, item.unitLabel || ''),
    buildIndexedField('tags', 1.7, dietaryTerms),
    buildIndexedField('location', 1.5, locationTerms),
  ].filter((f) => f.normalizedText.length > 0);
}

function buildShopFields(shop: Shop, shopItems: MenuItem[]): IndexedField[] {
  const dishSummary = shopItems
    .map((i) =>
      [i.title, i.category, i.description, i.unitLabel, i.isVegetarian ? 'vegetarian veg' : '', i.isHalal ? 'halal' : '']
        .filter(Boolean)
        .join(' ')
    )
    .join(' ');

  const locationTerms = [shop.country, shop.region, shop.city, shop.locationArea, shop.address]
    .filter(Boolean)
    .join(' ');

  return [
    buildIndexedField('shopName', 4.8, shop.name || ''),
    buildIndexedField('category', 2.6, shop.cuisineType || ''),
    buildIndexedField('shopBio', 2.4, shop.bio || ''),
    buildIndexedField('location', 2.0, locationTerms),
    buildIndexedField('tags', 1.8, formatServiceBadgesForSearch(shop.serviceBadges)),
    buildIndexedField('description', 1.6, dishSummary),
  ].filter((f) => f.normalizedText.length > 0);
}

interface TermMatchStrength {
  strength: number; // 0 = no match, 1.0 = exact, 0.92 = stem/prefix, 0.72 = synonym, 0.56 = fuzzy typo
  exactHits: number;
  isFuzzy: boolean;
}

function evaluateTermInField(queryTerm: string, queryStem: string, synonyms: string[], field: IndexedField): TermMatchStrength {
  if (!queryTerm) return { strength: 0, exactHits: 0, isFuzzy: false };

  let exactHits = 0;
  let stemHits = 0;
  let prefixHits = 0;

  // Myanmar script substring awareness (Burmese frequently omits spaces between words)
  if (MYANMAR_CHAR_RE.test(queryTerm)) {
    if (field.normalizedText.includes(queryTerm)) {
      return { strength: 1.0, exactHits: 1, isFuzzy: false };
    }
  }

  for (let i = 0; i < field.tokens.length; i++) {
    const tok = field.tokens[i];
    const tokStem = field.stems[i];

    if (tok === queryTerm) {
      exactHits++;
    } else if (tokStem === queryStem && queryStem.length >= 3) {
      stemHits++;
    } else if (queryTerm.length >= 3 && (tok.startsWith(queryTerm) || (tok.length >= 4 && queryTerm.startsWith(tok)))) {
      prefixHits++;
    }
  }

  if (exactHits > 0) {
    return { strength: 1.0, exactHits, isFuzzy: false };
  }
  if (stemHits > 0) {
    return { strength: 0.92, exactHits: stemHits, isFuzzy: false };
  }
  if (prefixHits > 0) {
    return { strength: 0.84, exactHits: prefixHits, isFuzzy: false };
  }

  // Compound/substring inside normalized field text (e.g. "khao" in "khaoswe" or "500g")
  if (queryTerm.length >= 4 && field.normalizedText.includes(queryTerm)) {
    return { strength: 0.8, exactHits: 1, isFuzzy: false };
  }

  // Synonym cluster match (Burmese <-> English <-> Culinary equivalence)
  if (synonyms.length > 0) {
    for (const syn of synonyms) {
      if (!syn) continue;
      if (syn.includes(' ')) {
        if (field.normalizedText.includes(syn)) {
          return { strength: 0.74, exactHits: 1, isFuzzy: false };
        }
      } else {
        const synStem = stemWord(syn);
        if (MYANMAR_CHAR_RE.test(syn) && field.normalizedText.includes(syn)) {
          return { strength: 0.74, exactHits: 1, isFuzzy: false };
        }
        for (let i = 0; i < field.tokens.length; i++) {
          if (field.tokens[i] === syn || (synStem.length >= 3 && field.stems[i] === synStem)) {
            return { strength: 0.74, exactHits: 1, isFuzzy: false };
          }
        }
      }
    }
  }

  // Bounded typo tolerance (Damerau-Levenshtein) for words >= 4 chars
  if (!MYANMAR_CHAR_RE.test(queryTerm) && queryTerm.length >= 4) {
    const maxDist = queryTerm.length >= 7 ? 2 : 1;
    let bestDist = maxDist + 1;
    for (const tok of field.tokens) {
      if (tok.length < 3 || MYANMAR_CHAR_RE.test(tok)) continue;
      // Same starting letter or transposition at start
      const sharesLead =
        tok[0] === queryTerm[0] ||
        (tok.length > 1 && queryTerm.length > 1 && tok[0] === queryTerm[1] && tok[1] === queryTerm[0]);
      if (!sharesLead && maxDist === 1) continue;

      const d = damerauLevenshteinBounded(queryTerm, tok, maxDist);
      if (d < bestDist) bestDist = d;
      if (bestDist === 1) break;
    }
    if (bestDist <= maxDist) {
      return {
        strength: bestDist === 1 ? 0.58 : 0.44,
        exactHits: 1,
        isFuzzy: true,
      };
    }
  }

  return { strength: 0, exactHits: 0, isFuzzy: false };
}

function countProximityBonus(terms: string[], field: IndexedField): number {
  if (terms.length < 2 || field.tokens.length < 2) return 0;
  const positions: Array<{ pos: number; termIdx: number }> = [];

  for (let i = 0; i < field.tokens.length; i++) {
    const tok = field.tokens[i];
    const tokStem = field.stems[i];
    for (let t = 0; t < terms.length; t++) {
      const qt = terms[t];
      const qStem = stemWord(qt);
      if (tok === qt || (qStem.length >= 3 && tokStem === qStem) || (qt.length >= 3 && tok.startsWith(qt))) {
        positions.push({ pos: i, termIdx: t });
      }
    }
  }

  if (positions.length < 2) return 0;
  let minSpan = Infinity;
  for (let i = 0; i < positions.length - 1; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      if (positions[i].termIdx !== positions[j].termIdx) {
        const span = Math.abs(positions[j].pos - positions[i].pos);
        if (span < minSpan) minSpan = span;
      }
    }
  }

  if (minSpan === 1) return 4.5;
  if (minSpan <= 3) return 2.8;
  if (minSpan <= 6) return 1.5;
  return 0;
}

function buildDescriptionSnippet(description: string, terms: string[]): string | undefined {
  if (!description || terms.length === 0) return undefined;
  const trimmed = description.trim();
  if (trimmed.length <= 140) return trimmed;

  const lower = trimmed.toLowerCase();
  let bestIdx = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term.toLowerCase());
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx;
    }
  }

  if (bestIdx === -1) {
    return `${trimmed.slice(0, 120).trimEnd()}…`;
  }

  const start = Math.max(0, bestIdx - 38);
  const end = Math.min(trimmed.length, bestIdx + 92);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < trimmed.length ? '…' : '';
  return `${prefix}${trimmed.slice(start, end).trim()}${suffix}`;
}

function evaluateDocumentList<T>(
  docs: Array<{ item: T; fields: IndexedField[]; descriptionText?: string }>,
  rawQuery: string
): SmartSearchMatch<T>[] {
  const parsed = parseSearchQuery(rawQuery);
  if (
    !parsed.normalizedFull &&
    parsed.exactPhrases.length === 0 &&
    parsed.terms.length === 0 &&
    parsed.negatedTerms.length === 0 &&
    parsed.negatedPhrases.length === 0
  ) {
    return docs.map((d) => ({
      item: d.item,
      score: 1,
      matchedFields: [],
      matchedTerms: [],
    }));
  }

  // Compute IDF weights across corpus
  const docCount = Math.max(docs.length, 1);
  const uniqueQueryStems = new Map<string, string[]>();
  const termDf = new Map<string, number>();

  for (let i = 0; i < parsed.terms.length; i++) {
    const term = parsed.terms[i];
    const nextTerm = i + 1 < parsed.terms.length ? parsed.terms[i + 1] : undefined;
    const prevTerm = i > 0 ? parsed.terms[i - 1] : undefined;
    uniqueQueryStems.set(term, expandSynonymsForTerm(term, nextTerm, prevTerm));
  }

  for (const term of parsed.terms) {
    const termStem = stemWord(term);
    let df = 0;
    for (const doc of docs) {
      const present = doc.fields.some((f) =>
        f.tokens.some((tok, i) => tok === term || f.stems[i] === termStem || (term.length >= 3 && tok.startsWith(term)))
      );
      if (present) df++;
    }
    termDf.set(term, df);
  }

  const rawMatches: Array<{
    match: SmartSearchMatch<T>;
    coverageRatio: number;
    hasNonFuzzyExactTerm: boolean;
    origIndex: number;
  }> = [];

  for (let origIndex = 0; origIndex < docs.length; origIndex++) {
    const doc = docs[origIndex];
    const combinedNormalized = doc.fields.map((f) => f.normalizedText).join(' ');

    // 1. Hard exclusion filters (-term / -"phrase")
    if (parsed.negatedPhrases.some((np) => combinedNormalized.includes(np))) {
      continue;
    }
    if (
      parsed.negatedTerms.some((nt) => {
        const nStem = stemWord(nt);
        return doc.fields.some((f) => f.tokens.some((tok, i) => tok === nt || f.stems[i] === nStem));
      })
    ) {
      continue;
    }

    // 2. Hard quoted exact phrase filters ("...")
    let missingExactPhrase = false;
    let phraseBonus = 0;
    const matchedFieldsSet = new Set<SmartSearchField>();
    const matchedTermsSet = new Set<string>();

    for (const phrase of parsed.exactPhrases) {
      let foundPhrase = false;
      for (const field of doc.fields) {
        if (field.normalizedText.includes(phrase)) {
          foundPhrase = true;
          matchedFieldsSet.add(field.field);
          matchedTermsSet.add(phrase);
          phraseBonus += field.weight * 4.0;
        }
      }
      if (!foundPhrase) {
        missingExactPhrase = true;
        break;
      }
    }
    if (missingExactPhrase) continue;

    // If query had ONLY exact phrases and negations, we already matched!
    if (parsed.terms.length === 0) {
      rawMatches.push({
        match: {
          item: doc.item,
          score: 10 + phraseBonus,
          matchedFields: Array.from(matchedFieldsSet),
          matchedTerms: Array.from(matchedTermsSet),
          descriptionSnippet:
            matchedFieldsSet.has('description') && doc.descriptionText
              ? buildDescriptionSnippet(doc.descriptionText, parsed.exactPhrases)
              : undefined,
        },
        coverageRatio: 1,
        hasNonFuzzyExactTerm: true,
        origIndex,
      });
      continue;
    }

    // 3. Score each query term across fields with BM25-like TF saturation & IDF
    let totalScore = phraseBonus;
    let matchedTermCount = 0;
    let hasNonFuzzyExactTerm = false;

    for (let ti = 0; ti < parsed.terms.length; ti++) {
      const qTerm = parsed.terms[ti];
      const qStem = stemWord(qTerm);
      const synonyms = uniqueQueryStems.get(qTerm) || [];
      const df = termDf.get(qTerm) || 0;
      const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5)) + 0.6;

      let bestTermStrength = 0;
      let termScore = 0;
      let termIsNonFuzzy = false;

      for (const field of doc.fields) {
        const evalRes = evaluateTermInField(qTerm, qStem, synonyms, field);
        if (evalRes.strength <= 0) continue;

        const avgLen = 8;
        const k1 = 1.2;
        const b = 0.45;
        const lenNorm = 1 - b + b * (Math.max(field.tokens.length, 1) / avgLen);
        const tfNorm = (evalRes.exactHits * (k1 + 1)) / (evalRes.exactHits + k1 * lenNorm);
        const contrib = field.weight * evalRes.strength * tfNorm * idf;

        termScore += contrib;
        matchedFieldsSet.add(field.field);
        if (evalRes.strength > bestTermStrength) bestTermStrength = evalRes.strength;
        if (!evalRes.isFuzzy) termIsNonFuzzy = true;
      }

      if (bestTermStrength > 0) {
        matchedTermCount++;
        matchedTermsSet.add(qTerm);
        totalScore += termScore;
        if (termIsNonFuzzy) hasNonFuzzyExactTerm = true;
      }
    }

    if (matchedTermCount === 0) continue;

    // 4. Full-phrase & multi-term proximity boosts inside high-value fields
    const queryBigramSynonyms =
      parsed.terms.length >= 2 ? SYNONYM_LOOKUP.get(parsed.terms.join(' ')) || [] : [];
    for (const field of doc.fields) {
      if (parsed.normalizedFull.length >= 3) {
        if (field.normalizedText === parsed.normalizedFull) {
          totalScore += field.weight * 5.0;
        } else if (field.normalizedText.startsWith(parsed.normalizedFull)) {
          totalScore += field.weight * 3.2;
        } else if (field.normalizedText.includes(parsed.normalizedFull)) {
          totalScore += field.weight * 2.2;
        }
      }
      if (queryBigramSynonyms.some((syn) => field.normalizedText.includes(syn))) {
        totalScore += field.weight * 1.9;
        matchedFieldsSet.add(field.field);
      }
      totalScore += countProximityBonus(parsed.terms, field) * (field.weight >= 2.2 ? 1.2 : 0.7);
    }

    const coverageRatio = matchedTermCount / parsed.terms.length;
    // Strong coverage multiplier so docs matching ALL query terms outrank partial hits decisively
    totalScore *= 0.45 + coverageRatio * coverageRatio * 1.15;

    rawMatches.push({
      match: {
        item: doc.item,
        score: Number(totalScore.toFixed(4)),
        matchedFields: Array.from(matchedFieldsSet),
        matchedTerms: Array.from(matchedTermsSet),
        descriptionSnippet:
          matchedFieldsSet.has('description') && doc.descriptionText
            ? buildDescriptionSnippet(doc.descriptionText, parsed.terms)
            : undefined,
      },
      coverageRatio,
      hasNonFuzzyExactTerm,
      origIndex,
    });
  }

  if (rawMatches.length === 0) return [];

  // Prefer full multi-term AND matches whenever at least one item covers all terms.
  // For 3+ token natural-language queries (e.g. "spicy coconut chicken soup"), allow >=60% coverage fallback if strict AND is empty.
  const fullCoverageMatches = rawMatches.filter((m) => m.coverageRatio >= 0.999);
  const selected =
    fullCoverageMatches.length > 0
      ? fullCoverageMatches
      : parsed.terms.length >= 3
      ? rawMatches.filter((m) => m.coverageRatio >= 0.6)
      : parsed.terms.length === 2
      ? []
      : rawMatches;

  const finalPool = (selected.length > 0 ? selected : []).filter(
    (m) => m.hasNonFuzzyExactTerm || m.match.score >= 1.2
  );

  finalPool.sort((a, b) => {
    const scoreDiff = b.match.score - a.match.score;
    // Keep near-ties deterministic by original source order
    if (Math.abs(scoreDiff) < 0.05) {
      return a.origIndex - b.origIndex;
    }
    return scoreDiff;
  });

  return finalPool.map((m) => m.match);
}

export function searchMenuItems(
  items: MenuItem[],
  query: string,
  shopsLookup: Shop[] = []
): SmartSearchMatch<MenuItem>[] {
  if (!query || !query.trim()) {
    return items.map((item) => ({
      item,
      score: 1,
      matchedFields: [],
      matchedTerms: [],
    }));
  }

  const shopMap = new Map(shopsLookup.map((s) => [s.id, s]));
  const docs = items.map((item) => ({
    item,
    fields: buildMenuItemFields(item, shopMap.get(item.shopId)),
    descriptionText: item.description,
  }));

  return evaluateDocumentList(docs, query);
}

export function searchShops(
  shops: Shop[],
  query: string,
  allItems: MenuItem[] = []
): SmartSearchMatch<Shop>[] {
  if (!query || !query.trim()) {
    return shops.map((item) => ({
      item,
      score: 1,
      matchedFields: [],
      matchedTerms: [],
    }));
  }

  const itemsByShop = new Map<string, MenuItem[]>();
  for (const item of allItems) {
    if (!item?.shopId) continue;
    const arr = itemsByShop.get(item.shopId) || [];
    arr.push(item);
    itemsByShop.set(item.shopId, arr);
  }

  const docs = shops.map((shop) => ({
    item: shop,
    fields: buildShopFields(shop, itemsByShop.get(shop.id) || []),
    descriptionText: shop.bio,
  }));

  return evaluateDocumentList(docs, query);
}

export function getSmartSearchSuggestions(
  query: string,
  items: MenuItem[],
  shops: Shop[] = [],
  limit = 7
): SmartSuggestion[] {
  const trimmed = (query || '').trim();
  const qNorm = normalizeSearchText(trimmed);

  // Popular defaults when search bar is empty & focused (prioritize real items & categories present in catalog)
  if (!qNorm) {
    const emptyLimit = Math.min(limit, 5);
    const defaults: Array<{ text: string; kind: SmartSuggestion['kind']; subtitle: string }> = [];
    const seen = new Set<string>();

    // Add top dish titles actually present in the catalog first
    for (const item of items.slice(0, 20)) {
      if (defaults.length >= 3) break;
      const key = item.title.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        defaults.push({
          text: item.title,
          kind: 'dish',
          subtitle: item.category,
        });
      }
    }

    // Add active categories present in the catalog
    const activeCats = Array.from(new Set(items.map((i) => i.category).filter(Boolean)));
    for (const cat of activeCats) {
      if (defaults.length >= emptyLimit) break;
      const key = cat.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        defaults.push({
          text: cat,
          kind: 'category',
          subtitle: 'Category',
        });
      }
    }

    const popularChips = [
      { text: 'Mohinga', subtitle: 'Popular Burmese noodle soup' },
      { text: 'Tea Leaf Salad', subtitle: 'Fermented laphet & crunchy beans' },
      { text: 'Halal', subtitle: 'Halal-friendly dishes & kitchens' },
      { text: 'Vegetarian', subtitle: 'Plant-based & meatless options' },
      { text: 'Spicy', subtitle: 'Chili & bold flavorful dishes' },
    ];

    for (const chip of popularChips) {
      if (defaults.length >= emptyLimit) break;
      if (seen.has(chip.text.toLowerCase())) continue;
      if (items.length > 0 && searchMenuItems(items, chip.text, shops).length === 0) continue;
      seen.add(chip.text.toLowerCase());
      defaults.push({
        text: chip.text,
        kind: 'trending',
        subtitle: chip.subtitle,
      });
    }

    return defaults.slice(0, emptyLimit).map((d, i) => ({ id: `sug_def_${i}`, ...d }));
  }

  const candidates: Array<SmartSuggestion & { rank: number }> = [];
  const seenText = new Set<string>();

  const pushCandidate = (sug: Omit<SmartSuggestion, 'id'>, rank: number) => {
    const key = sug.text.trim().toLowerCase();
    if (!key || seenText.has(key)) return;
    seenText.add(key);
    candidates.push({ id: `sug_${key}_${candidates.length}`, ...sug, rank });
  };

  // 1. Matching categories
  const categorySet = new Set(items.map((i) => i.category).filter(Boolean));
  for (const cat of categorySet) {
    const cNorm = normalizeSearchText(cat);
    if (cNorm.includes(qNorm) || cNorm.startsWith(qNorm)) {
      pushCandidate(
        { text: cat, kind: 'category', subtitle: 'Category' },
        cNorm.startsWith(qNorm) ? 95 : 72
      );
    }
  }

  // 2. Matching shop names
  for (const shop of shops) {
    const sNorm = normalizeSearchText(shop.name);
    if (sNorm.includes(qNorm)) {
      pushCandidate(
        {
          text: shop.name,
          kind: 'shop',
          subtitle: [shop.cuisineType, shop.city || shop.locationArea].filter(Boolean).join(' · '),
        },
        sNorm.startsWith(qNorm) ? 92 : 76
      );
    }
  }

  // 3. Matching dish titles & description keywords
  const matchedDishes = searchMenuItems(items, trimmed, shops);
  for (const match of matchedDishes.slice(0, limit * 2)) {
    const item = match.item;
    const tNorm = normalizeSearchText(item.title);
    const titleBoost = tNorm.startsWith(qNorm) ? 40 : tNorm.includes(qNorm) ? 25 : 0;
    pushCandidate(
      {
        text: item.title,
        kind: 'dish',
        subtitle: [item.shopName, match.matchedFields.includes('description') ? 'In description' : item.category]
          .filter(Boolean)
          .join(' · '),
      },
      match.score * 5 + titleBoost
    );
  }

  // 4. Keyword completion from descriptions (e.g., typing "lem" -> "lemongrass")
  const descWordsFreq = new Map<string, number>();
  for (const item of items) {
    for (const tok of tokenizeSearchText(item.description)) {
      if (tok.length < 4 || STOP_WORDS.has(tok)) continue;
      if (tok.startsWith(qNorm) && tok !== qNorm) {
        descWordsFreq.set(tok, (descWordsFreq.get(tok) || 0) + 1);
      }
    }
  }
  for (const [word, freq] of Array.from(descWordsFreq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3)) {
    pushCandidate(
      {
        text: word,
        kind: 'keyword',
        subtitle: `Mentioned in ${freq} dish description${freq === 1 ? '' : 's'}`,
      },
      68 + Math.min(freq, 10)
    );
  }

  return candidates
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit)
    .map(({ rank: _rank, ...rest }) => rest);
}

export function getDidYouMeanSuggestion(
  query: string,
  items: MenuItem[],
  shops: Shop[] = []
): string | null {
  const parsed = parseSearchQuery(query);
  if (parsed.terms.length === 0) return null;

  // Build vocabulary from titles, categories, shops, and descriptions
  const vocabFreq = new Map<string, number>();
  const addTokens = (text: string | undefined, weight: number) => {
    for (const tok of tokenizeSearchText(text)) {
      if (tok.length < 3 || STOP_WORDS.has(tok) || MYANMAR_CHAR_RE.test(tok)) continue;
      vocabFreq.set(tok, (vocabFreq.get(tok) || 0) + weight);
    }
  };

  for (const item of items) {
    addTokens(item.title, 4);
    addTokens(item.category, 2);
    addTokens(item.description, 1);
    addTokens(item.unitLabel, 2);
  }
  for (const shop of shops) {
    addTokens(shop.name, 3);
    addTokens(shop.cuisineType, 2);
  }

  let changed = false;
  const correctedTokens: string[] = [];

  for (const qTerm of parsed.terms) {
    if (vocabFreq.has(qTerm) || qTerm.length < 3 || MYANMAR_CHAR_RE.test(qTerm)) {
      correctedTokens.push(qTerm);
      continue;
    }

    const maxDist = qTerm.length >= 5 ? 2 : 1;
    let bestWord: string | null = null;
    let bestScore = -1;

    for (const [candidate, freq] of vocabFreq.entries()) {
      if (Math.abs(candidate.length - qTerm.length) > maxDist) continue;
      const dist = damerauLevenshteinBounded(qTerm, candidate, maxDist);
      if (dist <= maxDist) {
        const candidateScore = (maxDist + 1 - dist) * 200 + freq;
        if (candidateScore > bestScore) {
          bestScore = candidateScore;
          bestWord = candidate;
        }
      }
    }

    if (bestWord && bestWord !== qTerm) {
      correctedTokens.push(bestWord);
      changed = true;
    } else {
      correctedTokens.push(qTerm);
    }
  }

  if (!changed) return null;
  const candidateQuery = correctedTokens.join(' ');
  const testMatches = searchMenuItems(items, candidateQuery, shops);
  return testMatches.length > 0 ? candidateQuery : null;
}

export function buildHighlightedTextParts(
  text: string,
  query: string
): Array<{ text: string; highlighted: boolean }> {
  if (!text || !query || !query.trim()) {
    return [{ text, highlighted: false }];
  }

  const parsed = parseSearchQuery(query);
  const rawTerms = [...parsed.exactPhrases, ...parsed.terms]
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  if (rawTerms.length === 0) {
    return [{ text, highlighted: false }];
  }

  const matchBases = new Set<string>(rawTerms);
  for (const t of rawTerms) {
    if (!MYANMAR_CHAR_RE.test(t) && !t.includes(' ')) {
      const st = stemWord(t);
      const base = st.endsWith('i') && st.length >= 4 ? st.slice(0, -1) : st;
      if (base.length >= 3) matchBases.add(base);
    }
  }

  const baseList = Array.from(matchBases).sort((a, b) => b.length - a.length);
  const escaped = baseList.map((t) => `${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[a-z]*`);
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const segments = text.split(re);

  return segments
    .filter((seg) => seg.length > 0)
    .map((seg) => ({
      text: seg,
      highlighted: baseList.some((t) => seg.toLowerCase().startsWith(t.toLowerCase())),
    }));
}
