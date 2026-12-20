import { crc16, encodeField, InvalidQRIS, parseFields } from './tlv.js';

export interface AmountOptions {
  nominal: string | number;
}

export interface ParsedQRIS {
  merchantName: string;
  merchantCity: string;
  nmid?: string;
  nns?: string;
  id?: string;
  mode: 'static' | 'dynamic';
  amount?: number;
  fields: ReadonlyMap<string, string>;
}

function rupiah(value: unknown, label: string): number {
  const amount = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (
    typeof amount !== 'number' ||
    !Number.isInteger(amount) ||
    amount < 1 ||
    amount > 10_000_000
  ) {
    throw new InvalidQRIS(`${label} must be a whole number from 1 to 10,000,000 rupiah.`);
  }
  return amount;
}

function readMerchant(merchant: ParsedQRIS): void {
  let hasAccount = false;
  for (const [tag, value] of merchant.fields) {
    if (tag < '26' || tag > '51') continue;
    const account = parseFields(value, tag);
    const scheme = account.get('00');
    if (!scheme?.trim() || account.size < 2) {
      throw new InvalidQRIS(`Merchant account ${tag} needs a scheme (00) and account data.`);
    }
    hasAccount = true;
    if (scheme === 'ID.CO.QRIS.WWW') {
      const nmid = account.get('02');
      if (nmid) merchant.nmid = nmid;
    } else {
      const pan = account.get('01');
      if (pan && /^\d{18}$/.test(pan)) merchant.nns ??= pan.slice(0, 8);
    }
  }
  if (!hasAccount) throw new InvalidQRIS('Missing merchant account (tags 26 to 51).');

  const additional = merchant.fields.get('62');
  if (additional) {
    const terminal = parseFields(additional, '62').get('07');
    if (terminal) merchant.id = terminal;
  }
}

function readQRIS(input: unknown): ParsedQRIS {
  if (typeof input !== 'string' || !input) {
    throw new InvalidQRIS('QRIS must be a nonempty string.');
  }
  const fields = parseFields(input);
  const crc = fields.get('63');
  if (!crc || !/^[0-9A-F]{4}$/.test(crc)) {
    throw new InvalidQRIS('The CRC (tag 63) must contain four uppercase hexadecimal digits.');
  }
  if (crc !== crc16(input.slice(0, -4))) throw new InvalidQRIS('QRIS CRC mismatch.');
  if (!input.startsWith('000201'))
    throw new InvalidQRIS('QRIS must start with format 01 (tag 00).');
  const method = fields.get('01');
  if (method !== '11' && method !== '12')
    throw new InvalidQRIS('Tag 01 must be 11 (static) or 12 (dynamic).');
  if (!/^\d{4}$/.test(fields.get('52') ?? ''))
    throw new InvalidQRIS('Merchant category (tag 52) must contain four digits.');
  if (fields.get('53') !== '360') throw new InvalidQRIS('QRIS currency (tag 53) must be 360.');
  if (fields.has('55') || fields.has('56') || fields.has('57')) {
    throw new InvalidQRIS('QRIS fee tags 55, 56 and 57 are not supported.');
  }
  if (fields.get('58') !== 'ID') throw new InvalidQRIS('QRIS country (tag 58) must be ID.');
  const merchantName = fields.get('59');
  const merchantCity = fields.get('60');
  if (!merchantName?.trim() || !/^.{1,25}$/u.test(merchantName)) {
    throw new InvalidQRIS('Merchant name (tag 59) must contain 1 to 25 characters.');
  }
  if (!merchantCity?.trim() || !/^.{1,15}$/u.test(merchantCity)) {
    throw new InvalidQRIS('Merchant city (tag 60) must contain 1 to 15 characters.');
  }
  const merchant: ParsedQRIS = {
    merchantName,
    merchantCity,
    mode: method === '11' ? 'static' : 'dynamic',
    fields,
  };
  const amount = fields.get('54');
  if (amount !== undefined) merchant.amount = rupiah(amount, 'Amount (tag 54)');
  readMerchant(merchant);
  return merchant;
}

export function parseQRIS(input: string): ParsedQRIS {
  return readQRIS(input);
}

export function validateQRIS(
  input: unknown,
): { valid: true; data: ParsedQRIS } | { valid: false; error: string } {
  try {
    return { valid: true, data: readQRIS(input) };
  } catch (error) {
    if (!(error instanceof InvalidQRIS)) throw error;
    return { valid: false, error: error.message };
  }
}

export function convertQRIS(
  qris: string,
  options: AmountOptions,
): { payload: string; merchant: ParsedQRIS } {
  if (!options || typeof options !== 'object')
    throw new TypeError('Provide a nominal amount in the options object.');
  if ('fee' in options || 'taxtype' in options)
    throw new TypeError('Remove the unsupported fee and taxtype options.');
  const nominal = rupiah(options.nominal, 'nominal');
  const merchant = parseQRIS(qris);
  if (merchant.mode === 'dynamic')
    throw new InvalidQRIS('Cannot convert a QRIS that is already dynamic.');
  if (merchant.amount !== undefined)
    throw new InvalidQRIS('QRIS already contains an amount (tag 54).');

  let body = '';
  for (const [tag, value] of merchant.fields) {
    if (tag === '63') break;
    body += encodeField(tag, tag === '01' ? '12' : value);
    if (tag === '53') body += encodeField('54', String(nominal));
  }
  body += '6304';
  return { payload: body + crc16(body), merchant };
}

export function makeString(qris: string, options: AmountOptions): string {
  return convertQRIS(qris, options).payload;
}
