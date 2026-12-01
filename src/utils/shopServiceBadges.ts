export type ShopServiceBadgeId =
  | 'ONLINE_ORDER'
  | 'DELIVERY'
  | 'RESERVATION'
  | 'PHYSICAL_SHOP'
  | 'TAKE_OUT'
  | 'CATERING'
  | 'WOMEN_OPERATE'
  | 'GROCERY';

export interface ShopServiceBadgeMeta {
  id: ShopServiceBadgeId;
  labelEn: string;
  labelMy: string;
}

export const SHOP_SERVICE_BADGES: ShopServiceBadgeMeta[] = [
  {
    id: 'ONLINE_ORDER',
    labelEn: 'Online Order',
    labelMy: 'အွန်လိုင်းမှ မှာယူနိုင်သည်',
  },
  {
    id: 'DELIVERY',
    labelEn: 'Delivery',
    labelMy: 'ပို့ဆောင်ပေးသည်',
  },
  {
    id: 'RESERVATION',
    labelEn: 'Reservation',
    labelMy: 'ကြိုတင်ဘိုကင် ရရှိသည်',
  },
  {
    id: 'PHYSICAL_SHOP',
    labelEn: 'Physical Shop',
    labelMy: 'ဆိုင်ခန်း ဖွင့်လှစ်ထားသည်',
  },
  {
    id: 'TAKE_OUT',
    labelEn: 'Take Out',
    labelMy: 'ပါဆယ် ဝယ်ယူနိုင်သည်',
  },
  {
    id: 'CATERING',
    labelEn: 'Catering',
    labelMy: 'ပွဲအခမ်းအနား လက်ခံသည်',
  },
  {
    id: 'WOMEN_OPERATE',
    labelEn: 'Women Operate',
    labelMy: 'အမျိုးသမီး ဦးစီးလုပ်ကိုင်သည်',
  },
  {
    id: 'GROCERY',
    labelEn: 'Grocery',
    labelMy: 'ကုန်ခြောက်ပစ္စည်း ရရှိသည်',
  },
];

const VALID_BADGE_SET = new Set<string>(SHOP_SERVICE_BADGES.map((b) => b.id));
const CANONICAL_ORDER = new Map<ShopServiceBadgeId, number>(
  SHOP_SERVICE_BADGES.map((b, index) => [b.id, index])
);
const BADGE_BY_ID = new Map<ShopServiceBadgeId, ShopServiceBadgeMeta>(
  SHOP_SERVICE_BADGES.map((b) => [b.id, b])
);

export function normalizeShopServiceBadges(raw: unknown): ShopServiceBadgeId[] {
  let items: unknown[] = [];

  if (Array.isArray(raw)) {
    items = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          items = parsed;
        }
      } catch {
        items = [];
      }
    } else {
      items = trimmed.split(',').map((part) => part.trim());
    }
  } else {
    return [];
  }

  const unique = new Set<ShopServiceBadgeId>();
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const normalized = item.trim().toUpperCase().replace(/[\s-]+/g, '_');
    const resolved = normalized === 'DELIERY' ? 'DELIVERY' : normalized;
    if (VALID_BADGE_SET.has(resolved)) {
      unique.add(resolved as ShopServiceBadgeId);
    }
  }

  return Array.from(unique).sort(
    (a, b) => (CANONICAL_ORDER.get(a) ?? 99) - (CANONICAL_ORDER.get(b) ?? 99)
  );
}

export function serializeShopServiceBadges(raw: unknown): string {
  return JSON.stringify(normalizeShopServiceBadges(raw));
}

export function toggleShopServiceBadge(
  current: ShopServiceBadgeId[],
  target: ShopServiceBadgeId
): ShopServiceBadgeId[] {
  const normalized = normalizeShopServiceBadges(current);
  if (normalized.includes(target)) {
    return normalized.filter((id) => id !== target);
  }
  return normalizeShopServiceBadges([...normalized, target]);
}

export function getShopServiceBadgeLabel(
  id: ShopServiceBadgeId,
  lang: 'en' | 'my' = 'en'
): string {
  const meta = BADGE_BY_ID.get(id);
  if (!meta) return id;
  return lang === 'my' ? meta.labelMy : meta.labelEn;
}
