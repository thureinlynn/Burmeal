import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBottomNavNotchPath,
  getBottomNavTabCenterX,
} from './bottomNavGeometry.ts';

test('getBottomNavTabCenterX calculates exact tab centers and rejects out-of-range indices', () => {
  assert.equal(getBottomNavTabCenterX(384, 12, 5, -1), null);
  assert.equal(getBottomNavTabCenterX(384, 12, 5, 5), null);
  assert.equal(getBottomNavTabCenterX(384, 12, 5, 0), 48);
  assert.equal(getBottomNavTabCenterX(384, 12, 5, 2), 192);
  assert.equal(getBottomNavTabCenterX(384, 12, 5, 4), 336);
  assert.equal(getBottomNavTabCenterX(344, 12, 4, 1), 132);
});

test('buildBottomNavNotchPath produces valid closed path with and without active notch', () => {
  const flatPath = buildBottomNavNotchPath({ width: 384, height: 64, centerX: null });
  assert.ok(flatPath.startsWith('M 0 '));
  assert.ok(flatPath.endsWith('Z'));
  assert.ok(!flatPath.includes('C '), 'Flat path should not contain notch cubic curves');

  const centerPath = buildBottomNavNotchPath({ width: 384, height: 64, centerX: 192 });
  assert.ok(centerPath.startsWith('M 0 '));
  assert.ok(centerPath.endsWith('Z'));
  assert.ok(centerPath.includes('192 27'), 'Center notch should dip to (192, 27)');

  const edgePath = buildBottomNavNotchPath({ width: 340, height: 64, centerX: 42 });
  assert.ok(edgePath.startsWith('M 0 '));
  assert.ok(edgePath.endsWith('Z'));
  assert.ok(!edgePath.includes('NaN'));
});
