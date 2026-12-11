import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyLocalSocialToggle,
  applyPendingSocialMutations,
  computeIdsNeedingSync,
  getLocalSocialStorageKey,
  loadLocalSocialState,
  markLocalSocialSynced,
  reconcileRemoteSocialIds,
} from './socialPersistenceHelpers';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
}

test('isolates cached follows and saves per user ID', () => {
  const storage = createMemoryStorage();
  assert.equal(getLocalSocialStorageKey('usr_a'), 'burmeal_social_cache_v1_usr_a');
  assert.equal(getLocalSocialStorageKey('  '), null);

  applyLocalSocialToggle(storage, 'userA', 'follow', 'shop_1', true, 1000);
  applyLocalSocialToggle(storage, 'userA', 'save', 'item_1', true, 1001);
  applyLocalSocialToggle(storage, 'userB', 'follow', 'shop_2', true, 1002);

  const stateA = loadLocalSocialState(storage, 'userA');
  const stateB = loadLocalSocialState(storage, 'userB');

  assert.deepEqual(stateA.followedShopIds, ['shop_1']);
  assert.deepEqual(stateA.savedItemIds, ['item_1']);
  assert.deepEqual(stateB.followedShopIds, ['shop_2']);
  assert.deepEqual(stateB.savedItemIds, []);
});

test('handles rapid double-toggle without losing latest desired state in markLocalSocialSynced', () => {
  const storage = createMemoryStorage();
  applyLocalSocialToggle(storage, 'u1', 'follow', 'shop_1', true, 100);
  applyLocalSocialToggle(storage, 'u1', 'follow', 'shop_1', false, 110);

  // Older async call finishes with `true`, while latest user intent is `false`
  const afterStaleAck = markLocalSocialSynced(storage, 'u1', 'follow', 'shop_1', true, 120);
  assert.equal(afterStaleAck.pendingFollows.shop_1, false);
  assert.deepEqual(afterStaleAck.followedShopIds, []);

  // Matching ack clears pending lock cleanly
  const afterLatestAck = markLocalSocialSynced(storage, 'u1', 'follow', 'shop_1', false, 130);
  assert.equal(afterLatestAck.pendingFollows.shop_1, undefined);
  assert.deepEqual(afterLatestAck.followedShopIds, []);
});

test('non-authoritative (401/offline) remote response never wipes cached follows or saves', () => {
  const storage = createMemoryStorage();
  applyLocalSocialToggle(storage, 'u1', 'follow', 'shop_saved_offline', true, 100);
  markLocalSocialSynced(storage, 'u1', 'follow', 'shop_saved_offline', true, 101);
  applyLocalSocialToggle(storage, 'u1', 'save', 'item_pending_add', true, 102);
  applyLocalSocialToggle(storage, 'u1', 'follow', 'shop_pending_remove', false, 103);

  const resFollow = reconcileRemoteSocialIds(storage, 'u1', 'follow', [], {
    authoritative: false,
    currentIds: ['shop_saved_offline'],
  });
  assert.deepEqual(resFollow.resolvedIds, ['shop_saved_offline']);
  assert.deepEqual(resFollow.pendingToPush, []);
  assert.equal(resFollow.state.pendingFollows.shop_pending_remove, false);

  const resSave = reconcileRemoteSocialIds(storage, 'u1', 'save', [], {
    authoritative: false,
    currentIds: ['item_pending_add'],
  });
  assert.deepEqual(resSave.resolvedIds, ['item_pending_add']);
});

test('authoritative remote reconciliation preserves pending pushes and pending deletes without zombie resurrection', () => {
  const storage = createMemoryStorage();

  // User already followed shop_old, unfollowed it locally (pending delete), and followed shop_new (pending push)
  applyLocalSocialToggle(storage, 'u1', 'follow', 'shop_old', false, 200);
  applyLocalSocialToggle(storage, 'u1', 'follow', 'shop_new', true, 201);

  // Server snapshot arrives before either toggle settled on server
  const res = reconcileRemoteSocialIds(storage, 'u1', 'follow', ['shop_old', 'shop_remote'], {
    authoritative: true,
    clearMatchedPending: true,
  });

  assert.deepEqual(res.resolvedIds, ['shop_remote', 'shop_new']);
  assert.deepEqual(res.pendingToPush, ['shop_new']);
  assert.deepEqual(res.pendingToDelete, ['shop_old']);
  assert.equal(res.state.pendingFollows.shop_old, false);
  assert.equal(res.state.pendingFollows.shop_new, true);

  // Subsequent authoritative snapshot after push/delete completes clears pending locks
  const resAfterSync = reconcileRemoteSocialIds(storage, 'u1', 'follow', ['shop_remote', 'shop_new'], {
    authoritative: true,
    clearMatchedPending: true,
  });
  assert.deepEqual(resAfterSync.resolvedIds, ['shop_remote', 'shop_new']);
  assert.deepEqual(resAfterSync.pendingToPush, []);
  assert.deepEqual(resAfterSync.pendingToDelete, []);
  assert.deepEqual(resAfterSync.state.pendingFollows, {});
});

test('keeps pending locks when clearMatchedPending is false (dual-store mode waiting for Firestore)', () => {
  const storage = createMemoryStorage();
  applyLocalSocialToggle(storage, 'u1', 'save', 'item_1', false, 300);

  // SQLite already deleted it, so remoteIds=[] matches desired=false,
  // but Firebase listener hasn't confirmed yet so lock must remain!
  const res = reconcileRemoteSocialIds(storage, 'u1', 'save', [], {
    authoritative: true,
    clearMatchedPending: false,
  });

  assert.deepEqual(res.resolvedIds, []);
  assert.equal(res.state.pendingSaves.item_1, false);
});

test('computeIdsNeedingSync excludes items with active pending unfollow/unsave intent', () => {
  const missing = computeIdsNeedingSync(
    ['shop_1', 'shop_2', 'shop_3'],
    ['shop_1'],
    { shop_2: false, shop_3: true }
  );
  assert.deepEqual(missing, ['shop_3']);

  const mutated = applyPendingSocialMutations(['a', 'b'], { b: false, c: true });
  assert.deepEqual(mutated, ['a', 'c']);
});
