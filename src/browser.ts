import { pngDataURL, toDataURL } from './images.js';
import { type AmountOptions, makeString, parseQRIS, validateQRIS } from './public-core.js';

export * from './public-core.js';
export { toDataURL };
export interface FileOptions extends AmountOptions {
  base64: true;
}

export async function makeFile(qris: string, options: FileOptions): Promise<string> {
  if (options?.base64 !== true || 'path' in options || 'templatePath' in options) {
    throw new Error('Browsers only support base64: true without a path or templatePath.');
  }
  return pngDataURL(makeString(qris, options));
}

export default { parseQRIS, validateQRIS, makeString, makeFile, toDataURL };
