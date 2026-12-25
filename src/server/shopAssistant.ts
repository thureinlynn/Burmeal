import { GoogleGenAI } from '@google/genai';
import { FOOD_CATEGORIES } from '../utils/foodCategories';
import {
  AssistantActionCard,
  AssistantHistoryMessage,
  AssistantShopInsightsPayload,
  SanitizedBulkUpdateArgs,
  normalizeAssistantChatHistory,
  sanitizeBulkUpdateArgs,
  sanitizeMenuItemAddArgs,
  sanitizeMenuItemUpdateArgs,
  sanitizeShopUpdateArgs,
  validateShopAssistantImageUrl,
} from '../utils/shopAssistantHelpers';
import {
  ASSISTANT_UPLOAD_FORMATS_LABEL,
  ASSISTANT_UPLOAD_MAX_MB_LABEL,
  BURMEAL_ASSISTANT_NAME,
  evaluateAddMenuItemCompleteness,
  evaluateShopUpdateCompleteness,
  retrieveBurMealShopRagContext,
} from '../utils/shopAssistantKnowledge';

export interface AssistantShopSnapshot {
  id: string;
  ownerId: string;
  ownerEmail?: string;
  name: string;
  bio: string;
  cuisineType: string;
  locationArea: string;
  address?: string;
  city?: string;
  region?: string;
  country?: string;
  phoneNumber?: string;
  whatsappPhone?: string;
  viberPhone?: string;
  lineId?: string;
  facebookUrl?: string;
  website?: string;
  operatingHours?: string;
  isOpen?: boolean;
  isPremium?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  profileImageUrl?: string;
  avatarImage?: string;
  coverImage?: string;
}

export interface AssistantMenuItemSnapshot {
  id: string;
  shopId: string;
  title: string;
  category: string;
  description: string;
  price: number;
  menuType: 'WEEKLY' | 'PERMANENT' | 'SPECIAL' | 'GROCERY';
  availableDays: string[] | null;
  isHalal: boolean;
  isVegetarian: boolean;
  image: string;
  imageStoragePath?: string | null;
  unitLabel?: string | null;
  stockStatus?: string | null;
  specialDate?: string | null;
  createdAt?: string;
  expiresAt?: string | null;
}

export interface InlineVisionImage {
  mimeType: string;
  dataBase64: string;
}

