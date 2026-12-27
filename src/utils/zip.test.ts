import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStoredZip, crc32 } from './zip';

test('crc32 matches standard IEEE test vector', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(bytes), 0xcbf43926);
});

test('buildStoredZip produces valid ZIP headers and entry count', () => {
  const a = new TextEncoder().encode('video-one-data');
  const b = new TextEncoder().encode('video-two-data-longer');
  const zip = buildStoredZip([
    { name: 'video-1.webm', data: a },
    { name: 'video-2.webm', data: b },
  ]);
  const view = new DataView(zip.buffer);
  // Local file header signature at byte 0
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // End of central directory signature at last 22 bytes
  assert.equal(view.getUint32(zip.length - 22, true), 0x06054b50);
  // Total entries count in end record
  assert.equal(view.getUint16(zip.length - 12, true), 2);
  assert.equal(view.getUint16(zip.length - 14, true), 2);
});
