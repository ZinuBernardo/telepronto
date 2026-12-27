import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  HEIGHT_MAX,
  HEIGHT_MIN,
  OPACITY_MAX,
  OPACITY_MIN,
  SPEED_MAX,
  SPEED_MIN,
  calculatePixelsPerSecond,
  countWords,
  estimateDurationSeconds,
  formatEstimatedReadTime,
  formatRecordingTimer,
  formatRelativeDate,
  formatShortDuration,
  getScriptPreview,
  getSupportedZoomLevels,
  getVideoFileExtension,
  pickSupportedVideoMimeType,
  sanitizeSettings,
  splitScriptParagraphs,
} from './teleprompter';

test('countWords handles empty, whitespace, and Portuguese accented text', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
  assert.equal(countWords('Olá, sejam bem-vindos à nossa loja em Luanda!'), 8);
  assert.equal(countWords('Promoção\nde\tfim   de semana'), 5);
});

test('estimateDurationSeconds scales accurately with WPM and respects bounds', () => {
  assert.equal(estimateDurationSeconds(0, 130), 0);
  assert.equal(estimateDurationSeconds(130, 130), 60);
  assert.equal(estimateDurationSeconds(65, 130), 30);
  assert.equal(estimateDurationSeconds(130, 60), 130);
  // Clamps WPM below min and above max
  assert.equal(estimateDurationSeconds(60, 10), 60);
  assert.equal(estimateDurationSeconds(220, 500), 60);
});

test('formatShortDuration and formatRecordingTimer format zero-padded timestamps', () => {
  assert.equal(formatShortDuration(0), '0:00');
  assert.equal(formatShortDuration(45), '0:45');
  assert.equal(formatShortDuration(90), '1:30');
  assert.equal(formatRecordingTimer(0), '00:00');
  assert.equal(formatRecordingTimer(12.9), '00:12');
  assert.equal(formatRecordingTimer(300), '05:00');
});

test('calculatePixelsPerSecond keeps reading pace constant across font sizes', () => {
  const words = 130;
  const wpm = 130; // 60 seconds total
  const smallTextSpeed = calculatePixelsPerSecond(600, words, wpm);
  const largeTextSpeed = calculatePixelsPerSecond(1200, words, wpm);

  assert.equal(smallTextSpeed, 10);
  assert.equal(largeTextSpeed, 20);
  // Both scroll the full text in exactly 60 seconds
  assert.equal(600 / smallTextSpeed, 60);
  assert.equal(1200 / largeTextSpeed, 60);
  assert.equal(calculatePixelsPerSecond(0, 100, 130), 0);
  assert.equal(calculatePixelsPerSecond(500, 0, 130), 0);
});

test('sanitizeSettings enforces safe bounds and falls back cleanly', () => {
  const clampedLow = sanitizeSettings({
    speed: 10,
    fontSize: 4,
    overlayOpacity: -1,
    overlayHeight: 5,
    mode: 'fullscreen',
    countdown: 7 as 3,
    quality: '720p',
  });
  assert.equal(clampedLow.speed, SPEED_MIN);
  assert.equal(clampedLow.fontSize, FONT_SIZE_MIN);
  assert.equal(clampedLow.overlayOpacity, OPACITY_MIN);
  assert.equal(clampedLow.overlayHeight, HEIGHT_MIN);
  assert.equal(clampedLow.mode, 'fullscreen');
  assert.equal(clampedLow.countdown, DEFAULT_SETTINGS.countdown);
  assert.equal(clampedLow.quality, '720p');

  const clampedHigh = sanitizeSettings({
    speed: 999,
    fontSize: 120,
    overlayOpacity: 2,
    overlayHeight: 99,
    countdown: 10,
  });
  assert.equal(clampedHigh.speed, SPEED_MAX);
  assert.equal(clampedHigh.fontSize, FONT_SIZE_MAX);
  assert.equal(clampedHigh.overlayOpacity, OPACITY_MAX);
  assert.equal(clampedHigh.overlayHeight, HEIGHT_MAX);
  assert.equal(clampedHigh.countdown, 10);
});

test('splitScriptParagraphs and getScriptPreview produce clean display lines', () => {
  const body = 'Primeira linha do roteiro.\n\nSegunda linha curta.\nTerceira linha.';
  assert.deepEqual(splitScriptParagraphs(body), [
    'Primeira linha do roteiro.',
    'Segunda linha curta.',
    'Terceira linha.',
  ]);
  assert.equal(getScriptPreview(''), 'Sem texto ainda…');
  assert.equal(getScriptPreview('Texto curto', 20), 'Texto curto');
  assert.equal(getScriptPreview('Um texto bastante longo para a linha de resumo', 16), 'Um texto bastant…');
});

test('formatRelativeDate formats Angolan Portuguese relative labels', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeDate(now - 20_000, now), 'Agora mesmo');
  assert.equal(formatRelativeDate(now - 10 * 60_000, now), 'Há 10 min');
  assert.equal(formatRelativeDate(now - 3 * 3600_000, now), 'Há 3 h');
  assert.equal(formatRelativeDate(now - 28 * 3600_000, now), 'Ontem');
});

test('pickSupportedVideoMimeType prefers mp4 then vp9/vp8 webm', () => {
  assert.equal(
    pickSupportedVideoMimeType((m) => m === 'video/webm;codecs=vp8,opus'),
    'video/webm;codecs=vp8,opus',
  );
  assert.equal(
    pickSupportedVideoMimeType((m) => m === 'video/mp4'),
    'video/mp4',
  );
  assert.equal(
    pickSupportedVideoMimeType((m) => m === 'video/webm;codecs=vp8' || m === 'video/webm;codecs=vp8,opus', false),
    'video/webm;codecs=vp8',
  );
  assert.equal(pickSupportedVideoMimeType(() => false), '');
  assert.equal(getVideoFileExtension('video/mp4;codecs=avc1'), 'mp4');
  assert.equal(getVideoFileExtension('video/webm;codecs=vp9'), 'webm');
});

test('getSupportedZoomLevels returns only hardware-supported zoom steps', () => {
  assert.deepEqual(getSupportedZoomLevels(undefined, undefined), []);
  assert.deepEqual(getSupportedZoomLevels(1, 1), []);
  assert.deepEqual(getSupportedZoomLevels(1, 2.2), [1, 2]);
  assert.deepEqual(getSupportedZoomLevels(1, 3), [1, 2, 3]);
  assert.deepEqual(getSupportedZoomLevels(1, 8), [1, 2, 3]);
  assert.deepEqual(getSupportedZoomLevels(0.5, 2.5), [1, 2]);
});

test('formatEstimatedReadTime formats seconds and minutes cleanly in Portuguese', () => {
  assert.equal(formatEstimatedReadTime(12), 'cerca de 12 s');
  assert.equal(formatEstimatedReadTime(60), 'cerca de 1 min');
  assert.equal(formatEstimatedReadTime(85), 'cerca de 1 min 25 s');
});