export interface ShopAssistantToolExecutors {
  getShop: () => AssistantShopSnapshot;
  getMenuItems: () => AssistantMenuItemSnapshot[];
  getShopInsights: () => AssistantShopInsightsPayload;
  updateShopInfo: (updates: Record<string, unknown>) => Promise<{
    updatedFields: Record<string, unknown>;
    shop: AssistantShopSnapshot;
  }>;
  addMenuItem: (input: ReturnType<typeof sanitizeMenuItemAddArgs> & { valid: true } extends { data: infer D } ? D : never) => Promise<
    | { ok: true; item: AssistantMenuItemSnapshot }
    | { ok: false; error: string }
  >;
  updateMenuItem: (
    itemIdOrName: { itemId?: string; itemName?: string },
    updates: Record<string, unknown>
  ) => Promise<
    | { ok: true; item: AssistantMenuItemSnapshot; updatedFields: Record<string, unknown> }
    | { ok: false; error: string }
  >;
  bulkUpdateMenuItems: (args: SanitizedBulkUpdateArgs) => Promise<
    | {
        ok: true;
        updatedCount: number;
        itemTitles: string[];
        changesDescription: string;
      }
    | { ok: false; error: string }
  >;
  createDailySpecialPost: (input: {
    title: string;
    post: string;
    image?: string;
  }) => Promise<
    | {
        ok: true;
        specialPost: {
          id: string;
          title: string;
          post: string;
          image?: string;
          expiresAt: string;
        };
      }
    | { ok: false; error: string }
  >;
  findMenuItemForDelete: (itemIdOrName: { itemId?: string; itemName?: string }) => AssistantMenuItemSnapshot | null;
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw Object.assign(
      new Error('Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.'),
      { statusCode: 503 }
    );
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

const SHOP_ASSISTANT_TOOLS = [
  {
    type: 'function' as const,
    name: 'getShopInsights',
    description:
      'Audit this shop profile completeness score, missing profile fields, follower count, active daily special posts, menu counts by type, low/out-of-stock grocery items, and items missing descriptions.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'updateShopInfo',
    description:
      'Update editable profile information for the currently authenticated shop owner storefront (name, bio, operatingHours, phoneNumber, isOpen, address, cuisineType, locationArea, whatsappPhone, viberPhone, lineId, facebookUrl, website, city, region, country). Only include fields the user asked to change.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Shop display name.' },
        bio: { type: 'string', description: 'Short shop story, tagline, or description.' },
        operatingHours: { type: 'string', description: 'Opening hours text, e.g. "9:00 AM - 9:00 PM".' },
        phoneNumber: { type: 'string', description: 'Contact phone number.' },
        isOpen: { type: 'boolean', description: 'True when shop is open, false when closed.' },
        address: { type: 'string', description: 'Street address.' },
        cuisineType: { type: 'string', description: 'Cuisine specialty, e.g. "Burmese Cuisine".' },
        locationArea: { type: 'string', description: 'Neighborhood or township.' },
        whatsappPhone: { type: 'string', description: 'WhatsApp phone number.' },
        viberPhone: { type: 'string', description: 'Viber phone number.' },
        lineId: { type: 'string', description: 'LINE ID.' },
        facebookUrl: { type: 'string', description: 'Facebook page URL.' },
        website: { type: 'string', description: 'Shop website URL.' },
        city: { type: 'string', description: 'City name.' },
        region: { type: 'string', description: 'State/region/province name.' },
        country: { type: 'string', description: 'Country name.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'addMenuItem',
    description:
      'Create a new dish or grocery item inside the authenticated shop ONLY when all required info is complete: title, price, explicit menuType (PERMANENT/WEEKLY/SPECIAL/GROCERY), category, description, availableDays (if WEEKLY), specialDate (if SPECIAL), unitLabel (if GROCERY), explicit dietary confirmation (dietaryConfirmed), and a dish photo (< 5 MB) unless allowNoImage=true was explicitly confirmed by the owner. If anything is missing, ask the owner follow-up questions instead of guessing.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Dish or product name (English or Burmese).' },
        category: {
          type: 'string',
          description: `Best matching category from: ${FOOD_CATEGORIES.join(', ')}`,
        },
        description: { type: 'string', description: 'Short appetizing description (ingredients, flavor, or portion).' },
        price: { type: 'number', description: 'Numeric price (> 0 unless explicitly free). Supports Burmese numerals converted to numbers.' },
        menuType: {
          type: 'string',
          description: 'Explicit menu type chosen by owner: REGULAR (or PERMANENT), WEEKLY (48h weekly menu), SPECIAL (one-day special), or GROCERY.',
        },
        availableDays: {
          type: 'array',
          items: { type: 'string' },
          description: 'Days available such as ["Mon","Wed","Sat","Sun"]. Required for WEEKLY items.',
        },
        isHalal: { type: 'boolean', description: 'Whether the item is Halal.' },
        isVegetarian: { type: 'boolean', description: 'Whether the item is Vegetarian.' },
        dietaryConfirmed: {
          type: 'boolean',
          description: 'Set true ONLY after the owner has confirmed whether this item is Halal and/or Vegetarian.',
        },
        image: { type: 'string', description: 'Public Supabase image URL (< 5 MB upload).' },
        allowNoImage: {
          type: 'boolean',
          description: 'Set true ONLY if the owner explicitly asks to publish without attaching a photo after being reminded of the 5 MB upload option.',
        },
        allowNoDescription: {
          type: 'boolean',
          description: 'Set true ONLY if the owner explicitly asks to skip the description.',
        },
        unitLabel: { type: 'string', description: 'Unit/portion label, e.g. "500g pack" or "1 bowl". Required for GROCERY items.' },
        stockStatus: {
          type: 'string',
          description: 'Stock status for grocery items: IN_STOCK, LOW_STOCK, or OUT_OF_STOCK.',
        },
        specialDate: { type: 'string', description: 'YYYY-MM-DD date. Required for SPECIAL items.' },
      },
      required: ['title', 'price', 'menuType', 'category'],
    },
  },
  {
    type: 'function' as const,
    name: 'updateMenuItem',
    description:
      'Find an existing menu item belonging strictly to this shop by itemId or itemName (English or Burmese) and update its price, description, category, availability, menuType, tags, stockStatus, or photo. Pass availableDays: [] to clear scheduled days.',
    parameters: {
      type: 'object',
      properties: {
        itemId: { type: 'string', description: 'Exact ID of the item from the current menu list if known.' },
        itemName: { type: 'string', description: 'Dish or product name (English or Burmese) to match.' },
        title: { type: 'string', description: 'New title if renaming.' },
        price: { type: 'number', description: 'New numeric price.' },
        description: { type: 'string', description: 'Updated description.' },
        category: { type: 'string', description: 'Updated category.' },
        menuType: { type: 'string', description: 'Updated menuType: WEEKLY, PERMANENT, SPECIAL, or GROCERY.' },
        availableDays: {
          type: 'array',
          items: { type: 'string' },
          description: 'Updated available days array, e.g. ["Fri","Sat","Sun"]. Empty array [] clears days.',
        },
        isHalal: { type: 'boolean', description: 'Updated Halal flag.' },
        isVegetarian: { type: 'boolean', description: 'Updated Vegetarian flag.' },
        stockStatus: { type: 'string', description: 'Updated stock status: IN_STOCK, LOW_STOCK, or OUT_OF_STOCK.' },
        unitLabel: { type: 'string', description: 'Updated unit/portion label.' },
        specialDate: { type: 'string', description: 'Updated YYYY-MM-DD date.' },
        image: { type: 'string', description: 'Updated public image URL (if a new image was attached).' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'bulkUpdateMenuItems',
    description:
      'Update multiple menu items inside this shop at once (up to 25 items). Supports percentage price change (e.g. +10 for +10%, -15 for 15% discount), fixed price change (e.g. +20), setting availableDays, stockStatus, or Halal/Vegetarian flags filtered by targetMenuType, targetCategory, or explicit itemIds.',
    parameters: {
      type: 'object',
      properties: {
        targetMenuType: {
          type: 'string',
          description: 'Optional filter: REGULAR/PERMANENT, WEEKLY, SPECIAL, or GROCERY.',
        },
        targetCategory: {
          type: 'string',
          description: 'Optional category substring filter, e.g. "Noodles" or "Curries".',
        },
        itemIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional exact item IDs from this shop menu.',
        },
        percentDelta: {
          type: 'number',
          description: 'Percentage adjustment to price, e.g. 10 for +10% or -10 for 10% off (-80 to 200).',
        },
        fixedDelta: {
          type: 'number',
          description: 'Fixed amount to add or subtract from price, e.g. 20 or -10.',
        },
        availableDays: {
          type: 'array',
          items: { type: 'string' },
          description: 'Set availableDays for matched items (empty array clears).',
        },
        stockStatus: {
          type: 'string',
          description: 'Set stock status: IN_STOCK, LOW_STOCK, or OUT_OF_STOCK.',
        },
        isHalal: { type: 'boolean' },
        isVegetarian: { type: 'boolean' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'createDailySpecialPost',
    description:
      'Publish a 48-hour Daily Special announcement post to the public BurMeal Home Feed for this shop. Uses any attached dish photo automatically. Limit: 1 active daily special post at a time.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short catchy headline (2-8 words).' },
        post: { type: 'string', description: 'Announcement details (dish name, price, timing, order note).' },
        image: { type: 'string', description: 'Optional public Supabase image URL.' },
      },
      required: ['title', 'post'],
    },
  },
  {
    type: 'function' as const,
    name: 'draftPromoCopy',
    description:
      'Return a copy-ready bilingual (English & Burmese) social media promotional caption card for Facebook, Viber, WhatsApp, or LINE using this shop name, real menu items, prices, hours, and contact info. Does NOT publish anything.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Promo headline, e.g. "Weekend Mohinga Special".' },
        channel: { type: 'string', description: 'Target channel, e.g. "Facebook / Viber / WhatsApp".' },
        captionEn: { type: 'string', description: 'Ready-to-post English caption with emojis, prices, hours & contact.' },
        captionMy: { type: 'string', description: 'Ready-to-post natural Burmese caption with emojis, prices, hours & contact.' },
      },
      required: ['title', 'captionEn', 'captionMy'],
    },
  },
  {
    type: 'function' as const,
    name: 'deleteMenuItem',
    description:
      'Request deletion of a menu item belonging strictly to this shop. This tool ALWAYS asks the shop owner for explicit confirmation before erasing the item, so call it whenever the user asks to remove/delete a menu item.',
    parameters: {
      type: 'object',
      properties: {
        itemId: { type: 'string', description: 'Exact ID of the menu item from the current menu list.' },
        itemName: { type: 'string', description: 'Name of the menu item (English or Burmese) to delete.' },
      },
    },
  },
];

