export class InvalidQRIS extends Error {}

const utf8 = new TextEncoder();

export function crc16(input: string): string {
  let crc = 0xffff;
  for (const byte of utf8.encode(input)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    }
  }
  return (crc & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

export function parseFields(input: string, parent?: string): Map<string, string> {
  const fields = new Map<string, string>();
  let offset = 0;
  while (offset < input.length) {
    const header = input.slice(offset, offset + 4);
    if (!/^\d{4}$/.test(header)) {
      throw new InvalidQRIS(
        `Invalid TLV header at offset ${offset} in ${parent ? `tag ${parent}` : 'QRIS'}.`,
      );
    }
    const tag = header.slice(0, 2);
    const path = parent ? `${parent}.${tag}` : tag;
    if (fields.has(tag)) throw new InvalidQRIS(`Duplicate tag ${path}.`);
    const length = Number(header.slice(2));
    if (!length) throw new InvalidQRIS(`Tag ${path} has zero length.`);

    // EMV lengths count characters, not UTF-16 code units or UTF-8 bytes.
    offset += 4;
    const start = offset;
    for (let i = 0; i < length; i++) {
      const point = input.codePointAt(offset);
      if (point === undefined) throw new InvalidQRIS(`Tag ${path} is truncated.`);
      if (point >= 0xd800 && point <= 0xdfff) {
        throw new InvalidQRIS(`Tag ${path} contains an unpaired surrogate.`);
      }
      offset += point > 0xffff ? 2 : 1;
    }
    if (!parent && tag === '63' && offset !== input.length) {
      throw new InvalidQRIS('The CRC (tag 63) must be the last field.');
    }
    fields.set(tag, input.slice(start, offset));
  }
  return fields;
}

export function encodeField(tag: string, value: string): string {
  let length = 0;
  for (const _ of value) length++;
  return tag + String(length).padStart(2, '0') + value;
}
