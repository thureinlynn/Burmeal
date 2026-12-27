import { DailySpecialPost, MenuItem, Shop } from '../types';
import { getShopProfileImage } from './shopLocationHelpers';

export type ShopDashboardTabId = 'shop_overview' | 'shop_menus' | 'shop_profile' | 'shop_settings';

export type TutorialActionTarget =
  | 'shop_overview'
  | 'shop_menus'
  | 'shop_profile'
  | 'shop_settings'
  | 'open_daily_special'
  | 'open_add_dish'
  | 'finish';

export interface ShopTutorialStep {
  id: string;
  num: string;
  titleEn: string;
  titleMy: string;
  summaryEn: string;
  summaryMy: string;
  highlightsEn: readonly string[];
  highlightsMy: readonly string[];
  actionLabelEn: string;
  actionLabelMy: string;
  actionTarget: TutorialActionTarget;
  relevantTab: ShopDashboardTabId;
}

export const SHOP_OWNER_TUTORIAL_STEPS: readonly ShopTutorialStep[] = [
  {
    id: 'dashboard_controls',
    num: '01',
    titleEn: 'Your Dashboard & Live Open/Closed Switch',
    titleMy: 'ဆိုင်စီမံခန့်ခွဲမှု မျက်နှာပြင်နှင့် ဆိုင်အဖွင့်/အပိတ် ခလုတ်',
    summaryEn:
      'Control when customers can see your storefront and order from your kitchen in one tap.',
    summaryMy:
      'ဖောက်သည်များ သင့်ဆိုင်နှင့် ဟင်းလျာများကို မြင်နိုင်မည့်အချိန်ကို ခလုတ်တစ်ချက်တည်းဖြင့် ထိန်းချုပ်နိုင်ပါသည်။',
    highlightsEn: [
      'Turn "Shop Open" OFF anytime you are sold out or away — your dishes pause cleanly from public search without deleting them.',
      'New shops start as Pending until admin approval; you can already build menus, upload photos, and fill in contact links.',
      'Switch between Overview, Menus, Shop Info, and Settings across the top bar (or bottom bar on mobile).',
    ],
    highlightsMy: [
      'ဟင်းကုန်သွားချိန် သို့မဟုတ် ဆိုင်ပိတ်ချိန်တွင် "Shop Open" ကို ပိတ်ထားနိုင်ပြီး မီနူးများ မပျက်ဘဲ ဖောက်သည်မြင်ကွင်းမှ ခေတ္တဖျောက်ထားပေးပါမည်။',
      'ဆိုင်အသစ်များသည် Admin အတည်ပြုချက် စောင့်ဆိုင်းနေစဉ်အတွင်းပင် မီနူးနှင့် ဆက်သွယ်ရန်များ ကြိုတင်ထည့်သွင်းထားနိုင်ပါသည်။',
      'အပေါ်ဘား (မိုဘိုင်းတွင် အောက်ခြေဘား) မှတစ်ဆင့် ခြုံငုံသုံးသပ်ချက်၊ မီနူး၊ ဆိုင်အချက်အလက်နှင့် ဆက်တင်များကို ပြောင်းလဲကြည့်ရှုနိုင်ပါသည်။',
    ],
    actionLabelEn: 'Go to Overview',
    actionLabelMy: 'ခြုံငုံသုံးသပ်ချက် ကြည့်မည်',
    actionTarget: 'shop_overview',
    relevantTab: 'shop_overview',
  },
  {
    id: 'menus_and_limits',
    num: '02',
    titleEn: 'How Menus, Groceries & Limits Work',
    titleMy: 'မီနူးအမျိုးအစားများ၊ ကုန်ခြောက်နှင့် အရေအတွက် ကန့်သတ်ချက်များ',
    summaryEn:
      'Organize dishes into Regular, Weekly, or Grocery sections so customers know when to order.',
    summaryMy:
      'ဖောက်သည်များ အလွယ်တကူ မှာယူနိုင်စေရန် ဟင်းလျာများကို ပုံမှန်၊ အပတ်စဉ်နှင့် ကုန်ခြောက် အပိုင်းများ ခွဲခြားထားပါ။',
    highlightsEn: [
      'Regular Menu: everyday dishes always available (free plan up to 10 items).',
      'Weekly Menu: dishes cooked on fixed days (e.g., Sat/Sun Mohinga) — items expire after 48 hours so listings stay fresh (up to 6 free).',
      'Grocery: Burmese pantry goods & snacks with unit weight/pack labels and stock status (In Stock, Low Stock, Out of Stock; up to 20 free).',
    ],
    highlightsMy: [
      'ပုံမှန်မီနူး (Regular Menu) — နေ့စဉ် အမြဲရရှိနိုင်သော ဟင်းလျာများ (အခမဲ့အကောင့် ၁၀ ခုအထိ)။',
      'အပတ်စဉ်မီနူး (Weekly Menu) — စနေ/တနင်္ဂနွေစသည့် သတ်မှတ်ရက်များအလိုက် ချက်သည့်ဟင်းများ (၄၈ နာရီအတွင်း လတ်ဆတ်နေစေရန် စနစ်က ထိန်းပေးသည်)။',
      'ကုန်ခြောက် (Grocery) — 500g အထုပ်/ပုလင်းစသည့် အတိုင်းအတာနှင့် လက်ကျန်အခြေအနေ ထည့်သွင်းနိုင်ပါသည် (အခမဲ့ ၂၀ ခုအထိ)။',
    ],
    actionLabelEn: 'Manage Menus',
    actionLabelMy: 'မီနူးများ စီမံမည်',
    actionTarget: 'shop_menus',
    relevantTab: 'shop_menus',
  },
  {
    id: 'daily_specials_and_feed',
    num: '03',
    titleEn: 'Daily Specials (48h) & Weekly Schedule Matrix',
    titleMy: 'Daily Special (၄၈ နာရီ) နှင့် အပတ်စဉ် ဟင်းအစီအစဉ်ဇယား',
    summaryEn:
      'Spotlight today’s freshly cooked dish right on your customers’ regional Home feed.',
    summaryMy:
      'ယနေ့ချက်သည့် အထူးဟင်းပွဲကို ဒေသတွင်း ဖောက်သည်များ၏ ပင်မစာမျက်နှာတွင် တိုက်ရိုက်ကြော်ငြာနိုင်ပါသည်။',
    highlightsEn: [
      'Daily Special posts highlight 1 featured dish or weekend announcement for 48 hours before expiring automatically.',
      'Followers see your latest dishes and specials directly in their Following tab — remind happy buyers to tap Follow.',
      'Use the 7-day Weekly Matrix on Overview to preview which dishes appear on Monday through Sunday.',
    ],
    highlightsMy: [
      'Daily Special ပို့စ်ကို တစ်ကြိမ်လျှင် ၁ ခု ၄၈ နာရီကြာ ပင်မစာမျက်နှာထိပ်တွင် ပြသပေးပြီး အချိန်ပြည့်လျှင် အလိုအလျောက် ဖယ်ရှားပေးပါသည်။',
      'သင့်ဆိုင်ကို Follow လုပ်ထားသော ဖောက်သည်များသည် Following စာမျက်နှာတွင် မီနူးအသစ်များကို ချက်ချင်းမြင်ရပါမည်။',
      'Overview စာမျက်နှာရှိ ၇ ရက်စာ Weekly Matrix ဇယားတွင် တနင်္လာမှ တနင်္ဂနွေအထိ မီနူးများကို စစ်ဆေးနိုင်ပါသည်။',
    ],
    actionLabelEn: 'Post a Daily Special',
    actionLabelMy: 'Daily Special တင်မယ်',
    actionTarget: 'open_daily_special',
    relevantTab: 'shop_overview',
  },
  {
    id: 'shop_info_and_direct_orders',
    num: '04',
    titleEn: 'Direct Ordering, Contact Links & Map Pin',
    titleMy: 'တိုက်ရိုက်အော်ဒါလက်ခံရန် ဆက်သွယ်ရေးနှင့် မြေပုံတည်နေရာ',
    summaryEn:
      'BurMeal connects customers straight to your chat app with zero commission fees.',
    summaryMy:
      'BurMeal သည် ကော်မရှင်ခ မယူဘဲ ဖောက်သည်များနှင့် ဆိုင်ရှင်ကို တိုက်ရိုက်ချိတ်ဆက်ပေးပါသည်။',
    highlightsEn: [
      'Add at least one instant messaging link (WhatsApp, Viber, LINE, Facebook, or Phone) in Shop Info so buyers can order directly.',
      'Pin your kitchen on the interactive GPS map, write opening hours, and pick Service Badges (Delivery, Take Out, Catering).',
      'Upload a clear profile photo and cover banner (under 5 MB) so your shop card stands out in search.',
    ],
    highlightsMy: [
      'ဖောက်သည်များ တိုက်ရိုက်မှာယူနိုင်ရန် WhatsApp, Viber, LINE, Facebook သို့မဟုတ် ဖုန်းနံပါတ် အနည်းဆုံး ၁ ခုကို Shop Info တွင် ထည့်ထားပါ။',
      'အနီးနားရှာဖွေမှုတွင် ပါဝင်နိုင်ရန် GPS မြေပုံပင်ထိုးပါ၊ ဆိုင်ဖွင့်ချိန်နှင့် ဝန်ဆောင်မှုတံဆိပ်များ (ပို့ဆောင်မှု/ပါဆယ်/ပါတီပွဲ) ရွေးချယ်ပါ။',
      'ဆိုင်ပရိုဖိုင်ဓာတ်ပုံနှင့် ကာဗာပုံ (5 MB အောက်) တင်ထားပါက ဆိုင်စာရင်းတွင် ပိုမိုထင်ရှားစွာ မြင်ရပါမည်။',
    ],
    actionLabelEn: 'Complete Shop Info',
    actionLabelMy: 'ဆိုင်အချက်အလက် ဖြည့်မည်',
    actionTarget: 'shop_profile',
    relevantTab: 'shop_profile',
  },
  {
    id: 'burmeal_help_copilot',
    num: '05',
    titleEn: 'Meet BurMeal Help — Your Bilingual Shop Assistant',
    titleMy: 'BurMeal Help (AI ဆိုင်အကူ) ကို အသုံးပြုနည်း',
    summaryEn:
      'Chat in Burmese or English with the red assistant button in the bottom-right corner.',
    summaryMy:
      'ညာဘက်အောက်ခြေရှိ အနီရောင်အကူခလုတ်ကို နှိပ်ပြီး မြန်မာ သို့မဟုတ် အင်္ဂလိပ်လို တိုက်ရိုက်ခိုင်းစေနိုင်ပါသည်။',
    highlightsEn: [
      'Send a dish photo (under 5 MB) to have BurMeal Help identify it, check missing details (price, Halal/Veg, schedule), and save it.',
      'Ask to update opening hours, adjust prices in bulk (+10% or -5%), audit missing Shop Info fields, or write Facebook/Viber promo posts.',
      'Safe deletion: deleting any dish always displays a confirmation card before anything is removed.',
    ],
    highlightsMy: [
      '5 MB အောက် ဟင်းဓာတ်ပုံပို့ပြီး ဟင်းအမည်၊ ဈေးနှုန်း၊ ဟာလာလ်/သက်သတ်လွတ်နှင့် ရက်စွဲများကို အဆင့်ဆင့်မေးမြန်းကာ မီနူးထည့်နိုင်ပါသည်။',
      'ဆိုင်ဖွင့်ချိန်ပြင်ခြင်း၊ မီနူးအများအပြား ဈေးပြင်ခြင်း၊ ပရိုဖိုင်လိုအပ်ချက် စစ်ခြင်းနှင့် Facebook/Viber ကြော်ငြာစာ ရေးခိုင်းခြင်းများ ပြုလုပ်နိုင်ပါသည်။',
      'စိတ်ချရမှု — မီနူးဖျက်ခိုင်းတိုင်း အတည်ပြုခလုတ်နှိပ်မှသာ ဖျက်ပေးပါမည်။',
    ],
    actionLabelEn: 'Finish & Run My Shop',
    actionLabelMy: 'ပြီးဆုံးပြီ — ဆိုင်စတင်စီမံမည်',
    actionTarget: 'finish',
    relevantTab: 'shop_overview',
  },
];

