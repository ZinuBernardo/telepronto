import assert from 'node:assert/strict';
import test from 'node:test';
import { arrayBufferToBase64, normalizeVideoMimeType } from './nativeMedia';

test('normalizeVideoMimeType strips codecs and falls back to video/mp4', () => {
  assert.equal(normalizeVideoMimeType('video/mp4;codecs=avc1,mp4a.40.2'), 'video/mp4');
  assert.equal(normalizeVideoMimeType('video/webm;codecs=vp9,opus'), 'video/webm');
  assert.equal(normalizeVideoMimeType('VIDEO/MP4'), 'video/mp4');
  assert.equal(normalizeVideoMimeType(''), 'video/mp4');
  assert.equal(normalizeVideoMimeType(undefined), 'video/mp4');
  assert.equal(normalizeVideoMimeType(null), 'video/mp4');
});

test('arrayBufferToBase64 encodes large binary chunks correctly', () => {
  const bytes = Uint8Array.from({ length: 90000 }, (_, i) => (i * 31 + 7) % 256);
  const encoded = arrayBufferToBase64(bytes.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  assert.equal(encoded, btoa(binary));
  assert.equal(atob(encoded).length, bytes.length);
});
