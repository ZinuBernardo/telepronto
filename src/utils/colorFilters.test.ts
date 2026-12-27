import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLOR_FILTER_PRESETS,
  buildColorFilterString,
  deriveTitleFromFilename,
  getColorFilterPreset,
  isValidColorFilterId,
} from './colorFilters';

test('color filter presets include original default and 4 gentle options', () => {
  assert.equal(COLOR_FILTER_PRESETS.length, 5);
  assert.equal(COLOR_FILTER_PRESETS[0].id, 'original');
  assert.equal(getColorFilterPreset('warm').label, 'Luz quente');
  assert.equal(isValidColorFilterId('cinema'), true);
  assert.equal(isValidColorFilterId('neon'), false);
});

test('buildColorFilterString interpolates smoothly with intensity', () => {
  assert.equal(buildColorFilterString('original', 100), 'none');
  assert.equal(buildColorFilterString('warm', 0), 'none');

  const halfWarm = buildColorFilterString('warm', 50);
  assert.match(halfWarm, /brightness\(/);
  assert.match(halfWarm, /sepia\(0\.080\)/);

  const fullBw = buildColorFilterString('bw', 100);
  assert.match(fullBw, /grayscale\(1\.000\)/);

  // Clamps out-of-range intensity
  assert.equal(buildColorFilterString('bw', 200), fullBw);
});

test('deriveTitleFromFilename cleans extensions and separators', () => {
  assert.equal(deriveTitleFromFilename('promocao_fim-de-semana.txt'), 'promocao fim de semana');
  assert.equal(deriveTitleFromFilename('Roteiro.md'), 'Roteiro');
});
