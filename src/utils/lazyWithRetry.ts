import React from 'react';

const RELOAD_COOLDOWN_KEY = 'burmeal_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

export function isDynamicImportError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : String(error || '');
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('loading chunk') ||
    lower.includes('loading css chunk')
  );
}

export function canTriggerChunkReload(storage?: Pick<Storage, 'getItem' | 'setItem'> | null, nowMs: number = Date.now()): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(RELOAD_COOLDOWN_KEY);
    const last = raw ? Number(raw) : 0;
    if (Number.isFinite(last) && last > 0 && nowMs - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
    storage.setItem(RELOAD_COOLDOWN_KEY, String(nowMs));
    return true;
  } catch {
    return false;
  }
}

export async function importWithRetry<T>(
  importer: () => Promise<T>,
  options: { retries?: number; retryDelayMs?: number; onStaleReload?: () => void } = {}
): Promise<T> {
  const retries = options.retries ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 350;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await importer();
    } catch (error) {
      lastError = error;
      if (!isDynamicImportError(error) || attempt === retries) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
    }
  }

  if (
    isDynamicImportError(lastError) &&
    typeof window !== 'undefined' &&
    canTriggerChunkReload(window.sessionStorage)
  ) {
    if (options.onStaleReload) {
      options.onStaleReload();
    } else {
      window.location.reload();
    }
    return new Promise<T>(() => {
      // Wait cleanly while browser reloads fresh module graph
    });
  }

  throw lastError;
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(() => importWithRetry(importer));
}
