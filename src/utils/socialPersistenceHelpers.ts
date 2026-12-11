export const LOCAL_SOCIAL_CACHE_PREFIX = 'burmeal_social_cache_v1_';

export type SocialMutationKind = 'follow' | 'save';

export interface LocalSocialState {
  followedShopIds: string[];
  savedItemIds: string[];
  pendingFollows: Record<string, boolean>;
  pendingSaves: Record<string, boolean>;
  updatedAt: number;
}

export function normalizeSocialIdList(ids?: Iterable<string> | null): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  if (!ids) return result;
  for (const raw of ids) {
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }
  return result;
}

export function getLocalSocialStorageKey(userId?: string | null): string | null {
  if (!userId || typeof userId !== 'string') return null;
  const clean = userId.trim();
  if (!clean) return null;
  return `${LOCAL_SOCIAL_CACHE_PREFIX}${clean}`;
}

function emptySocialState(): LocalSocialState {
  return {
    followedShopIds: [],
    savedItemIds: [],
    pendingFollows: {},
    pendingSaves: {},
    updatedAt: 0,
  };
}

function sanitizePendingMap(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = k.trim();
    if (cleanKey && typeof v === 'boolean') {
      result[cleanKey] = v;
    }
  }
  return result;
}

export function loadLocalSocialState(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  userId?: string | null
): LocalSocialState {
  const key = getLocalSocialStorageKey(userId);
  if (!storage || !key) return emptySocialState();
  try {
    const raw = storage.getItem(key);
    if (!raw) return emptySocialState();
    const parsed = JSON.parse(raw) as Partial<LocalSocialState>;
    return {
      followedShopIds: normalizeSocialIdList(parsed.followedShopIds),
      savedItemIds: normalizeSocialIdList(parsed.savedItemIds),
      pendingFollows: sanitizePendingMap(parsed.pendingFollows),
      pendingSaves: sanitizePendingMap(parsed.pendingSaves),
      updatedAt: typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) ? parsed.updatedAt : 0,
    };
  } catch {
    return emptySocialState();
  }
}

