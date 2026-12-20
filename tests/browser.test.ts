import { describe, expect, it } from 'vitest';
import { makeFile, toDataURL } from '../src/browser.js';
import { staticQRIS } from './fixtures.js';

describe('browser API', () => {
  it('rejects file options instead of silently ignoring them', async () => {
    for (const options of [
      { nominal: 1 },
      { nominal: 1, base64: false },
      { nominal: 1, base64: true, path: 'test.png' },
      { nominal: 1, base64: true, templatePath: 'template.png' },
    ]) {
      await expect(Reflect.apply(makeFile, undefined, [staticQRIS, options])).rejects.toThrow(
        /Browsers/,
      );
    }
  });
  it('refuses to render a damaged payload', async () => {
    await expect(toDataURL(`${staticQRIS.slice(0, -1)}0`)).rejects.toThrow(/CRC|checksum/i);
  });
});