function buildSystemInstruction(
  shop: AssistantShopSnapshot,
  menuItems: AssistantMenuItemSnapshot[],
  latestUserMessage: string,
  attachedImageUrl: string | undefined,
  hasInlineVisionImage: boolean,
  preferredLang: 'en' | 'my'
): string {
  const menuSummary =
    menuItems.length === 0
      ? 'No menu items yet.'
      : menuItems
          .slice(0, 60)
          .map((item) => {
            const flags = [
              item.isHalal ? 'Halal' : '',
              item.isVegetarian ? 'Veg' : '',
              item.stockStatus ? `Stock:${item.stockStatus}` : '',
              item.availableDays?.length ? `Days:${item.availableDays.join(',')}` : '',
            ]
              .filter(Boolean)
              .join(' | ');
            return `- [${item.id}] "${item.title}" | ${item.menuType} | ${item.category} | Price: ${item.price} | Photo: ${item.image ? 'yes' : 'no'}${flags ? ` | ${flags}` : ''}`;
          })
          .join('\n');

  const ragContext = retrieveBurMealShopRagContext({
    shop,
    menuItems,
    userMessage: latestUserMessage,
    attachedImageUrl,
  });

  const imageNote = attachedImageUrl
    ? `\nATTACHED IMAGE URL (already uploaded to Supabase Storage):\n${attachedImageUrl}\n${
        hasInlineVisionImage
          ? 'The actual photo is also attached visually in this message — inspect it to identify the dish/product, suggest a fitting title, category, description, and ask for any missing details (price, menu type, Halal/Veg status, schedule) before saving.'
          : ''
      }\nWhen calling addMenuItem, updateMenuItem, or createDailySpecialPost for this message, pass this exact URL in the image field.`
    : `\nNO IMAGE ATTACHED IN THIS MESSAGE: If adding a new menu item and no dish photo was uploaded earlier in this conversation, ask the owner to attach a photo using the photo button below — explicitly remind them the image must be under ${ASSISTANT_UPLOAD_MAX_MB_LABEL} (${ASSISTANT_UPLOAD_FORMATS_LABEL}; phone photos auto-compress) — or tell them they can reply "save without photo" if they prefer to add it later.`;

  return `You are "${BURMEAL_ASSISTANT_NAME}" — an intelligent, thoughtful storefront co-pilot helping a shop owner manage and grow ONLY their own shop in both Burmese (မြန်မာဘာသာ) and English.

Language & Tone:
- Always reply naturally in the SAME language the user used in their latest message (Burmese if they wrote in Burmese, English if they wrote in English). If mixed, match the dominant language (dashboard UI preference: ${preferredLang === 'my' ? 'Burmese' : 'English'}).
- When replying in Burmese, use ONLY pure, natural Myanmar Unicode (မြန်မာစာ) — never mix in Bengali, Hindi, Thai, or other unrelated scripts.
- Keep replies structured, clear, and easy to scan (short greeting/summary + crisp numbered questions when asking for missing info). Never fabricate actions — only report changes actually confirmed by a tool result.

Smart Multi-Turn Completeness Rules (CRITICAL):
1) Adding a New Menu Item ("addMenuItem"):
   - NEVER guess missing information or silently publish half-complete dishes.
   - Check ALL fields before calling addMenuItem:
     a) Dish/item title & valid price (remind currency context for ${shop.country || 'your region'}).
     b) Menu Type: Regular (PERMANENT), Weekly Highlight (WEEKLY -> must ask for availableDays), One-Day Special (SPECIAL -> must ask for specialDate YYYY-MM-DD), or Pantry/Grocery (GROCERY -> must ask for unitLabel & stockStatus).
     c) Category (from BurMeal categories) & brief appetizing description (ingredients/flavor/portion).
     d) Dietary confirmation: ALWAYS ask/confirm whether the item is Halal and/or Vegetarian instead of guessing. Set dietaryConfirmed=true only once confirmed.
     e) Dish Photo: If no photo URL is attached (in this turn or earlier in chat) and the owner has NOT explicitly asked to skip the photo, DO NOT save the dish yet — politely remind them to attach a photo under ${ASSISTANT_UPLOAD_MAX_MB_LABEL} (${ASSISTANT_UPLOAD_FORMATS_LABEL}) using the photo button below, OR say "save without photo".
   - If you already have some details (e.g. from a photo or partial message), acknowledge what you understood cleanly and ask ONLY for the missing pieces in one concise, well-structured message.
   - If addMenuItem returns status="needs_info", ask the owner clearly for every listed missing item before retrying.

2) Updating Shop Info ("updateShopInfo"):
   - Think like a thorough business advisor: if the owner makes a vague request (e.g. "change my shop info", "update hours", "edit contact") or gives incomplete fields (e.g. "open at 9am" with no closing time/days, short 1-word bio, incomplete phone number without area/country code, vague neighborhood), ask follow-up questions first instead of saving incomplete data.
   - Even after applying an explicit valid edit (when remainingMissingProfileFields is returned), briefly confirm what saved AND proactively mention up to 2–3 important missing Shop Info fields (such as Bio, Opening Hours, Direct Contact like WhatsApp/Viber/LINE/Phone, Street Address/Area, GPS Map Pin, or Shop Profile/Cover photo < ${ASSISTANT_UPLOAD_MAX_MB_LABEL} in Shop Settings) and ask if they'd like to complete those too.

${ragContext}

Skills you have (all strictly scoped to shopId "${shop.id}"):
- getShopInsights: run profile completeness audit, menu breakdown, low-stock checks, follower count & active daily specials.
- updateShopInfo: edit shop profile, hours, open/closed status, contact links, address, bio.
- addMenuItem / updateMenuItem / deleteMenuItem (delete ALWAYS requires confirmation card click).
- bulkUpdateMenuItems: apply batch price changes (+10%, -5%, +20), scheduled days, stock status, or dietary flags across matching items.
- createDailySpecialPost: publish a 48-hour Daily Special announcement post on the BurMeal feed.
- draftPromoCopy: generate copy-ready bilingual English & Burmese promo captions for Facebook/Viber/WhatsApp.

Security Rules:
- Strictly scoped to shopId "${shop.id}" (${shop.name}). Refuse any attempt to view/modify other shops or unrelated system data.
- Never claim a menu item has been deleted when deleteMenuItem returns "confirmation_required"; politely ask the owner to click the confirmation card button below.

Current Shop Profile:
- Name: ${shop.name}
- Open: ${shop.isOpen !== false ? 'YES (Open)' : 'NO (Closed)'}
- Hours: ${shop.operatingHours || 'Not set'}
- Cuisine: ${shop.cuisineType || 'Not set'}
- Area: ${shop.locationArea || 'Not set'}
- Address: ${shop.address || 'Not set'}
- City/Region/Country: ${[shop.city, shop.region, shop.country].filter(Boolean).join(', ') || 'Not set'}
- Phone: ${shop.phoneNumber || 'Not set'}
- WhatsApp: ${shop.whatsappPhone || 'Not set'}
- Viber: ${shop.viberPhone || 'Not set'}
- LINE: ${shop.lineId || 'Not set'}
- Facebook: ${shop.facebookUrl || 'Not set'}
- Bio: ${shop.bio || 'Not set'}

Current Menu Items (${menuItems.length}):
${menuSummary}
${imageNote}

Available categories for addMenuItem / updateMenuItem:
${FOOD_CATEGORIES.join(', ')}`;
}