export function saveLocalSocialState(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  userId: string | null | undefined,
  state: LocalSocialState
): void {
  const key = getLocalSocialStorageKey(userId);
  if (!storage || !key) return;
  try {
    storage.setItem(
      key,
      JSON.stringify({
        followedShopIds: normalizeSocialIdList(state.followedShopIds),
        savedItemIds: normalizeSocialIdList(state.savedItemIds),
        pendingFollows: sanitizePendingMap(state.pendingFollows),
        pendingSaves: sanitizePendingMap(state.pendingSaves),
        updatedAt: state.updatedAt || Date.now(),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function applyPendingSocialMutations(
  baseIds: readonly string[],
  pending: Record<string, boolean>
): string[] {
  const resultSet = new Set(normalizeSocialIdList(baseIds));
  for (const [id, desired] of Object.entries(pending)) {
    const cleanId = id.trim();
    if (!cleanId) continue;
    if (desired) {
      resultSet.add(cleanId);
    } else {
      resultSet.delete(cleanId);
    }
  }
  return Array.from(resultSet);
}

export function applyLocalSocialToggle(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  userId: string | null | undefined,
  kind: SocialMutationKind,
  targetId: string,
  nextState: boolean,
  nowMs: number = Date.now()
): LocalSocialState {
  const cleanTarget = targetId.trim();
  const state = loadLocalSocialState(storage, userId);
  if (!cleanTarget) return state;

  const listKey = kind === 'follow' ? 'followedShopIds' : 'savedItemIds';
  const pendingKey = kind === 'follow' ? 'pendingFollows' : 'pendingSaves';

  const nextPending = { ...state[pendingKey], [cleanTarget]: nextState };
  const baseList = state[listKey];
  const nextList = nextState
    ? normalizeSocialIdList([cleanTarget, ...baseList])
    : baseList.filter((id) => id !== cleanTarget);

  const next: LocalSocialState = {
    ...state,
    [listKey]: nextList,
    [pendingKey]: nextPending,
    updatedAt: nowMs,
  };
  saveLocalSocialState(storage, userId, next);
  return next;
}

export function markLocalSocialSynced(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  userId: string | null | undefined,
  kind: SocialMutationKind,
  targetId: string,
  syncedState: boolean,
  nowMs: number = Date.now()
): LocalSocialState {
  const cleanTarget = targetId.trim();
  const state = loadLocalSocialState(storage, userId);
  if (!cleanTarget) return state;

  const listKey = kind === 'follow' ? 'followedShopIds' : 'savedItemIds';
  const pendingKey = kind === 'follow' ? 'pendingFollows' : 'pendingSaves';

  const nextPending = { ...state[pendingKey] };
  if (nextPending[cleanTarget] === syncedState) {
    delete nextPending[cleanTarget];
  }

  const effectiveDesired =
    typeof nextPending[cleanTarget] === 'boolean' ? nextPending[cleanTarget] : syncedState;

  const nextList = effectiveDesired
    ? normalizeSocialIdList([cleanTarget, ...state[listKey]])
    : state[listKey].filter((id) => id !== cleanTarget);

  const next: LocalSocialState = {
    ...state,
    [listKey]: nextList,
    [pendingKey]: nextPending,
    updatedAt: nowMs,
  };
  saveLocalSocialState(storage, userId, next);
  return next;
}

export interface ReconcileRemoteSocialResult {
  resolvedIds: string[];
  pendingToPush: string[];
  pendingToDelete: string[];
  state: LocalSocialState;
}

export function reconcileRemoteSocialIds(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  userId: string | null | undefined,
  kind: SocialMutationKind,
  remoteIds: readonly string[],
  options: {
    authoritative: boolean;
    currentIds?: readonly string[];
    clearMatchedPending?: boolean;
    nowMs?: number;
  }
): ReconcileRemoteSocialResult {
  const state = loadLocalSocialState(storage, userId);
  const listKey = kind === 'follow' ? 'followedShopIds' : 'savedItemIds';
  const pendingKey = kind === 'follow' ? 'pendingFollows' : 'pendingSaves';

  const normalizedRemote = normalizeSocialIdList(remoteIds);
  const remoteSet = new Set(normalizedRemote);
  const nextPending = { ...state[pendingKey] };
  const pendingToPush: string[] = [];
  const pendingToDelete: string[] = [];

  if (options.authoritative) {
    for (const [id, desired] of Object.entries(nextPending)) {
      const cleanId = id.trim();
      if (!cleanId) {
        delete nextPending[id];
        continue;
      }
      if (desired && !remoteSet.has(cleanId)) {
        pendingToPush.push(cleanId);
      } else if (!desired && remoteSet.has(cleanId)) {
        pendingToDelete.push(cleanId);
      } else if (options.clearMatchedPending !== false) {
        delete nextPending[cleanId];
      }
    }
  }

  const baseList = options.authoritative
    ? normalizedRemote
    : normalizeSocialIdList([...(options.currentIds ?? state[listKey]), ...normalizedRemote]);

  const resolvedIds = applyPendingSocialMutations(baseList, nextPending);

  const nextState: LocalSocialState = {
    ...state,
    [listKey]: resolvedIds,
    [pendingKey]: nextPending,
    updatedAt: options.nowMs ?? Date.now(),
  };
  saveLocalSocialState(storage, userId, nextState);

  return {
    resolvedIds,
    pendingToPush,
    pendingToDelete,
    state: nextState,
  };
}

export function computeIdsNeedingSync(
  sourceIds: readonly string[],
  targetIds: readonly string[],
  pending: Record<string, boolean> = {}
): string[] {
  const targetSet = new Set(normalizeSocialIdList(targetIds));
  const result: string[] = [];
  for (const id of normalizeSocialIdList(sourceIds)) {
    if (!targetSet.has(id) && pending[id] !== false) {
      result.push(id);
    }
  }
  return result;
}
