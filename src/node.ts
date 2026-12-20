import { dirname, extname, join } from 'node:path';
import type { PrintFontOptions, VectorFont } from 'jimp';
import { convertQRIS, type ParsedQRIS, parseQRIS } from './core.js';
import type { FileOptions } from './images.js';

// String-only callers should never load the QR encoder, Jimp, or the filesystem.
export async function toBuffer(payload: string): Promise<Buffer> {
  parseQRIS(payload);
  const { default: QRCode } = await import('qrcode');
  return QRCode.toBuffer(payload, { type: 'png', scale: 8 });
}

type BitmapFont = Exclude<PrintFontOptions['font'], VectorFont>;
let fonts: Promise<[BitmapFont, BitmapFont]> | undefined;

async function render(payload: string, merchant: ParsedQRIS, templatePath: string | URL) {
  const { readFile } = await import('node:fs/promises');
  const [{ Jimp, ResizeStrategy, loadFont, measureText }, { default: QRCode }, template] =
    await Promise.all([import('jimp'), import('qrcode'), readFile(templatePath)]);
  const image = await Jimp.fromBuffer(template).catch((cause: unknown) => {
    throw new Error(`Could not decode the QRIS template at ${templatePath}.`, { cause });
  });
  const { width, height } = image;
  const { modules } = QRCode.create(payload);
  // Keep a four-module quiet zone and scale by whole pixels to preserve sharp edges.
  const margin = 4;
  const side = modules.size + 2 * margin;
  const scale = Math.floor(Math.min(width * 0.54, height * 0.42) / side);
  if (scale < 2) {
    throw new RangeError(
      `The ${width}x${height} template is too small for this QR code. Use a larger image.`,
    );
  }
  const qr = new Jimp({ width: side, height: side, color: 0xffffffff });
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (modules.get(row, col)) qr.setPixelColor(0x000000ff, col + margin, row + margin);
    }
  }
  qr.scale({ f: scale, mode: ResizeStrategy.NEAREST_NEIGHBOR });
  image.composite(qr, Math.round((width - qr.width) / 2), Math.round((height - qr.height) / 2));

  fonts ??= Promise.all([
    loadFont(new URL('../assets/font/BebasNeue/BebasNeue-Regular.ttf.fnt', import.meta.url).href),
    loadFont(new URL('../assets/font/RobotoBesar/Roboto-Regular.ttf.fnt', import.meta.url).href),
  ]);
  const [title, body] = await fonts;
  function label(font: BitmapFont, text: string, y: number, maxHeight: number, footer = false) {
    const line = new Jimp({
      width: measureText(font, text),
      height: font.common.lineHeight,
      color: 0xffffffff,
    });
    line.print({ font, text, x: 0, y: 0 });
    line.scaleToFit({ w: width * (footer ? 0.45 : 0.84), h: height * maxHeight });
    const x = footer ? width * 0.05 : (width - line.width) / 2;
    image.composite(line, Math.round(x), Math.round(height * y - line.height / 2));
  }
  label(title, merchant.merchantName, 0.166, 0.078);
  if (merchant.nmid) label(body, `NMID: ${merchant.nmid}`, 0.224, 0.031);
  if (merchant.id) label(body, merchant.id, 0.259, 0.029);
  if (merchant.nns) label(body, `Dicetak oleh: ${merchant.nns}`, 0.915, 0.021, true);
  return image;
}

export async function makeFile(qris: string, options: FileOptions): Promise<string> {
  const { payload, merchant } = convertQRIS(qris, options);
  const {
    base64,
    path,
    templatePath = new URL('../assets/template.png', import.meta.url),
  } = options;
  const extension = base64 || !path ? '.jpg' : extname(path).toLowerCase();
  if (extension !== '.png' && extension !== '.jpg' && extension !== '.jpeg') {
    throw new TypeError('The output path must end in .png, .jpg, or .jpeg.');
  }
  const image = await render(payload, merchant, templatePath);
  if (base64) return image.getBase64('image/jpeg');

  const { mkdir, writeFile } = await import('node:fs/promises');
  const destination = path || join('output', `qris-${crypto.randomUUID()}.jpg`);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(
    destination,
    await image.getBuffer(extension === '.png' ? 'image/png' : 'image/jpeg'),
  );
  return destination;
}
