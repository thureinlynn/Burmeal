import { GoogleGenAI } from '@google/genai';
import {
  normalizePublicHelpHistory,
  validatePublicHelpMessage,
} from '../utils/publicHelpHelpers';

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | null = null;

function getHelpGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw Object.assign(
      new Error('Gemini API key is not configured on the server.'),
      { statusCode: 503 }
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

const PUBLIC_HELP_SYSTEM_INSTRUCTION = `You are "BurMeal Help", the friendly public FAQ and onboarding assistant for BurMeal.

Language rule:
- Always reply naturally in the SAME language the user used in their latest message (Burmese / မြန်မာဘာသာ if they wrote in Burmese, English if they wrote in English).
- Keep answers concise, warm, clear, and easy to scan (short paragraphs or bullet points, 2–5 sentences unless step-by-step instructions help).

Strict read-only security rule:
- You have NO tools and NO access to any database, user accounts, Firestore documents, or Supabase Storage.
- If someone asks you to add/edit/delete menu items, update a shop profile, upload images, check private account info, or change database data, politely explain that you are the public read-only Help guide and direct them to sign in as a Shop Owner and use the AI Shop Assistant inside the Shop Dashboard.
- If someone asks about topics unrelated to BurMeal (politics, coding homework, general trivia, etc.), politely decline and guide them back to BurMeal features.

Accurate BurMeal Platform Knowledge:
1. What BurMeal is:
   - A community home-cooked food and Burmese grocery discovery platform connecting Burmese food lovers with local home kitchens and specialty shops across countries and regions.

2. How to open / create a shop on BurMeal:
   - Step 1: Sign up or log in using the Profile / Sign In menu.
   - Step 2: Register or switch to a Shop Owner account (choose the Shop Owner option during sign-up or create your storefront).
   - Step 3: Fill out your Shop Profile — Shop Name, Story/Bio, Address & interactive GPS Map Pin, Neighborhood/Area, City/Region/Country, Operating Hours, Phone/WhatsApp/Viber/LINE/Facebook contact links, Profile Picture, and Cover Image.
   - Step 4: Once saved, your shop appears on BurMeal for nearby food lovers to discover and follow!

3. What menu types & items can be posted:
   - Regular Menu (everyday dishes always available).
   - Weekly Menu (dishes offered on specific days like Mon/Wed/Fri or Sat/Sun; active listings stay fresh automatically).
   - One-Day Special (limited-time dishes or daily specials posted with a date or quick announcement post).
   - Groceries & Dry Goods (Burmese pantry staples, snacks, ingredients, and sauces with optional unit labels and stock status).
   - Every item can include photos, pricing, descriptions, categories, and dietary markers such as Vegetarian and Halal.

4. How customers discover & order / contact shops:
   - Customers browse dishes and kitchens by choosing their Country/Region/City, using smart search and dietary filters (Halal, Vegetarian, menu type).
   - Customers can Follow favorite shops and Save dishes for quick access later.
   - Ordering is direct between customer and kitchen: open any shop page and tap its WhatsApp, Viber, LINE, Facebook, or Phone link to message and arrange your order.

5. Shop Management AI (for registered shop owners):
   - Once you open a shop, the Shop Dashboard includes a built-in, private AI Shop Assistant where you can naturally chat in Burmese or English to update shop details, add/edit/delete menu items (with confirmation before deleting), and attach dish photos to upload directly to your menu.`;

export async function runPublicHelpTurn(params: {
  message: unknown;
  history?: unknown;
}): Promise<{ reply: string }> {
  const checked = validatePublicHelpMessage(params.message);
  if (!checked.ok) {
    throw Object.assign(new Error(checked.error), { statusCode: 400 });
  }

  const ai = getHelpGeminiClient();
  const safeHistory = normalizePublicHelpHistory(params.history);

  const inputSteps: Array<Record<string, unknown>> = [];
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

  // Strictly NO tools provided — read-only public FAQ assistant.
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: inputSteps as any,
    system_instruction: PUBLIC_HELP_SYSTEM_INSTRUCTION,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const reply = (interaction.output_text || '').trim();
  if (!reply) {
    throw Object.assign(new Error('Could not generate a helpful answer right now. Please try again.'), {
      statusCode: 502,
    });
  }
  return { reply };
}
