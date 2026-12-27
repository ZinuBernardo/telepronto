import assert from 'node:assert/strict';
import test from 'node:test';
import { formatBuildLabel, isNewerBuildAvailable } from './appVersion.ts';

test('isNewerBuildAvailable detects changed production build IDs safely', () => {
  assert.equal(isNewerBuildAvailable('2026.12.26-1700', '2026.12.26-1735'), true);
  assert.equal(isNewerBuildAvailable('2026.12.26-1700', '2026.12.26-1700'), false);
  assert.equal(isNewerBuildAvailable('dev', '2026.12.26-1735'), false);
  assert.equal(isNewerBuildAvailable('2026.12.26-1700', ''), false);
  assert.equal(isNewerBuildAvailable('2026.12.26-1700', null), false);
  assert.equal(isNewerBuildAvailable('2026.12.26-1700', undefined), false);
});

test('formatBuildLabel returns clean readable labels', () => {
  assert.equal(formatBuildLabel('2026.12.26-1735'), '2026.12.26-1735');
  assert.equal(formatBuildLabel('dev'), 'desenvolvimento');
  assert.equal(formatBuildLabel(''), 'desenvolvimento');
});
