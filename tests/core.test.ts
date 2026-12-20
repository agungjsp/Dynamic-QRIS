import { describe, expect, it } from 'vitest';
import { type AmountOptions, makeString, parseQRIS, validateQRIS } from '../src/core.js';
import { crc16 } from '../src/tlv.js';
import { dynamicQRIS, staticQRIS } from './fixtures.js';

const body = staticQRIS.slice(0, -8);
const acquirer = '26610014ID.EXAMPLE.WWW01189360000000000000000210TEST0000010303UMI';
const national = '51440014ID.CO.QRIS.WWW0215ID00000000000000303UMI';
const options = { nominal: 25000 };

// Give malformed test cases a valid CRC so checksum failures cannot hide parser errors.
function signed(fields: string): string {
  const prefix = `${fields}6304`;
  return prefix + crc16(prefix);
}

function expectInvalid(input: string, error: RegExp) {
  expect(() => parseQRIS(input)).toThrow(error);
  expect(validateQRIS(input)).toEqual({ valid: false, error: expect.stringMatching(error) });
}

describe('QRIS reference vectors', () => {
  it('matches the CRC-16/CCITT-FALSE check value', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('converts the synthetic static code to the exact reference payload', () => {
    expect(makeString(staticQRIS, options)).toBe(dynamicQRIS);
    expect(makeString(staticQRIS, { nominal: '00025000' })).toBe(dynamicQRIS);
    expect(validateQRIS(dynamicQRIS)).toMatchObject({
      valid: true,
      data: { mode: 'dynamic', amount: 25000 },
    });
  });

  it('preserves all three leading zeros in the CRC', () => {
    const expected = dynamicQRIS.replace('540525000', '54047261').replace('630408BA', '63040007');
    expect(makeString(staticQRIS, { nominal: 7261 })).toBe(expected);
    expect(parseQRIS(expected).amount).toBe(7261);
  });

  it('counts Unicode characters in TLVs but computes the CRC over UTF-8 bytes', () => {
    const input = staticQRIS
      .replace('5911TOKO CONTOH', '5907Café 𠮷野')
      .replace('6304B045', '6304F317');
    const expected = dynamicQRIS
      .replace('5911TOKO CONTOH', '5907Café 𠮷野')
      .replace('630408BA', '63047A43');
    expect(parseQRIS(input).merchantName).toBe('Café 𠮷野');
    expect(makeString(input, options)).toBe(expected);
  });
});

describe('merchant data', () => {
  it('extracts nested identifiers and preserves the source fields', () => {
    const parsed = parseQRIS(staticQRIS);
    expect(parsed).toMatchObject({
      mode: 'static',
      merchantName: 'TOKO CONTOH',
      merchantCity: 'BANDUNG',
      nmid: 'ID0000000000000',
      nns: '93600000',
      id: 'A01',
    });
    expect(parsed.amount).toBeUndefined();
    expect(parsed.fields.get('26')).toBe(acquirer.slice(4));
    expect(parsed.fields.get('63')).toBe('B045');
  });

  it('uses actual tags even when unrelated values repeat the old delimiters', () => {
    const prefix = '70120102115802ID';
    const fields = body
      .replace('010211', `${prefix}010211`)
      .replace('5911TOKO CONTOH', '591360 5802ID A01')
      .replace('62070703A01', '62140103A010703T09');
    const converted = makeString(signed(fields), options);
    expect(converted.slice(0, -8)).toBe(
      fields.replace(`${prefix}010211`, `${prefix}010212`).replace('5303360', '5303360540525000'),
    );
    const parsed = parseQRIS(converted);
    expect(parsed).toMatchObject({
      merchantName: '60 5802ID A01',
      id: 'T09',
      mode: 'dynamic',
      amount: 25000,
    });
    expect(parsed.fields.get('70')).toBe('0102115802ID');
  });

  it('reads alternate account slots and does not invent missing identifiers', () => {
    const fields = body
      .replace(acquirer, '27470014ID.EXAMPLE.WWW0203A010118936123450000000000')
      .replace(national, '')
      .replace('62070703A01', '');
    const parsed = parseQRIS(signed(fields));
    expect(parsed.nns).toBe('93612345');
    expect(parsed.nmid).toBeUndefined();
    expect(parsed.id).toBeUndefined();
  });
});

describe('invalid QRIS', () => {
  it.each([null, undefined, false, 123, {}, ''])(
    'reports invalid input %j without throwing',
    (input) => {
      expect(validateQRIS(input)).toEqual({ valid: false, error: expect.stringMatching(/QRIS/) });
    },
  );

  it.each([
    body,
    `${body}6303BAD`,
    `${body}6304FFFF`,
    `${body}6304G045`,
    `${body}6304b045`,
    `${staticQRIS}7001A`,
    signed(staticQRIS),
  ])('rejects a missing, incorrect or nonterminal CRC: %s', (input) => {
    expectInvalid(input, /CRC/);
    expect(() => makeString(input, options)).toThrow(/CRC/);
  });

  it.each([
    ['000201', /00/],
    ['010211', /01/],
    [acquirer + national, /merchant account/i],
    ['52045499', /52/],
    ['5303360', /53/],
    ['5802ID', /58/],
    ['5911TOKO CONTOH', /59/],
    ['6007BANDUNG', /60/],
  ] satisfies [string, RegExp][])('requires %s', (field, error) => {
    expectInvalid(signed(body.replace(field, '')), error);
  });

  it.each([
    ['000201', '000202', /00/],
    ['000201010211', '010211000201', /00/],
    ['010211', '010213', /01/],
    ['52045499', '5204549X', /52/],
    ['5303360', '5303840', /53/],
    ['5802ID', '5802US', /58/],
    ['5911TOKO CONTOH', '5901 ', /59/],
    ['6007BANDUNG', '60161234567890123456', /60/],
    [acquirer, '26080006TEST', /26\.00/],
    [acquirer, '26070103ABC', /merchant account/i],
    [acquirer, '26100001A0001B', /Duplicate tag 26\.00/],
    ['62070703A01', '62140703A010703B02', /Duplicate tag 62\.07/],
    ['62070703A01', '62070704ABC', /62\.07/],
  ] satisfies [string, string, RegExp][])(
    'rejects replacing %s with %s',
    (field, replacement, error) => {
      expectInvalid(signed(body.replace(field, replacement)), error);
    },
  );

  it.each([
    ['A001B', /header/],
    ['700XA', /header/],
    ['7000', /zero length/],
    ['7099A', /truncated/],
    ['7001\ud800', /surrogate/],
    ['010211', /Duplicate tag 01/],
    ['5401154012', /Duplicate tag 54/],
    ['54010', /54/],
    ['54031.5', /54/],
    ['540810000001', /54/],
  ] satisfies [string, RegExp][])('rejects malformed or duplicate field %s', (field, error) => {
    expectInvalid(signed(body + field), error);
  });
});

describe('conversion restrictions', () => {
  it('refuses dynamic inputs with or without amounts, and static inputs with amounts', () => {
    expect(() => makeString(dynamicQRIS, options)).toThrow(/dynamic/);
    expect(() => makeString(signed(body.replace('010211', '010212')), options)).toThrow(/dynamic/);
    expect(() => makeString(signed(`${body}5403100`), options)).toThrow(/amount/);
  });

  it.each(['550201', '56010', '57011', '55020357011'])('refuses fee fields %s', (fee) => {
    const input = signed(body + fee);
    expectInvalid(input, /fee/);
    expect(() => makeString(input, options)).toThrow(/fee/);
  });

  it.each([{ fee: '0' }, { fee: 0 }, { taxtype: 'p' }, { taxtype: undefined }])(
    'refuses legacy options %j',
    (legacy) => {
      expect(() => makeString(staticQRIS, { ...options, ...legacy })).toThrow(/fee|taxtype/);
    },
  );

  it.each([1, '1', 10_000_000, '10000000'])('accepts the boundary amount %s', (nominal) => {
    const parsed = parseQRIS(makeString(staticQRIS, { nominal }));
    expect(parsed.amount).toBe(Number(nominal));
    expect(parsed.fields.get('54')).toBe(String(nominal));
  });

  it.each([
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    10_000_001,
    '10000001',
    '',
    '000',
    '-1',
    '+1',
    ' 1',
    '1\n',
    '1.0',
    '50.000',
    '50,000',
    '1e3',
    '0xff',
    '１２',
  ])('rejects nominal %s', (nominal) => {
    expect(() => makeString(staticQRIS, { nominal })).toThrow(/nominal/);
  });

  it.each([null, undefined, {}, { nominal: true }, { nominal: [123] }])(
    'rejects malformed JavaScript options %j',
    (invalid) => {
      expect(() => makeString(staticQRIS, invalid as unknown as AmountOptions)).toThrow(/nominal/);
    },
  );
});
