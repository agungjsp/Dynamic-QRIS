import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import api, { makeString, toDataURL } from '@agungjsp/qris-dinamis';
import { parseQRIS } from '@agungjsp/qris-dinamis/core';
import { dynamicQRIS, staticQRIS } from './tests/fixtures.ts';

const require = createRequire(import.meta.url);
const cjs = require('@agungjsp/qris-dinamis');
const core = require('@agungjsp/qris-dinamis/core');
assert.equal(makeString(staticQRIS, { nominal: 25000 }), dynamicQRIS);
assert.equal(parseQRIS(dynamicQRIS).amount, 25000);
assert.equal(core.parseQRIS(staticQRIS).merchantName, 'TOKO CONTOH');
assert.match(await toDataURL(dynamicQRIS), /^data:image\/png;base64,/);
for (const lib of [api, cjs]) {
  const payload = lib.makeString(staticQRIS, { nominal: '25000' });
  assert.equal(payload, dynamicQRIS);
  assert.ok(Buffer.isBuffer(await lib.toBuffer(payload)));
  const path = await lib.makeFile(staticQRIS, { nominal: 25000 });
  assert.ok((await stat(path)).size > 0);
}
