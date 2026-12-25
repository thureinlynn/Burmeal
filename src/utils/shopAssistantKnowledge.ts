import { FOOD_CATEGORIES } from './foodCategories';
import type { AssistantMenuItemSnapshot, AssistantShopSnapshot } from '../server/shopAssistant';
import {
  SanitizedNewMenuItemInput,
  computeShopInsights,
  validateShopAssistantImageUrl,
} from './shopAssistantHelpers';

export const BURMEAL_ASSISTANT_NAME = 'BurMeal Help';

export const ASSISTANT_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const ASSISTANT_UPLOAD_MAX_MB_LABEL = '5 MB';
export const ASSISTANT_UPLOAD_FORMATS_LABEL = 'JPEG, PNG, WebP, or GIF';

export interface CulinaryTaxonomyEntry {
  terms: string[];
  canonicalEn: string;
  canonicalMy: string;
  recommendedCategory: string;
  typicalMenuType: 'PERMANENT' | 'WEEKLY' | 'SPECIAL' | 'GROCERY';
  dietaryNotes: string;
}

export const BURMEAL_CULINARY_TAXONOMY: readonly CulinaryTaxonomyEntry[] = [
  {
    terms: ['mohinga', 'mote hin khar', 'မုန့်ဟင်းခါး', 'catfish', 'banana stem'],
    canonicalEn: 'Mohinga',
    canonicalMy: 'မုန့်ဟင်းခါး',
    recommendedCategory: 'Noodles & Broth',
    typicalMenuType: 'WEEKLY',
    dietaryNotes: 'Traditionally catfish & fish-sauce broth; usually not vegetarian unless explicitly made with mushroom/soy broth.',
  },
  {
    terms: ['ohn no khao swe', 'coconut noodle', 'အုန်းနို့ခေါက်ဆွဲ', 'ohno'],
    canonicalEn: 'Ohn No Khao Swe',
    canonicalMy: 'အုန်းနို့ခေါက်ဆွဲ',
    recommendedCategory: 'Noodles & Broth',
    typicalMenuType: 'WEEKLY',
    dietaryNotes: 'Coconut chicken broth; can be Halal if Halal chicken is used.',
  },
  {
    terms: ['shan noodle', 'shan khao swe', 'ရှမ်းခေါက်ဆွဲ', 'tofu nway', 'တိုဟူးနွေး'],
    canonicalEn: 'Shan Noodles / Tofu Nway',
    canonicalMy: 'ရှမ်းခေါက်ဆွဲ / တိုဟူးနွေး',
    recommendedCategory: 'Shan & Regional Noodles',
    typicalMenuType: 'PERMANENT',
    dietaryNotes: 'Ask whether chicken, pork, or vegetarian/vegan chickpea tofu topping is used; contains peanuts/sesame.',
  },
  {
    terms: ['nan gyi', 'nangyi', 'နန်းကြီးသုပ်', 'nan gyi thoke'],
    canonicalEn: 'Nan Gyi Thoke',
    canonicalMy: 'နန်းကြီးသုပ်',
    recommendedCategory: 'Noodles & Broth',
    typicalMenuType: 'PERMANENT',
    dietaryNotes: 'Thick rice noodle chicken curry salad with roasted chickpea powder and hard-boiled egg.',
  },
  {
    terms: ['laphet', 'lahpet', 'tea leaf', 'လက်ဖက်သုပ်', 'လက်ဖက်'],
    canonicalEn: 'Tea Leaf Salad (Laphet Thoke)',
    canonicalMy: 'လက်ဖက်သုပ်',
    recommendedCategory: 'Salads & Let-Thoke',
    typicalMenuType: 'PERMANENT',
    dietaryNotes: 'Usually Vegetarian if no dried shrimp/fish sauce; contains peanuts, sesame & fried beans/garlic.',
  },
  {
    terms: ['gyin thoke', 'ginger salad', 'ချင်းသုပ်', 'myin khwar', 'pennywort', 'samusa thoke'],
    canonicalEn: 'Burmese Salad',
    canonicalMy: 'အသုပ်စုံ',
    recommendedCategory: 'Salads & Let-Thoke',
    typicalMenuType: 'PERMANENT',
    dietaryNotes: 'Confirm whether dried shrimp powder or fish sauce is excluded for vegetarian guests.',
  },
  {
    terms: ['danbauk', 'biryani', 'ဒံပေါက်', 'curry', 'ဟင်း', 'rice', 'htamin', 'wet thar', 'kyet thar'],
    canonicalEn: 'Burmese Rice & Curry / Biryani',
    canonicalMy: 'ထမင်းနှင့်ဟင်း / ဒံပေါက်',
    recommendedCategory: 'Burmese Curries & Stews',
    typicalMenuType: 'PERMANENT',
    dietaryNotes: 'Important to confirm Halal certification for chicken/beef/mutton curries and Danbauk.',
  },
  {
    terms: ['samosa', 'စမူဆာ', 'bu thee kyaw', 'ဘူးသီးကြော်', 'spring roll', 'ကော်ပြန့်', 'mont', 'မုန့်', 'shwe yin aye', 'falooda'],
    canonicalEn: 'Burmese Snacks & Desserts',
    canonicalMy: 'အကြော်နှင့် မုန့်အမျိုးမျိုး',
    recommendedCategory: 'Street Food & Fritters',
    typicalMenuType: 'PERMANENT',
    dietaryNotes: 'Vegetable samosas & fried gourd are often vegetarian/Halal when fried in plant oil.',
  },
  {
    terms: ['milk tea', 'laphet yay', 'လက်ဖက်ရည်', 'coffee', 'ကော်ဖီ', 'tamarind', 'juice'],
    canonicalEn: 'Burmese Milk Tea & Drinks',
    canonicalMy: 'လက်ဖက်ရည်နှင့် သောက်စရာ',
    recommendedCategory: 'Tea, Coffee & Beverages',
    typicalMenuType: 'PERMANENT',
    dietaryNotes: 'Condensed/evaporated milk tea is vegetarian (not vegan unless plant milk).',
  },
  {
    terms: ['balachaung', 'ဗာလချောင်', 'ngapi', 'ငါးပိ', 'bottle', 'pack', 'jar', 'frozen', 'dried fish', 'pickled tea', 'grocery', 'ကုန်ခြောက်'],
    canonicalEn: 'Burmese Grocery / Pantry Item',
    canonicalMy: 'မြန်မာကုန်ခြောက်ပစ္စည်း',
    recommendedCategory: 'Dry Pantry & Spices',
    typicalMenuType: 'GROCERY',
    dietaryNotes: 'For GROCERY items always specify unitLabel (e.g., "250g jar", "1 pack") and stockStatus.',
  },
  {
    terms: ['bento', 'lunch box', 'ထမင်းဘူး', 'platter', 'tray', 'catering', 'ပွဲ'],
    canonicalEn: 'Bento / Catering Tray',
    canonicalMy: 'ထမင်းဘူး / ပါတီပွဲအစီအစဉ်',
    recommendedCategory: 'Rice & Main Dishes',
    typicalMenuType: 'PERMANENT',
    dietaryNotes: 'Specify serving count or box contents and pre-order notice if needed.',
  },
];