export interface ShopSetupCheckItem {
  id: string;
  labelEn: string;
  labelMy: string;
  done: boolean;
  targetTab: ShopDashboardTabId;
}

export function computeShopOwnerSetupChecklist(
  shop: Partial<Shop>,
  menuItems: MenuItem[],
  dailySpecialPosts: DailySpecialPost[] = []
): ShopSetupCheckItem[] {
  const hasProfilePic = Boolean(getShopProfileImage(shop as Shop));
  const hasBioAndHours = Boolean(
    shop.bio && shop.bio.trim().length >= 12 && shop.operatingHours && shop.operatingHours.trim().length >= 3
  );
  const hasContactChannel = Boolean(
    (shop.whatsappPhone && shop.whatsappPhone.trim()) ||
      (shop.viberPhone && shop.viberPhone.trim()) ||
      (shop.lineId && shop.lineId.trim()) ||
      (shop.phoneNumber && shop.phoneNumber.trim()) ||
      (shop.facebookUrl && shop.facebookUrl.trim())
  );
  const hasLocationPin = Boolean(
    ((shop.address && shop.address.trim()) || (shop.locationArea && shop.locationArea.trim())) &&
      typeof shop.latitude === 'number' &&
      typeof shop.longitude === 'number' &&
      Number.isFinite(shop.latitude) &&
      Number.isFinite(shop.longitude)
  );
  const hasAnyOffering = menuItems.length > 0 || dailySpecialPosts.length > 0;

  return [
    {
      id: 'bio_hours',
      labelEn: 'Shop bio & opening hours',
      labelMy: 'ဆိုင်မိတ်ဆက်စာနှင့် ဖွင့်ချိန်',
      done: hasBioAndHours,
      targetTab: 'shop_profile',
    },
    {
      id: 'contact',
      labelEn: 'Direct contact link (WhatsApp / Viber / LINE / Phone / FB)',
      labelMy: 'တိုက်ရိုက်ဆက်သွယ်ရန် (WhatsApp / Viber / LINE / ဖုန်း / FB)',
      done: hasContactChannel,
      targetTab: 'shop_profile',
    },
    {
      id: 'location',
      labelEn: 'Address & GPS map pin',
      labelMy: 'လိပ်စာနှင့် GPS မြေပုံတည်နေရာ',
      done: hasLocationPin,
      targetTab: 'shop_profile',
    },
    {
      id: 'photo',
      labelEn: 'Storefront profile photo',
      labelMy: 'ဆိုင်ပရိုဖိုင်ဓာတ်ပုံ',
      done: hasProfilePic,
      targetTab: 'shop_profile',
    },
    {
      id: 'offering',
      labelEn: 'First menu dish, grocery item, or Daily Special',
      labelMy: 'ပထမဆုံး မီနူးဟင်းပွဲ သို့မဟုတ် Daily Special',
      done: hasAnyOffering,
      targetTab: 'shop_menus',
    },
  ];
}

