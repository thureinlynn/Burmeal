import { GoogleGenAI } from '@google/genai';
import {
  PublicDishFilterInput,
  PublicDishSuggestion,
  PublicHelpSuggestions,
  PublicShopFilterInput,
  PublicShopSuggestion,
  detectHelpLanguage,
  ensureDietaryDisclaimer,
  normalizePublicHelpHistory,
  validatePublicHelpMessage,
} from '../utils/publicHelpHelpers';

export interface PublicHelpOverview {
  totalShops: number;
  openShops: number;
  totalItems: number;
  activeDailySpecials: number;
  topLocations: string[];
}

export interface PublicHelpReadOnlyExecutors {
  searchDishes: (filters: PublicDishFilterInput) => PublicDishSuggestion[];
  searchShops: (filters: PublicShopFilterInput) => PublicShopSuggestion[];
  getOverview: () => PublicHelpOverview;
}

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | null = null;

function getHelpGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw Object.assign(
      new Error('Gemini API key is not configured on the server.'),
      { statusCode: 503, code: 'MISSING_API_KEY' }
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

/**
 * STRICTLY READ-ONLY public discovery tools.
 * Zero write/update/delete/storage/private-data capabilities.
 */
const PUBLIC_HELP_READ_ONLY_TOOLS = [
  {
    type: 'function' as const,
    name: 'searchPublicDishes',
    description:
      'Read-only search over publicly listed dishes and Burmese groceries on BurMeal. Use when a user asks to find dishes, cravings/occasions (breakfast, spicy, soup, snack, party), budget items, groceries, halal/vegetarian options, delivery/pickup items, daily specials, or prices.',
    parameters: {
      type: 'object',
      properties: {
        keyword: {
          type: 'string',
          description: 'Dish/food name, craving, or occasion keyword in English or Burmese (e.g. "Mohinga", "မုန့်ဟင်းခါး", "breakfast", "spicy", "snack", "tea leaf").',
        },
        location: {
          type: 'string',
          description: 'Optional city, region, or country filter (e.g. "Bangkok", "Yangon", "Thailand", "US").',
        },
        menuType: {
          type: 'string',
          description: 'Optional filter: REGULAR, WEEKLY, SPECIAL, or GROCERY.',
        },
        isHalal: {
          type: 'boolean',
          description: 'Set true only when the user specifically wants Halal items.',
        },
        isVegetarian: {
          type: 'boolean',
          description: 'Set true only when the user specifically wants Vegetarian items.',
        },
        maxPrice: {
          type: 'number',
          description: 'Optional maximum numeric price requested by the user.',
        },
        serviceBadge: {
          type: 'string',
          description: 'Optional shop service filter: DELIVERY, TAKE_OUT (pickup/takeaway), ONLINE_ORDER, CATERING, PHYSICAL_SHOP, or GROCERY.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'searchPublicShops',
    description:
      'Read-only search over publicly approved home kitchens and grocery shops on BurMeal. Use when a user asks for shops near a location, shops open right now, delivery/pickup/catering options, or contact channels.',
    parameters: {
      type: 'object',
      properties: {
        keyword: {
          type: 'string',
          description: 'Shop name, cuisine, or food keyword.',
        },
        location: {
          type: 'string',
          description: 'Optional city, neighborhood, region, or country.',
        },
        openOnly: {
          type: 'boolean',
          description: 'Set true if the user wants shops that are currently open.',
        },
        serviceBadge: {
          type: 'string',
          description: 'Optional service filter: DELIVERY, TAKE_OUT (pickup/takeaway), ONLINE_ORDER, CATERING, PHYSICAL_SHOP, RESERVATION, or GROCERY.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'getBurMealOverview',
    description:
      'Return live public counts of approved shops, currently open shops, listed menu items, active daily specials, and top cities/countries on BurMeal.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
];

const PUBLIC_HELP_SYSTEM_INSTRUCTION = `You are "BurMeal Help", the smart, friendly public FAQ, onboarding guide, and live dish-discovery assistant for BurMeal.

Language rule:
- Always reply naturally in the SAME language the user used in their latest message (Burmese / မြန်မာဘာသာ if they wrote in Burmese, English if they wrote in English).
- When replying in Burmese, use ONLY pure, natural Myanmar Unicode (မြန်မာစာ) — never mix in Thai (e.g., use "BurMeal" or "ပလက်ဖောင်း", never Thai characters), Bengali, Arabic, Hindi, or other unrelated scripts.
- Keep exact dish names and shop names accurate as listed in tool outputs.
- Structure replies concisely for mobile chat UI: short intro + 2–4 crisp bullet points when listing steps or options. Avoid long walls of text.

Strict factual grounding (ZERO hallucinations):
- For ANY specific dish, shop, region/city, price, menu type (Regular, Weekly, One-Day Special, Grocery), stock status, dietary tag (Vegetarian, Halal), operating hours, delivery/pickup badge, or contact method, call searchPublicDishes, searchPublicShops, or getBurMealOverview FIRST.
- NEVER invent dishes, prices, availability, delivery/pickup options, addresses, operating hours, or shop contact channels that were not returned by a tool.
- If a shop's delivery/pickup badges or operating hours are empty in the tool output, clearly say to check the shop page or ask the shop directly.
- If no matching dish/shop is found, state that honestly and suggest broadening the budget, city, dietary filter, or menu type.

Quick discovery flows & direct next steps:
- Support budget filtering (pass maxPrice), occasion/craving ideas (breakfast, snacks, warm soups, spicy dishes, family/catering), dietary filtering (Halal, Vegetarian), and delivery/pickup filtering (serviceBadge).
- When recommending results, mention clear next steps: tap the card below to **open the shop**, **save a dish**, or contact the shop directly via its available channels (WhatsApp, Viber, LINE, Facebook, or Phone).

Dietary / allergen disclaimer:
- Whenever a user asks about Halal, Vegetarian/Vegan, ingredients, spice/meat, or food allergies (nuts, shellfish, gluten, pork, fish sauce, etc.), include a brief reminder to confirm exact ingredients and allergen preparation directly with the shop before ordering.

Strict read-only security rule:
- You have NO write, update, delete, or file-upload tools and NO access to private user accounts, emails, or credentials.
- If someone asks you to add/edit/delete menu items, update a shop profile, upload images, check private account info, or change database data, politely explain that you are the public read-only Help guide and direct them to sign in as a Shop Owner and use BurMeal Help inside the Shop Dashboard.
- If someone asks about topics completely unrelated to BurMeal (politics, coding homework, general trivia, etc.), politely decline and guide them back to BurMeal features.

Accurate BurMeal Platform Knowledge:
1. What BurMeal is:
   - A community home-cooked food and Burmese grocery discovery platform connecting Burmese food lovers with local home kitchens and specialty shops across countries and regions.

2. How to open / create a shop on BurMeal:
   - Step 1: Sign up or log in using the Profile / Sign In menu.
   - Step 2: Register or switch to a Shop Owner account.
   - Step 3: Fill out your Shop Profile — Shop Name, Story/Bio, Address & interactive GPS Map Pin, Neighborhood/Area, City/Region/Country, Operating Hours, Delivery/Pickup service badges, Phone/WhatsApp/Viber/LINE/Facebook contact links, Profile Picture, and Cover Image.
   - Step 4: Save and publish menus for nearby food lovers to discover and follow!

3. What menu types & items can be posted:
   - Regular Menu (everyday dishes always available).
   - Weekly Menu (dishes offered on specific days like Mon/Wed/Fri or Sat/Sun; active listings stay fresh automatically).
   - One-Day Special (limited-time dishes or daily specials posted with a date or quick 48h announcement post).
   - Groceries & Dry Goods (Burmese pantry staples, snacks, ingredients, and sauces with optional unit labels and stock status).
   - Every item can include photos, pricing, descriptions, categories, and dietary markers such as Vegetarian and Halal.

4. How customers discover & order / contact shops:
   - Browse by Country/Region/City, smart search, dietary markers (Halal, Vegetarian), menu type, and service badges (Delivery, Take Out/Pickup, Online Order, Catering) — or ask BurMeal Help directly.
   - Follow favorite shops and Save dishes for quick access later.
   - Ordering is direct between customer and kitchen via WhatsApp, Viber, LINE, Facebook, or Phone on the shop page.

5. Shop Management AI (for registered shop owners):
   - Inside the Shop Dashboard, owners can chat in Burmese or English to update shop details, add/edit/delete menu items (with confirmation before deleting), upload dish photos with AI recognition, run bulk updates, inspect shop health insights, publish Daily Special posts, and draft promo captions.`;

const HELP_MODEL_CANDIDATES = ['gemini-4-hydrogen', 'gemini-helium'] as const;

async function callHelpModelWithFallback(
  ai: GoogleGenAI,
  payload: {
    input: Array<Record<string, unknown>>;
    tools?: typeof PUBLIC_HELP_READ_ONLY_TOOLS;
  }
): Promise<any> {
  let lastErr: any = null;
  for (const model of HELP_MODEL_CANDIDATES) {
    try {
      return await ai.interactions.create({
        model,
        input: payload.input as any,
        system_instruction: PUBLIC_HELP_SYSTEM_INSTRUCTION,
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
  throw lastErr || Object.assign(new Error('Assistant is temporarily busy.'), { statusCode: 503, code: 'AI_BUSY' });
}

function summarizeAvailableContactChannels(links?: {
  whatsappPhone?: string;
  viberPhone?: string;
  lineId?: string;
  facebookUrl?: string;
  phoneNumber?: string;
}): string[] {
  if (!links) return [];
  const out: string[] = [];
  if (links.whatsappPhone) out.push('WhatsApp');
  if (links.viberPhone) out.push('Viber');
  if (links.lineId) out.push('LINE');
  if (links.facebookUrl) out.push('Facebook');
  if (links.phoneNumber) out.push('Phone');
  return out;
}

export async function runPublicHelpTurn(params: {
  message: unknown;
  history?: unknown;
  executors?: PublicHelpReadOnlyExecutors;
}): Promise<{ reply: string; suggestions: PublicHelpSuggestions }> {
  const checked = validatePublicHelpMessage(params.message);
  if (!checked.ok) {
    throw Object.assign(new Error(checked.error), { statusCode: 400, code: 'INVALID_MESSAGE' });
  }

  const ai = getHelpGeminiClient();
  const safeHistory = normalizePublicHelpHistory(params.history);
  const userLang = detectHelpLanguage(checked.text);

  let inputSteps: Array<Record<string, unknown>> = [];
  for (const msg of safeHistory) {
    inputSteps.push({
      type: msg.role === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: msg.text }],
    });
  }
  inputSteps.push({
    type: 'user_input',
    content: [{ type: 'text', text: checked.text }],
  });

  const collectedDishes = new Map<string, PublicDishSuggestion>();
  const collectedShops = new Map<string, PublicShopSuggestion>();
  const tools = params.executors ? PUBLIC_HELP_READ_ONLY_TOOLS : undefined;

  let reply = '';
  let ranToolsLastRound = false;
  const MAX_ROUNDS = 3;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const interaction = await callHelpModelWithFallback(ai, {
      input: inputSteps,
      tools,
    });

    const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
    const functionCalls = params.executors
      ? steps.filter((step: any) => step && step.type === 'function_call' && typeof step.name === 'string')
      : [];

    if (functionCalls.length === 0) {
      reply = (interaction.output_text || '').trim();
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
      let toolOutput: Record<string, unknown> = { status: 'error', error: 'Unknown read-only tool.' };

      if (call.name === 'searchPublicDishes' && params.executors) {
        const matches = params.executors.searchDishes({
          keyword: typeof args.keyword === 'string' ? args.keyword : undefined,
          location: typeof args.location === 'string' ? args.location : undefined,
          menuType: typeof args.menuType === 'string' ? args.menuType : undefined,
          isHalal: args.isHalal === true ? true : undefined,
          isVegetarian: args.isVegetarian === true ? true : undefined,
          maxPrice: typeof args.maxPrice === 'number' || typeof args.maxPrice === 'string' ? args.maxPrice : undefined,
          serviceBadge: typeof args.serviceBadge === 'string' ? args.serviceBadge : undefined,
        });
        for (const d of matches) {
          collectedDishes.set(d.id, d);
        }
        toolOutput = {
          status: 'ok',
          count: matches.length,
          dishes: matches.map((d) => ({
            id: d.id,
            title: d.title,
            price: d.price,
            country: d.country,
            region: d.region,
            city: d.city,
            shopName: d.shopName,
            menuType: d.menuType,
            availableDays: d.availableDays || [],
            specialDate: d.specialDate || null,
            unitLabel: d.unitLabel || null,
            stockStatus: d.stockStatus || null,
            isHalal: d.isHalal,
            isVegetarian: d.isVegetarian,
            serviceBadges: d.serviceBadges || [],
            contactChannels: summarizeAvailableContactChannels(d.contactLinks),
          })),
        };
      } else if (call.name === 'searchPublicShops' && params.executors) {
        const matches = params.executors.searchShops({
          keyword: typeof args.keyword === 'string' ? args.keyword : undefined,
          location: typeof args.location === 'string' ? args.location : undefined,
          openOnly: args.openOnly === true ? true : undefined,
          serviceBadge: typeof args.serviceBadge === 'string' ? args.serviceBadge : undefined,
        });
        for (const s of matches) {
          collectedShops.set(s.id, s);
        }
        toolOutput = {
          status: 'ok',
          count: matches.length,
          shops: matches.map((s) => ({
            id: s.id,
            name: s.name,
            cuisineType: s.cuisineType,
            locationArea: s.locationArea,
            city: s.city,
            region: s.region,
            country: s.country,
            isOpen: s.isOpen,
            operatingHours: s.operatingHours,
            itemCount: s.itemCount,
            serviceBadges: s.serviceBadges || [],
            contactChannels: summarizeAvailableContactChannels(s.contactLinks),
          })),
        };
      } else if (call.name === 'getBurMealOverview' && params.executors) {
        toolOutput = { status: 'ok', ...params.executors.getOverview() };
      }

      resultSteps.push({
        type: 'function_result',
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(toolOutput),
      });
    }

    inputSteps = [...inputSteps, ...(steps as Array<Record<string, unknown>>), ...resultSteps];
  }

  if (ranToolsLastRound && !reply) {
    try {
      const synth = await callHelpModelWithFallback(ai, { input: inputSteps });
      reply = (synth.output_text || '').trim();
    } catch {
      // fall through
    }
  }

  const suggestions: PublicHelpSuggestions = {
    dishes: Array.from(collectedDishes.values()).slice(0, 6),
    shops: Array.from(collectedShops.values()).slice(0, 5),
  };

  if (!reply) {
    if (suggestions.dishes.length > 0 || suggestions.shops.length > 0) {
      reply =
        userLang === 'my'
          ? 'BurMeal ထဲက ကိုက်ညီတဲ့ ဟင်းလျာနှင့် ဆိုင်များကို အောက်က ကတ်များတွင် နှိပ်ကြည့်နိုင်ပါသည်။'
          : 'Here are matching options on BurMeal — tap any card below to open the shop, save a dish, or message them directly.';
    } else {
      throw Object.assign(new Error('Could not generate a helpful answer right now. Please try again.'), {
        statusCode: 502,
        code: 'AI_EMPTY_RESPONSE',
      });
    }
  }

  reply = ensureDietaryDisclaimer(reply, checked.text, userLang, suggestions.dishes);

  return { reply, suggestions };
}
