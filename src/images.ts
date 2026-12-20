import { type AmountOptions, parseQRIS } from './core.js';

export interface FileOptions extends AmountOptions {
  base64?: boolean;
  path?: string;
  templatePath?: string;
}

export async function toDataURL(payload: string): Promise<string> {
  parseQRIS(payload);
  return pngDataURL(payload);
}

export async function pngDataURL(payload: string): Promise<string> {
  // Load the platform encoder only for image requests, never for string conversion.
  const { default: qr } = await import('qrcode');
  return qr.toDataURL(payload, { type: 'image/png', scale: 8 });
}