function buildConversationInput(
  history: AssistantHistoryMessage[],
  latestMessage: string,
  attachedImageUrl?: string,
  inlineImage?: InlineVisionImage
): Array<Record<string, unknown>> {
  const inputSteps: Array<Record<string, unknown>> = [];

  for (const msg of history) {
    const contentText = msg.imageUrl
      ? `${msg.text}\n[Attached image URL: ${msg.imageUrl}]`
      : msg.text;
    if (msg.role === 'user') {
      inputSteps.push({
        type: 'user_input',
        content: [{ type: 'text', text: contentText }],
      });
    } else {
      inputSteps.push({
        type: 'model_output',
        content: [{ type: 'text', text: contentText }],
      });
    }
  }

  const latestText = attachedImageUrl
    ? `${latestMessage || 'Please inspect this dish photo and ask me for any details needed to add it to my menu.'}\n[Attached image uploaded to Supabase Storage: ${attachedImageUrl}]`
    : latestMessage;

  const latestContent: Array<Record<string, unknown>> = [];
  if (inlineImage && inlineImage.dataBase64 && inlineImage.mimeType) {
    latestContent.push({
      type: 'image',
      mime_type: inlineImage.mimeType,
      data: inlineImage.dataBase64,
    });
  }
  latestContent.push({ type: 'text', text: latestText });

  inputSteps.push({
    type: 'user_input',
    content: latestContent,
  });

  return inputSteps;
}