export interface ShopTutorialStoredState {
  dismissed: boolean;
  completed: boolean;
  lastStep: number;
  updatedAt: string;
}

const TUTORIAL_KEY_PREFIX = 'burmeal_shop_tutorial_v1';

export function getShopTutorialStorageKey(ownerId?: string | null, shopId?: string | null): string {
  const safeOwner = (ownerId || 'owner').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeShop = (shopId || 'shop').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${TUTORIAL_KEY_PREFIX}:${safeOwner}:${safeShop}`;
}

export function clampTutorialStepIndex(index: number, total = SHOP_OWNER_TUTORIAL_STEPS.length): number {
  if (!Number.isFinite(index) || total <= 0) return 0;
  return Math.max(0, Math.min(total - 1, Math.floor(index)));
}

export function shouldAutoOpenShopTutorial(
  storedState: ShopTutorialStoredState | null | undefined,
  locationSearch = ''
): boolean {
  if (typeof locationSearch === 'string' && /(?:^\?|&)autostart=1(?:&|$)/.test(locationSearch)) {
    return false;
  }
  if (!storedState) return true;
  return !storedState.dismissed && !storedState.completed;
}

export function readShopTutorialState(
  ownerId?: string | null,
  shopId?: string | null
): ShopTutorialStoredState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getShopTutorialStorageKey(ownerId, shopId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      dismissed: Boolean(parsed.dismissed),
      completed: Boolean(parsed.completed),
      lastStep: clampTutorialStepIndex(Number(parsed.lastStep ?? 0)),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

export function saveShopTutorialState(
  ownerId: string | null | undefined,
  shopId: string | null | undefined,
  next: Partial<ShopTutorialStoredState>
): ShopTutorialStoredState {
  const current = readShopTutorialState(ownerId, shopId);
  const merged: ShopTutorialStoredState = {
    dismissed: next.dismissed ?? current?.dismissed ?? false,
    completed: next.completed ?? current?.completed ?? false,
    lastStep: clampTutorialStepIndex(next.lastStep ?? current?.lastStep ?? 0),
    updatedAt: new Date().toISOString(),
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(getShopTutorialStorageKey(ownerId, shopId), JSON.stringify(merged));
    }
  } catch {
    // Ignore storage quota or private browsing errors cleanly
  }
  return merged;
}
