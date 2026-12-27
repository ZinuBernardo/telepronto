import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_MUSIC_TRACKS,
  buildRecordingFilename,
  calculateFadeMultiplier,
  clampVolume,
  getBuiltinTrack,
  slugifyFilename,
} from './audioMixer';

test('clampVolume safely clamps values within [0, max]', () => {
  assert.equal(clampVolume(-0.4), 0);
  assert.equal(clampVolume(0.5), 0.5);
  assert.equal(clampVolume(2), 1);
  assert.equal(clampVolume(1.4, 1.5), 1.4);
  assert.equal(clampVolume(Number.NaN), 0);
});

test('calculateFadeMultiplier computes smooth fade-in and fade-out', () => {
  assert.equal(calculateFadeMultiplier(0, 10, false), 1);
  assert.equal(calculateFadeMultiplier(0, 10, true, 1.2), 0);
  assert.equal(calculateFadeMultiplier(0.6, 10, true, 1.2), 0.5);
  assert.equal(calculateFadeMultiplier(5, 10, true, 1.2), 1);
  assert.equal(calculateFadeMultiplier(9.4, 10, true, 1.2), 0.5);
  assert.equal(calculateFadeMultiplier(10, 10, true, 1.2), 0);
});

test('slugifyFilename and buildRecordingFilename normalize Portuguese titles', () => {
  assert.equal(slugifyFilename('Promoção de Verão!'), 'promocao-de-verao');
  assert.equal(slugifyFilename('   '), 'video');
  assert.equal(buildRecordingFilename('Promoção Loja', 'video/webm'), 'telepronto-promocao-loja.webm');
  assert.equal(buildRecordingFilename('Promoção Loja', 'video/mp4', 2), 'telepronto-promocao-loja-2.mp4');
});

test('builtin music tracks are valid and retrievable', () => {
  assert.equal(BUILTIN_MUSIC_TRACKS.length, 3);
  const track = getBuiltinTrack('calm-warm');
  assert.ok(track);
  assert.equal(track.label, 'Calmo e quente');
  assert.equal(getBuiltinTrack('none'), undefined);
});