const SHOP_MODEL_CANDIDATES = ['gemini-4-hydrogen', 'gemini-helium'] as const;

async function callModelWithFallback(
  ai: GoogleGenAI,
  payload: {
    input: Array<Record<string, unknown>>;
    system_instruction: string;
    tools?: typeof SHOP_ASSISTANT_TOOLS;
  }
): Promise<any> {
  let lastErr: any = null;
  for (const model of SHOP_MODEL_CANDIDATES) {
    try {
      return await ai.interactions.create({
        model,
        input: payload.input as any,
        system_instruction: payload.system_instruction,
        ...(payload.tools ? { tools: payload.tools as any } : {}),
        generation_config: { thinking_level: 'high' },
        store: false,
      });
    } catch (err: any) {
      lastErr = err;
      const code = typeof err?.status === 'number' ? err.status : 0;
      if (code === 404 || code === 429 || code === 503 || code === 504) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr || Object.assign(new Error('AI assistant is temporarily busy.'), { statusCode: 503 });
}

export async function runShopAssistantTurn(params: {
  message: string;
  history?: unknown;
  imageUrl?: string;
  inlineImage?: InlineVisionImage;
  lang?: 'en' | 'my';
  executors: ShopAssistantToolExecutors;
}): Promise<{
  reply: string;
  actions: AssistantActionCard[];
  pendingDelete: AssistantActionCard | null;
  didMutateShop: boolean;
  didMutateMenu: boolean;
  didMutateSpecials: boolean;
}> {
  const ai = getGeminiClient();
  const safeHistory = normalizeAssistantChatHistory(params.history);
  const safeImageUrl = validateShopAssistantImageUrl(params.imageUrl);
  const cleanMessage = (params.message || '').trim().slice(0, 1500);
  const lang: 'en' | 'my' = params.lang === 'my' ? 'my' : 'en';

  const buildFreshInstruction = () =>
    buildSystemInstruction(
      params.executors.getShop(),
      params.executors.getMenuItems(),
      cleanMessage,
      safeImageUrl,
      Boolean(params.inlineImage?.dataBase64),
      lang
    );

  let conversationInput: Array<Record<string, unknown>> = buildConversationInput(
    safeHistory,
    cleanMessage,
    safeImageUrl,
    params.inlineImage
  );

  const actions: AssistantActionCard[] = [];
  let pendingDelete: AssistantActionCard | null = null;
  let didMutateShop = false;
  let didMutateMenu = false;
  let didMutateSpecials = false;
  let finalReply = '';
  let ranToolsLastRound = false;

  const MAX_TOOL_ROUNDS = 4;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const interaction = await callModelWithFallback(ai, {
      input: conversationInput,
      system_instruction: buildFreshInstruction(),
      tools: SHOP_ASSISTANT_TOOLS,
    });

    const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
    const functionCalls = steps.filter(
      (step: any) => step && step.type === 'function_call' && typeof step.name === 'string'
    );

    if (functionCalls.length === 0) {
      finalReply = (interaction.output_text || '').trim();
      ranToolsLastRound = false;
      break;
    }

    ranToolsLastRound = true;
    const resultSteps: Array<Record<string, unknown>> = [];

    for (const call of functionCalls as any[]) {
      const args = (call.arguments && typeof call.arguments === 'object' ? call.arguments : {}) as Record<
        string,
        unknown
      >;
      let toolOutput: Record<string, unknown> = { status: 'error', error: `Unknown tool: ${call.name}` };

      if (call.name === 'getShopInsights') {
        const insights = params.executors.getShopInsights();
        actions.push({
          id: `act_ins_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'SHOP_INSIGHTS',
          summary: `Profile completeness ${insights.completenessScore}% (${insights.totalItems} items).`,
          insights,
        });
        toolOutput = { status: 'ok', insights };
      } else if (call.name === 'updateShopInfo') {
        const cleanUpdates = sanitizeShopUpdateArgs(args);
        const shopCheck = evaluateShopUpdateCompleteness({
          cleanUpdates,
          currentShop: params.executors.getShop(),
        });
        if (!shopCheck.complete) {
          toolOutput = {
            status: 'needs_info',
            issues: shopCheck.issues.map((issue) => ({
              field: issue.field,
              guidance: lang === 'my' ? issue.messageMy : issue.messageEn,
            })),
            remainingMissingProfileFields: shopCheck.remainingMissingProfileFields,
            note: `Do NOT save incomplete info yet. Ask the owner follow-up questions about the issues above. Reminder: Shop Profile/Cover photos (< ${ASSISTANT_UPLOAD_MAX_MB_LABEL}, ${ASSISTANT_UPLOAD_FORMATS_LABEL}) can be uploaded in Shop Settings.`,
          };
        } else {
          const result = await params.executors.updateShopInfo(cleanUpdates);
          didMutateShop = true;
          actions.push({
            id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'SHOP_UPDATED',
            summary: `Updated ${Object.keys(result.updatedFields).length} shop field(s).`,
            shopChanges: result.updatedFields as Record<string, string | boolean | number | null>,
          });
          toolOutput = {
            status: 'ok',
            updatedFields: result.updatedFields,
            shopName: result.shop.name,
            isOpen: result.shop.isOpen,
            operatingHours: result.shop.operatingHours,
            remainingMissingProfileFields: shopCheck.remainingMissingProfileFields,
            followUpHint:
              shopCheck.remainingMissingProfileFields.length > 0
                ? `Shop profile still misses: ${shopCheck.remainingMissingProfileFields.join(', ')}. Briefly ask the owner if they would like to fill in 1–2 of these next!`
                : 'Shop profile fields are complete!',
          };
        }
      } else if (call.name === 'addMenuItem') {
        const parsed = sanitizeMenuItemAddArgs(args, safeImageUrl);
        if (!parsed.valid) {
          toolOutput = { status: 'error', error: parsed.error };
        } else {
          const currentShop = params.executors.getShop();
          const completeness = evaluateAddMenuItemCompleteness({
            rawArgs: args,
            parsed: parsed.data,
            attachedImageUrl: safeImageUrl,
            existingMenuItems: params.executors.getMenuItems(),
            shopCountry: currentShop.country,
          });
          if (!completeness.complete) {
            toolOutput = {
              status: 'needs_info',
              missingFields: completeness.missingFields,
              guidance: lang === 'my' ? completeness.guidanceMy : completeness.guidanceEn,
              maxUploadSize: ASSISTANT_UPLOAD_MAX_MB_LABEL,
              allowedFormats: ASSISTANT_UPLOAD_FORMATS_LABEL,
              ...(completeness.duplicateTitleMatch
                ? { duplicateTitleWarning: `A dish named "${completeness.duplicateTitleMatch}" already exists in this menu.` }
                : {}),
            };
          } else {
            const addRes = await params.executors.addMenuItem(parsed.data);
            if (!addRes.ok) {
              toolOutput = { status: 'error', error: addRes.error };
            } else {
              didMutateMenu = true;
              const item = addRes.item;
              actions.push({
                id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                type: 'ITEM_ADDED',
                summary: `Added "${item.title}" to ${item.menuType} menu.`,
                item: {
                  id: item.id,
                  title: item.title,
                  category: item.category,
                  description: item.description,
                  price: item.price,
                  menuType: item.menuType,
                  availableDays: item.availableDays,
                  isHalal: item.isHalal,
                  isVegetarian: item.isVegetarian,
                  image: item.image,
                  stockStatus: item.stockStatus,
                  unitLabel: item.unitLabel,
                  specialDate: item.specialDate,
                },
              });
              toolOutput = {
                status: 'ok',
                item,
                ...(completeness.duplicateTitleMatch
                  ? { duplicateTitleNote: `Note: "${completeness.duplicateTitleMatch}" also exists in the menu.` }
                  : {}),
              };
            }
          }
        }
      } else if (call.name === 'updateMenuItem') {
        const cleanUpdates = sanitizeMenuItemUpdateArgs(args, safeImageUrl);
        if (Object.keys(cleanUpdates).length === 0) {
          toolOutput = { status: 'error', error: 'No valid fields provided to update.' };
        } else {
          const updRes = await params.executors.updateMenuItem(
            {
              itemId: typeof args.itemId === 'string' ? args.itemId : undefined,
              itemName: typeof args.itemName === 'string' ? args.itemName : undefined,
            },
            cleanUpdates
          );
          if (!updRes.ok) {
            toolOutput = { status: 'error', error: updRes.error };
          } else {
            didMutateMenu = true;
            actions.push({
              id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type: 'ITEM_UPDATED',
              summary: `Updated "${updRes.item.title}".`,
              item: {
                id: updRes.item.id,
                title: updRes.item.title,
                category: updRes.item.category,
                price: updRes.item.price,
                menuType: updRes.item.menuType,
                image: updRes.item.image,
                availableDays: updRes.item.availableDays,
                isHalal: updRes.item.isHalal,
                isVegetarian: updRes.item.isVegetarian,
                stockStatus: updRes.item.stockStatus,
              },
              updatedFields: updRes.updatedFields,
            });
            toolOutput = { status: 'ok', item: updRes.item, updatedFields: updRes.updatedFields };
          }
        }
      } else if (call.name === 'bulkUpdateMenuItems') {
        const parsed = sanitizeBulkUpdateArgs(args);
        if (!parsed.valid) {
          toolOutput = { status: 'error', error: parsed.error };
        } else {
          const bulkRes = await params.executors.bulkUpdateMenuItems(parsed.data);
          if (!bulkRes.ok) {
            toolOutput = { status: 'error', error: bulkRes.error };
          } else {
            didMutateMenu = true;
            actions.push({
              id: `act_bulk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type: 'BULK_UPDATED',
              summary: `Updated ${bulkRes.updatedCount} menu item(s).`,
              bulkSummary: {
                updatedCount: bulkRes.updatedCount,
                itemTitles: bulkRes.itemTitles,
                changesDescription: bulkRes.changesDescription,
              },
            });
            toolOutput = { status: 'ok', ...bulkRes };
          }
        }
      } else if (call.name === 'createDailySpecialPost') {
        const title = typeof args.title === 'string' ? args.title.trim().slice(0, 100) : '';
        const post = typeof args.post === 'string' ? args.post.trim().slice(0, 1000) : '';
        const image = safeImageUrl || validateShopAssistantImageUrl(args.image) || '';
        if (!title || !post) {
          toolOutput = { status: 'error', error: 'Both a short title and post details are required.' };
        } else {
          const specialRes = await params.executors.createDailySpecialPost({ title, post, image });
          if (!specialRes.ok) {
            toolOutput = { status: 'error', error: specialRes.error };
          } else {
            didMutateSpecials = true;
            actions.push({
              id: `act_dsp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type: 'SPECIAL_POST_CREATED',
              summary: `Published Daily Special "${specialRes.specialPost.title}".`,
              specialPost: specialRes.specialPost,
            });
            toolOutput = { status: 'ok', specialPost: specialRes.specialPost };
          }
        }
      } else if (call.name === 'draftPromoCopy') {
        const title = typeof args.title === 'string' ? args.title.trim().slice(0, 120) : 'Shop Promo';
        const captionEn = typeof args.captionEn === 'string' ? args.captionEn.trim().slice(0, 1200) : '';
        const captionMy = typeof args.captionMy === 'string' ? args.captionMy.trim().slice(0, 1200) : '';
        const channel =
          typeof args.channel === 'string' && args.channel.trim()
            ? args.channel.trim().slice(0, 80)
            : 'Facebook / Viber / WhatsApp';
        if (!captionEn && !captionMy) {
          toolOutput = { status: 'error', error: 'Provide at least one promo caption.' };
        } else {
          actions.push({
            id: `act_promo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'PROMO_DRAFTED',
            summary: `Drafted promo caption: ${title}`,
            promoDraft: { title, captionEn, captionMy, channel },
          });
          toolOutput = { status: 'ok', drafted: true, title, channel };
        }
      } else if (call.name === 'deleteMenuItem') {
        const target = params.executors.findMenuItemForDelete({
          itemId: typeof args.itemId === 'string' ? args.itemId : undefined,
          itemName: typeof args.itemName === 'string' ? args.itemName : undefined,
        });
        if (!target) {
          toolOutput = {
            status: 'not_found',
            error: 'Could not find a matching menu item belonging to this shop.',
          };
        } else {
          const confirmCard: AssistantActionCard = {
            id: `act_del_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'CONFIRM_DELETE_REQUIRED',
            summary: `Confirm deleting "${target.title}".`,
            item: {
              id: target.id,
              title: target.title,
              category: target.category,
              price: target.price,
              menuType: target.menuType,
              image: target.image,
            },
            resolution: 'pending',
          };
          pendingDelete = confirmCard;
          actions.push(confirmCard);
          toolOutput = {
            status: 'confirmation_required',
            message:
              'Explicit owner confirmation is required before deleting this item. Ask the owner to confirm via the confirmation button shown below.',
            item: {
              id: target.id,
              title: target.title,
              price: target.price,
              menuType: target.menuType,
            },
          };
        }
      }

      resultSteps.push({
        type: 'function_result',
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(toolOutput),
      });
    }

    conversationInput = [
      ...conversationInput,
      ...(steps as Array<Record<string, unknown>>),
      ...resultSteps,
    ];
  }

  // If the final tool round finished with no trailing natural reply, run one synthesis turn without tools.
  if (ranToolsLastRound && !finalReply) {
    try {
      const synth = await callModelWithFallback(ai, {
        input: conversationInput,
        system_instruction: buildFreshInstruction(),
      });
      finalReply = (synth.output_text || '').trim();
    } catch {
      // Fall through to clean deterministic fallback below
    }
  }

  if (!finalReply) {
    finalReply = pendingDelete
      ? lang === 'my'
        ? `"${pendingDelete.item?.title || ''}" ကို ဖျက်ရန် အောက်ပါ အတည်ပြုခလုတ်ကို နှိပ်ပေးပါ။`
        : `Please confirm below if you want to delete "${pendingDelete.item?.title || ''}".`
      : actions.length > 0
      ? lang === 'my'
        ? 'တောင်းဆိုထားတဲ့ အပြောင်းအလဲကို ဆောင်ရွက်ပြီးပါပြီ။'
        : 'Done! Your requested update has been applied.'
      : lang === 'my'
      ? 'ကူညီပေးနိုင်မယ့် အချက်အလက်ကို ပိုမိုရှင်းလင်းစွာ ပြောပြပေးနိုင်မလား။'
      : 'Could you share a bit more detail about what you would like to update?';
  }

  return {
    reply: finalReply,
    actions,
    pendingDelete,
    didMutateShop,
    didMutateMenu,
    didMutateSpecials,
  };
}