export interface KnowledgeSlice {
  id: string;
  tags: string[];
  title: string;
  content: string;
}

export const BURMEAL_PLATFORM_KNOWLEDGE_SLICES: readonly KnowledgeSlice[] = [
  {
    id: 'add_item_completeness',
    tags: ['add', 'new', 'create', 'post', 'dish', 'item', 'menu', 'upload', 'photo', 'image', 'ထည့်', 'အသစ်', 'မီနူး', 'ဓာတ်ပုံ'],
    title: 'Adding Menu Items — Completeness & Photo Policy',
    content: [
      'Before calling addMenuItem for a NEW dish, gather complete information instead of guessing missing details:',
      '1) Dish/Item Title & realistic numeric Price (matching the shop country currency).',
      '2) Menu Type: PERMANENT (Regular Menu), WEEKLY (requires availableDays like Sat/Sun, auto-expires 48h, max 5 Free / 25 Pro active), SPECIAL (One-Day Special, requires specialDate YYYY-MM-DD), or GROCERY (requires unitLabel like "250g pack" and stockStatus: IN_STOCK/LOW_STOCK/OUT_OF_STOCK).',
      `3) Category from BurMeal categories (${FOOD_CATEGORIES.join(', ')}).`,
      '4) Short appetizing Description (key ingredients, flavor, portion size).',
      '5) Explicit Dietary confirmation: ask whether the dish is Halal and/or Vegetarian rather than assuming.',
      `6) Dish Photo: MUST ask the owner to attach a dish photo using the image button below (limit: under ${ASSISTANT_UPLOAD_MAX_MB_LABEL}, ${ASSISTANT_UPLOAD_FORMATS_LABEL}; phone photos are auto-compressed) BEFORE saving — ONLY call addMenuItem with allowNoImage=true if the owner explicitly chooses to save without a photo.`,
    ].join('\n'),
  },
  {
    id: 'shop_info_completeness',
    tags: ['shop', 'profile', 'info', 'hours', 'open', 'close', 'address', 'area', 'city', 'region', 'country', 'phone', 'whatsapp', 'viber', 'line', 'facebook', 'bio', 'location', 'gps', 'ဆိုင်', 'ဖွင့်ချိန်', 'လိပ်စာ', 'ဖုန်း'],
    title: 'Shop Info Completeness & Follow-Up Rules',
    content: [
      'When the owner asks to update Shop Info (or asks vaguely like "update my shop" / "change hours" / "edit location"):',
      '- Never save half-specified edits (e.g., opening time without closing time, short 1-word bio, partial phone number < 7 digits). Ask clear follow-up questions first.',
      '- Check essential Shop Profile fields: Shop Name, Bio/Story (12+ chars), Opening Hours (days + open–close times), Open/Closed status, City/Region/Country, Street Address or Neighborhood/Area, Direct Contact (Phone, WhatsApp, Viber, LINE, or Facebook), Service Badges, Profile Photo & Cover Banner.',
      `- Note on Shop Profile/Cover Photos: Assistant chat only attaches dish/special photos; to update Shop Profile Avatar or Cover Banner, guide the owner to Shop Settings (images must also be under ${ASSISTANT_UPLOAD_MAX_MB_LABEL}, ${ASSISTANT_UPLOAD_FORMATS_LABEL}).`,
      '- Even after applying a valid shop edit, review remaining missing Shop Info fields and ask 1–2 concise follow-up questions if important customer fields are still blank.',
    ].join('\n'),
  },
  {
    id: 'weekly_special_rules',
    tags: ['weekly', 'special', '48h', 'daily', 'schedule', 'day', 'expire', 'အပတ်စဉ်', 'အထူး'],
    title: 'Weekly Highlight, One-Day Special & 48h Daily Special Rules',
    content: [
      '- WEEKLY items stay active for 48 hours and require availableDays (e.g. ["Sat","Sun"]). Free shops allow up to 5 active Weekly items; Pro allows 25.',
      '- SPECIAL (One-Day Special) items require specialDate (YYYY-MM-DD).',
      '- createDailySpecialPost publishes 1 active 48-hour public Home Feed announcement post at a time.',
    ].join('\n'),
  },
  {
    id: 'grocery_bulk_delete_rules',
    tags: ['grocery', 'stock', 'unit', 'bulk', 'discount', 'price', 'delete', 'remove', 'ကုန်ခြောက်', 'လက်ကျန်', 'ဖျက်'],
    title: 'Grocery Inventory, Bulk Edits & Safe Deletion',
    content: [
      '- GROCERY items work best with unitLabel (e.g., "500g bottle", "1 pack") and stockStatus (IN_STOCK, LOW_STOCK, OUT_OF_STOCK).',
      '- bulkUpdateMenuItems can adjust up to 25 items at once (% delta, fixed delta, availableDays, stockStatus, dietary tags).',
      '- deleteMenuItem NEVER deletes immediately; it returns a confirmation card requiring an explicit click from the owner.',
    ].join('\n'),
  },
];

