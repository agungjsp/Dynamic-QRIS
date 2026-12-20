import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { type Bitmap, Jimp } from 'jimp';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { expect, it, onTestFinished } from 'vitest';
import { makeString } from '../src/core.js';
import { makeFile, toBuffer } from '../src/node.js';
import { staticQRIS } from './fixtures.js';

const nominal = 50000;
const dynamic = makeString(staticQRIS, { nominal });

async function temporaryDirectory() {
  const directory = await mkdtemp(join(tmpdir(), 'qris-'));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

function decode({ data, width, height }: Bitmap) {
  const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
  return jsQR(pixels, width, height, { inversionAttempts: 'dontInvert' })?.data;
}

async function customTemplate(directory: string, width = 540, height = 720) {
  const templatePath = join(directory, 'custom template.png');
  await new Jimp({ width, height, color: 0xeeeeddff }).write(templatePath);
  return templatePath;
}

it.each([
  { mode: 'static', payload: staticQRIS },
  { mode: 'dynamic', payload: dynamic },
])('encodes the unmodified $mode payload in a PNG buffer', async ({ payload }) => {
  const image = await toBuffer(payload);
  expect(Buffer.isBuffer(image)).toBe(true);
  expect(decode(PNG.sync.read(image))).toBe(payload);
});

it('writes a scannable JPEG under output with a unique name independent of the merchant', async () => {
  const first = await makeFile(staticQRIS, { nominal });
  onTestFinished(() => rm(first));
  const templatePath = await customTemplate(await temporaryDirectory());
  const second = await makeFile(staticQRIS, { nominal, templatePath });
  onTestFinished(() => rm(second));
  expect(first).not.toBe(second);
  for (const path of [first, second]) {
    expect(dirname(path)).toBe('output');
    expect(basename(path)).toMatch(/^[a-z0-9-]+\.jpg$/i);
  }
  const image = await Jimp.read(first);
  expect(image.mime).toBe('image/jpeg');
  expect(decode(image.bitmap)).toBe(dynamic);
});

it('fits text and a scannable QR to a local template and creates nested PNG directories', async () => {
  const directory = await temporaryDirectory();
  const templatePath = await customTemplate(directory);
  const path = join(directory, 'nested', 'payments', 'code.png');
  expect(await makeFile(staticQRIS, { nominal, path, templatePath })).toBe(path);
  const image = PNG.sync.read(await readFile(path));
  expect([image.width, image.height]).toEqual([540, 720]);
  expect(image.data.readUInt32BE(0)).toBe(0xeeeeddff);
  const header = image.data.subarray(0, image.width * 4 * Math.floor(image.height / 4));
  expect(header.some((channel) => channel < 50)).toBe(true);
  expect(decode(image)).toBe(dynamic);
});

it.each(['jpg', 'jpeg'])('writes JPEG data for a custom .%s path', async (extension) => {
  const directory = await temporaryDirectory();
  const templatePath = await customTemplate(directory);
  const path = join(directory, `invoice.${extension}`);
  const saved = await makeFile(staticQRIS, { nominal: String(nominal), path, templatePath });
  expect(saved).toBe(path);
  const image = await Jimp.read(saved);
  expect(image.mime).toBe('image/jpeg');
  expect(decode(image.bitmap)).toBe(dynamic);
});

it('returns a JPEG data URL without creating a file or directory in base64 mode', async () => {
  const directory = await temporaryDirectory();
  const templatePath = await customTemplate(directory, 720, 540);
  const path = join(directory, 'unused', 'code.png');
  const url = await makeFile(staticQRIS, { nominal, templatePath, base64: true, path });
  const prefix = 'data:image/jpeg;base64,';
  expect(url.startsWith(prefix)).toBe(true);
  const image = await Jimp.fromBuffer(Buffer.from(url.slice(prefix.length), 'base64'));
  expect(image.mime).toBe('image/jpeg');
  expect(decode(image.bitmap)).toBe(dynamic);
  expect(await readdir(directory)).toEqual([basename(templatePath)]);
});

it('rejects a bad checksum before reading a template or returning image bytes', async () => {
  const invalid = staticQRIS.slice(0, -1) + (staticQRIS.endsWith('0') ? '1' : '0');
  await expect(toBuffer(invalid)).rejects.toThrow(/CRC/i);
  await expect(makeFile(invalid, { nominal, templatePath: 'missing.png' })).rejects.toThrow(/CRC/i);
});

it('rejects an unsupported output extension before creating directories', async () => {
  const directory = await temporaryDirectory();
  const path = join(directory, 'unused', 'code.pdf');
  await expect(makeFile(staticQRIS, { nominal, path })).rejects.toThrow(/\.png/);
  expect(await readdir(directory)).toEqual([]);
});

it('preserves the filesystem error for a missing local template', async () => {
  const templatePath = join(await temporaryDirectory(), 'missing.png');
  await expect(makeFile(staticQRIS, { nominal, templatePath })).rejects.toMatchObject({
    code: 'ENOENT',
    path: templatePath,
  });
});

it('reports the cause of a template decoding failure', async () => {
  const templatePath = join(await temporaryDirectory(), 'invalid.png');
  await writeFile(templatePath, 'not an image');
  await expect(makeFile(staticQRIS, { nominal, templatePath })).rejects.toMatchObject({
    message: expect.stringContaining(templatePath),
    cause: expect.any(Error),
  });
});

it('rejects a template too small to keep the QR modules distinct', async () => {
  const templatePath = await customTemplate(await temporaryDirectory(), 64, 64);
  await expect(makeFile(staticQRIS, { nominal, templatePath })).rejects.toThrow(/too small/i);
});
