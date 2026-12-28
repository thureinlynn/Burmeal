export type SearchAnimationPhase = 'appearing' | 'holding' | 'disappearing' | 'switching';

export interface SearchPlaceholderTickState {
  phraseIndex: number;
  visibleChars: number;
  phase: SearchAnimationPhase;
  opacity: number;
}

export const SEARCH_PLACEHOLDER_PROMPTS: Record<'en' | 'my', readonly string[]> = {
  en: [
    'Search "Mohinga" or Shan noodles...',
    'Find "Tea Leaf Salad" near you...',
    'Try "Halal" or "Vegetarian" dishes...',
    'Search local home kitchens & shops...',
    'Find "Burmese Curry" & weekly specials...',
  ],
  my: [
    '"မုန့်ဟင်းခါး" သို့မဟုတ် ရှမ်းခေါက်ဆွဲ ရှာပါ...',
    '"လက်ဖက်သုပ်" နှင့် မြန်မာအစားအစာ ရှာကြည့်ပါ...',
    '"ဟလာလ်" နှင့် "သက်သတ်လွတ်" ဟင်းပွဲများ ရှာပါ...',
    'အနီးနားရှိ မြန်မာထမင်းဆိုင်များ ရှာဖွေပါ...',
    'တစ်ပတ်စာ မီနူးနှင့် ယနေ့အထူးဟင်းများ ရှာပါ...',
  ],
};

export function getSearchPlaceholderPrompts(lang: 'en' | 'my'): readonly string[] {
  return lang === 'my' ? SEARCH_PLACEHOLDER_PROMPTS.my : SEARCH_PLACEHOLDER_PROMPTS.en;
}

const graphemeSegmenter =
  typeof Intl !== 'undefined' && typeof (Intl as any).Segmenter === 'function'
    ? new (Intl as any).Segmenter('my', { granularity: 'grapheme' })
    : null;

export function segmentGraphemes(text: string): string[] {
  if (!text) return [];
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(text), (entry: any) => entry.segment);
  }
  return Array.from(text);
}

export function getAnimatedSearchTextSlice(
  prompts: readonly string[],
  phraseIndex: number,
  visibleChars: number
): string {
  if (!prompts || prompts.length === 0) return '';
  const safeIdx = ((phraseIndex % prompts.length) + prompts.length) % prompts.length;
  const target = prompts[safeIdx] || '';
  const chars = segmentGraphemes(target);
  const clampedCount = Math.max(0, Math.min(visibleChars, chars.length));
  return chars.slice(0, clampedCount).join('');
}

export function computeNextSearchPlaceholderState(
  prev: SearchPlaceholderTickState,
  prompts: readonly string[]
): { next: SearchPlaceholderTickState; delayMs: number } {
  if (!prompts || prompts.length === 0) {
    return {
      next: { phraseIndex: 0, visibleChars: 0, phase: 'holding', opacity: 0 },
      delayMs: 1000,
    };
  }

  const safeIdx = ((prev.phraseIndex % prompts.length) + prompts.length) % prompts.length;
  const currentChars = segmentGraphemes(prompts[safeIdx] || '');
  const maxLen = currentChars.length;

  if (prev.phase === 'appearing') {
    const nextChars = Math.min(maxLen, prev.visibleChars + 1);
    if (nextChars >= maxLen) {
      return {
        next: {
          phraseIndex: safeIdx,
          visibleChars: maxLen,
          phase: 'holding',
          opacity: 1,
        },
        delayMs: 1900,
      };
    }
    return {
      next: {
        phraseIndex: safeIdx,
        visibleChars: nextChars,
        phase: 'appearing',
        opacity: 1,
      },
      delayMs: 42,
    };
  }

  if (prev.phase === 'holding') {
    return {
      next: {
        phraseIndex: safeIdx,
        visibleChars: maxLen,
        phase: 'disappearing',
        opacity: 0.35,
      },
      delayMs: 260,
    };
  }

  if (prev.phase === 'disappearing') {
    const nextIndex = (safeIdx + 1) % prompts.length;
    return {
      next: {
        phraseIndex: nextIndex,
        visibleChars: 0,
        phase: 'switching',
        opacity: 0,
      },
      delayMs: 240,
    };
  }

  // switching -> begin typing next phrase smoothly
  return {
    next: {
      phraseIndex: safeIdx,
      visibleChars: 1,
      phase: 'appearing',
      opacity: 1,
    },
    delayMs: 48,
  };
}