function tokenizeForMatch(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .normalize('NFC')
    .split(/[\s,.;:!?/()[\]{}"'`~@#$%^&*+=<>|\\-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function retrieveSimilarMenuItems(
  menuItems: AssistantMenuItemSnapshot[],
  queryText: string,
  limit = 5
): AssistantMenuItemSnapshot[] {
  if (!Array.isArray(menuItems) || menuItems.length === 0) return [];
  const cleanQuery = (queryText || '').trim().toLowerCase().normalize('NFC');
  if (!cleanQuery) return menuItems.slice(0, limit);

  const tokens = tokenizeForMatch(cleanQuery);
  const scored = menuItems.map((item) => {
    const haystack = `${item.title} ${item.category} ${item.description} ${item.menuType}`.toLowerCase().normalize('NFC');
    let score = 0;
    if (item.title.toLowerCase().normalize('NFC') === cleanQuery) score += 100;
    else if (cleanQuery.includes(item.title.toLowerCase().normalize('NFC'))) score += 35;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 10;
    }
    return { item, score };
  });

  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

export function matchCulinaryTaxonomy(queryText: string): CulinaryTaxonomyEntry[] {
  const q = String(queryText || '').toLowerCase().normalize('NFC');
  if (!q) return [];
  return BURMEAL_CULINARY_TAXONOMY.filter((entry) =>
    entry.terms.some((term) => q.includes(term.toLowerCase().normalize('NFC')))
  ).slice(0, 3);
}

export function retrieveBurMealShopRagContext(params: {
  shop: AssistantShopSnapshot;
  menuItems: AssistantMenuItemSnapshot[];
  userMessage: string;
  attachedImageUrl?: string;
}): string {
  const { shop, menuItems, userMessage, attachedImageUrl } = params;
  const q = String(userMessage || '').toLowerCase().normalize('NFC');

  const insights = computeShopInsights(shop, menuItems, 0, 0);
  const weeklyLimit = shop.isPremium ? 25 : 5;
  const weeklyUsed = insights.byMenuType.WEEKLY;

  // Pick relevant knowledge slices (always include add_item & shop_info when relevant, or fallback to top 2)
  const matchedSlices = BURMEAL_PLATFORM_KNOWLEDGE_SLICES.filter((slice) =>
    slice.tags.some((tag) => q.includes(tag.toLowerCase()))
  );
  const activeSlices =
    matchedSlices.length > 0
      ? matchedSlices
      : [BURMEAL_PLATFORM_KNOWLEDGE_SLICES[0], BURMEAL_PLATFORM_KNOWLEDGE_SLICES[1]];

  const matchedDishes = matchCulinaryTaxonomy(userMessage);
  const similarItems = retrieveSimilarMenuItems(menuItems, userMessage, 5);

  const lines: string[] = [
    '[BURMEAL RAG KNOWLEDGE & GROUNDING]',
    `Assistant Identity: ${BURMEAL_ASSISTANT_NAME}`,
    `Shop Profile Completeness: ${insights.completenessScore}% | Total Menu Items: ${insights.totalItems} (Regular: ${insights.byMenuType.PERMANENT}, Weekly: ${weeklyUsed}/${weeklyLimit}, Special: ${insights.byMenuType.SPECIAL}, Grocery: ${insights.byMenuType.GROCERY})`,
    `Missing Shop Profile Fields: ${
      insights.missingProfileFields.length > 0 ? insights.missingProfileFields.join('; ') : 'None — profile is complete!'
    }`,
    `Items Missing Descriptions: ${insights.missingDescriptionCount} | Low/Out-of-Stock Items: ${insights.lowOrOutOfStockCount}`,
    `Upload Limit Policy: Photos must be under ${ASSISTANT_UPLOAD_MAX_MB_LABEL} (${ASSISTANT_UPLOAD_FORMATS_LABEL}). Attached photo this turn: ${
      attachedImageUrl ? 'YES' : 'NO'
    }`,
  ];

  if (matchedDishes.length > 0) {
    lines.push('Culinary Taxonomy Matches:');
    for (const d of matchedDishes) {
      lines.push(
        `- ${d.canonicalEn} (${d.canonicalMy}) -> Category: "${d.recommendedCategory}", Typical Menu: ${d.typicalMenuType}. Note: ${d.dietaryNotes}`
      );
    }
  }

  if (similarItems.length > 0) {
    lines.push('Most Relevant Existing Items in This Shop (check before adding duplicates or editing):');
    for (const item of similarItems) {
      lines.push(
        `- [${item.id}] "${item.title}" | ${item.menuType} | ${item.category} | Price: ${item.price} | Photo: ${
          item.image ? 'yes' : 'missing'
        }`
      );
    }
  }

  lines.push('Retrieved Operating Rules:');
  for (const slice of activeSlices) {
    lines.push(`[${slice.title}]\n${slice.content}`);
  }

  return lines.join('\n');
}

export interface AddMenuItemCompletenessResult {
  complete: boolean;
  missingFields: string[];
  duplicateTitleMatch?: string;
  guidanceEn: string;
  guidanceMy: string;
}

export function evaluateAddMenuItemCompleteness(params: {
  rawArgs: Record<string, unknown>;
  parsed: SanitizedNewMenuItemInput;
  attachedImageUrl?: string;
  existingMenuItems: AssistantMenuItemSnapshot[];
  shopCountry?: string;
}): AddMenuItemCompletenessResult {
  const { rawArgs, parsed, attachedImageUrl, existingMenuItems, shopCountry } = params;
  const missingFields: string[] = [];

  if (!parsed.title || parsed.title.trim().length < 2) {
    missingFields.push('title');
  }

  const rawPriceMissing =
    rawArgs.price === undefined ||
    rawArgs.price === null ||
    String(rawArgs.price).trim() === '' ||
    !Number.isFinite(parsed.price) ||
    (parsed.price <= 0 && rawArgs.allowFreeItem !== true);
  if (rawPriceMissing) {
    missingFields.push('price');
  }

  const rawMenuTypeProvided =
    typeof rawArgs.menuType === 'string' && rawArgs.menuType.trim().length > 0;
  if (!rawMenuTypeProvided) {
    missingFields.push('menuType');
  }

  if (parsed.menuType === 'WEEKLY' && (!parsed.availableDays || parsed.availableDays.length === 0)) {
    missingFields.push('availableDays');
  }

  if (parsed.menuType === 'SPECIAL' && !parsed.specialDate) {
    missingFields.push('specialDate');
  }

  if (parsed.menuType === 'GROCERY' && (!parsed.unitLabel || parsed.unitLabel.trim().length < 2)) {
    missingFields.push('unitLabel');
  }

  const rawCategoryProvided =
    typeof rawArgs.category === 'string' &&
    rawArgs.category.trim().length > 0 &&
    FOOD_CATEGORIES.includes(parsed.category);
  if (!rawCategoryProvided) {
    missingFields.push('category');
  }

  if ((!parsed.description || parsed.description.trim().length < 4) && rawArgs.allowNoDescription !== true) {
    missingFields.push('description');
  }

  const dietaryConfirmed =
    rawArgs.dietaryConfirmed === true ||
    rawArgs.isHalal === true ||
    rawArgs.isVegetarian === true;
  if (!dietaryConfirmed) {
    missingFields.push('dietaryStatus');
  }

  const resolvedImage =
    validateShopAssistantImageUrl(attachedImageUrl) ||
    validateShopAssistantImageUrl(rawArgs.image) ||
    parsed.image;
  const allowNoImage = rawArgs.allowNoImage === true;
  if (!resolvedImage && !allowNoImage) {
    missingFields.push('image');
  }

  const duplicate = existingMenuItems.find(
    (item) =>
      item.title.trim().normalize('NFC').toLowerCase() ===
      parsed.title.trim().normalize('NFC').toLowerCase()
  );

  if (missingFields.length === 0) {
    return {
      complete: true,
      missingFields: [],
      ...(duplicate ? { duplicateTitleMatch: duplicate.title } : {}),
      guidanceEn: '',
      guidanceMy: '',
    };
  }

  const promptsEn: string[] = [];
  const promptsMy: string[] = [];

  if (missingFields.includes('price')) {
    const currencyHint = shopCountry ? ` (${shopCountry} currency)` : '';
    promptsEn.push(`Price${currencyHint}`);
    promptsMy.push(`ဈေးနှုန်း${shopCountry ? ` (${shopCountry} ငွေကြေး)` : ''}`);
  }
  if (missingFields.includes('menuType')) {
    promptsEn.push('Menu type (Regular, Weekly, One-Day Special, or Grocery)');
    promptsMy.push('မီနူးအမျိုးအစား (ပုံမှန် / အပတ်စဉ် / တစ်ရက်အထူး / ကုန်ခြောက်)');
  }
  if (missingFields.includes('availableDays')) {
    promptsEn.push('Available days for Weekly menu (e.g., Sat, Sun)');
    promptsMy.push('အပတ်စဉ် ရရှိနိုင်မည့်နေ့များ (ဥပမာ စနေ၊ တနင်္ဂနွေ)');
  }
  if (missingFields.includes('specialDate')) {
    promptsEn.push('Special date (YYYY-MM-DD) for One-Day Special');
    promptsMy.push('တစ်ရက်အထူး ရက်စွဲ (YYYY-MM-DD)');
  }
  if (missingFields.includes('unitLabel')) {
    promptsEn.push('Unit/pack size & stock status (e.g., 250g jar, In Stock)');
    promptsMy.push('အလေးချိန်/အထုပ်အတိုင်းအတာနှင့် လက်ကျန်အခြေအနေ (ဥပမာ 250g ဘူး)');
  }
  if (missingFields.includes('category')) {
    promptsEn.push(`Category (${FOOD_CATEGORIES.slice(0, 4).join(', ')}, etc.)`);
    promptsMy.push('ဟင်းလျာအမျိုးအစား (ဥပမာ Noodles & Broth, Burmese Curries & Stews)');
  }
  if (missingFields.includes('description')) {
    promptsEn.push('Brief description (key ingredients, taste, or portion)');
    promptsMy.push('အသေးစိတ်ဖော်ပြချက် (ပါဝင်ပစ္စည်း သို့မဟုတ် ပွဲအရွယ်အစား)');
  }
  if (missingFields.includes('dietaryStatus')) {
    promptsEn.push('Dietary info: Is it Halal and/or Vegetarian?');
    promptsMy.push('ဟာလာလ် (Halal) နှင့် သက်သတ်လွတ် (Vegetarian) ဟုတ်/မဟုတ်');
  }
  if (missingFields.includes('image')) {
    promptsEn.push(
      `Dish photo: please attach a photo under ${ASSISTANT_UPLOAD_MAX_MB_LABEL} (${ASSISTANT_UPLOAD_FORMATS_LABEL}; phone photos auto-compress) using the photo button below — or say "save without photo"`
    );
    promptsMy.push(
      `ဟင်းပွဲဓာတ်ပုံ (${ASSISTANT_UPLOAD_MAX_MB_LABEL} အောက် ${ASSISTANT_UPLOAD_FORMATS_LABEL} ဖိုင်ကို အောက်က ပုံခလုတ်မှ ပူးတွဲပေးပါ — ပုံမပါဘဲ သိမ်းလိုပါက "ဓာတ်ပုံမထည့်ဘဲ သိမ်းမယ်" ဟု ပြောနိုင်ပါသည်)`
    );
  }

  return {
    complete: false,
    missingFields,
    ...(duplicate ? { duplicateTitleMatch: duplicate.title } : {}),
    guidanceEn: `Before saving "${parsed.title || 'this item'}", ask the owner for: ${promptsEn.join('; ')}.`,
    guidanceMy: `"${parsed.title || 'ဤဟင်းလျာ'}" ကို မသိမ်းမီ ဤအချက်များကို ထပ်မံမေးမြန်းပါ: ${promptsMy.join('၊ ')}။`,
  };
}

export interface ShopUpdateCompletenessResult {
  complete: boolean;
  issues: Array<{ field: string; messageEn: string; messageMy: string }>;
  remainingMissingProfileFields: string[];
}

export function evaluateShopUpdateCompleteness(params: {
  cleanUpdates: Record<string, unknown>;
  currentShop: AssistantShopSnapshot;
}): ShopUpdateCompletenessResult {
  const { cleanUpdates, currentShop } = params;
  const issues: Array<{ field: string; messageEn: string; messageMy: string }> = [];

  if (Object.keys(cleanUpdates).length === 0) {
    issues.push({
      field: 'shopInfo',
      messageEn:
        'Ask which Shop Info fields they want to update (e.g., Shop Name, Bio, Opening Hours, Open/Closed status, Phone/WhatsApp/Viber/LINE/Facebook, Address/Area, City/Region/Country).',
      messageMy:
        'ဆိုင်အချက်အလက် မည်သည့်အပိုင်းကို ပြင်လိုကြောင်း မေးပါ (ဥပမာ ဆိုင်အမည်၊ ဆိုင်အကြောင်း၊ ဖွင့်ချိန်၊ ဖုန်း/WhatsApp/Viber/LINE/Facebook၊ လိပ်စာ၊ မြို့/ဒေသ)။',
    });
  }

  if (typeof cleanUpdates.operatingHours === 'string') {
    const hours = cleanUpdates.operatingHours.trim();
    const is24h = /24\s*\/?\s*7|24\s*hours?|၂၄\s*နာရီ|closed\s*today|temp/i.test(hours);
    const hasRangeSeparator = /[-–—~]|to|until|မှ/i.test(hours);
    const timeMatches = hours.match(/\d{1,2}(?::\d{2})?\s*(?:am|pm|နာရီ)?/gi) || [];
    if (!is24h && (!hasRangeSeparator || timeMatches.length < 2)) {
      issues.push({
        field: 'operatingHours',
        messageEn:
          'Operating hours look incomplete. Ask for both opening and closing times plus days (e.g., "Mon–Sun 9:00 AM – 8:00 PM").',
        messageMy:
          'ဆိုင်ဖွင့်ချိန် မပြည့်စုံသေးပါ။ ဖွင့်ချိန်နှင့် ပိတ်ချိန် နှစ်ခုလုံးနှင့် ရက်များကို မေးပါ (ဥပမာ "နေ့စဉ် မနက် ၉ နာရီ – ည ၈ နာရီ")။',
      });
    }
  }

  if (typeof cleanUpdates.bio === 'string' && cleanUpdates.bio.trim().length < 10) {
    issues.push({
      field: 'bio',
      messageEn:
        'Shop bio is very short. Ask what specialty dishes or story they want customers to know (1–2 sentences).',
      messageMy:
        'ဆိုင်မိတ်ဆက်စာ တိုလွန်းနေပါသည်။ ဆိုင်၏ အထူးဟင်းလျာ သို့မဟုတ် ဝန်ဆောင်မှုအကြောင်း ၁–၂ ကြောင်းခန့် ထပ်မေးပါ။',
    });
  }

  for (const phoneField of ['phoneNumber', 'whatsappPhone', 'viberPhone'] as const) {
    const val = cleanUpdates[phoneField];
    if (typeof val === 'string') {
      const digits = val.replace(/\D/g, '');
      if (digits.length < 7) {
        issues.push({
          field: phoneField,
          messageEn: `${phoneField} looks incomplete (${digits.length} digits). Ask for the complete phone number including country/area code.`,
          messageMy: `${phoneField} ဖုန်းနံပါတ် မပြည့်စုံသေးပါ (ဂဏန်း ${digits.length} လုံးသာပါသည်)။ နိုင်ငံကုဒ်အပါအဝင် နံပါတ်အပြည့်အစုံ မေးပါ။`,
        });
      }
    }
  }

  if (typeof cleanUpdates.locationArea === 'string' && cleanUpdates.locationArea.trim().length < 3) {
    issues.push({
      field: 'locationArea',
      messageEn: 'Neighborhood/area is too short. Ask for the full neighborhood or street area.',
      messageMy: 'ရပ်ကွက်/နေရာ အမည် တိုလွန်းနေပါသည်။ ရပ်ကွက် သို့မဟုတ် လမ်းအမည် အပြည့်အစုံ မေးပါ။',
    });
  }

  if (typeof cleanUpdates.city === 'string') {
    const hasRegionAfter = typeof cleanUpdates.region === 'string' ? cleanUpdates.region.trim() : (currentShop.region || '').trim();
    const hasCountryAfter = typeof cleanUpdates.country === 'string' ? cleanUpdates.country.trim() : (currentShop.country || '').trim();
    if (!hasRegionAfter || !hasCountryAfter) {
      issues.push({
        field: 'regionOrCountry',
        messageEn: 'Ask to confirm the state/region and country for this city so customer location filters match accurately.',
        messageMy: 'မြို့နှင့် တွဲဖက်မည့် ပြည်နယ်/တိုင်းဒေသကြီးနှင့် နိုင်ငံအမည်ကိုပါ အတည်ပြုမေးမြန်းပါ။',
      });
    }
  }

  const projectedShop: AssistantShopSnapshot = {
    ...currentShop,
    ...cleanUpdates,
  } as AssistantShopSnapshot;
  const postInsights = computeShopInsights(projectedShop, [], 0, 0);
  // Exclude 'At least 1 menu item' when auditing Shop Info fields specifically
  const remainingMissingProfileFields = postInsights.missingProfileFields.filter(
    (label) => label !== 'At least 1 menu item'
  );

  return {
    complete: issues.length === 0,
    issues,
    remainingMissingProfileFields,
  };
}
