# QRIS Dinamis

`@agungjsp/qris-dinamis` reads Indonesian merchant-presented QRIS payloads, adds a whole-rupiah amount to a static code and renders QR images. It runs locally. It does not contact a payment provider, create a payment session or confirm a payment.

Use only merchant codes that you have permission to process. A valid checksum detects some input errors. It does not prove who owns a code or whether a payment provider accepts it. Before production use, confirm that your provider permits this workflow and test the merchant, amount and payment status in its authorized test environment.

## Install

Use Node.js 22 or later, or a modern browser with a bundler that supports the `browser` export condition.

```sh
npm install @agungjsp/qris-dinamis@2
```

## Convert a static code

Pass the decoded QR text, not an image or a URL. The example uses a fictional merchant for testing. Do not pay this code.

```js
import { makeString, parseQRIS, validateQRIS } from '@agungjsp/qris-dinamis/core';

const source = '00020101021126610014ID.EXAMPLE.WWW01189360000000000000000210TEST0000010303UMI51440014ID.CO.QRIS.WWW0215ID00000000000000303UMI5204549953033605802ID5911TOKO CONTOH6007BANDUNG61054012362070703A016304B045';
const result = validateQRIS(source);
if (!result.valid) throw new Error(result.error);

const payload = makeString(source, { nominal: 25000 });
const merchant = parseQRIS(payload);
console.log(merchant.merchantName, merchant.amount); // TOKO CONTOH 25000
```

The `/core` entry loads no image libraries. The main entry also exports these functions. Both entries support named imports and CommonJS `require`. The main entry also has a default export.

| Function | Result |
| --- | --- |
| `validateQRIS(input)` | `{ valid: true, data }` or `{ valid: false, error }` for invalid input. |
| `parseQRIS(payload)` | Merchant information and a read-only map of top-level fields. Throws on invalid input. |
| `makeString(source, { nominal })` | A dynamic payload with one transaction amount and a new CRC16 checksum. Throws on invalid input. |

`parseQRIS` returns `mode`, `merchantName`, `merchantCity` and `fields`. Depending on the payload, it also returns `amount`, `nmid`, `nns` and `id`. Use `fields.get('59')` to read the original merchant name. Keep the original static string for each new conversion. Do not pass a previous result back to `makeString`.

`nominal` accepts a positive integer or a string of digits, from 1 to 10,000,000 rupiah. Use `25000` or `'25000'`, not `'25.000'`, `'25,000'` or `'Rp25000'`. [Bank Indonesia sets the transaction limit](https://www.bi.go.id/id/publikasi/peraturan/Pages/PADG_240122.aspx). Your provider can apply additional limits.

## Render an image

Use the `payload` from the previous example for a plain QR image. Both renderers validate the input. They do not change the amount.

```js
import { toDataURL } from '@agungjsp/qris-dinamis';

const url = await toDataURL(payload); // PNG data URL in Node.js or a browser
```

In a browser, assign `url` directly to `img.src`. It already includes the `data:image/png;base64,` prefix. The browser entry also supports `await makeFile(source, { nominal: 25000, base64: true })`. It rejects file and template paths. For browser-specific TypeScript declarations, add `"customConditions": ["browser"]` to your bundler-mode `tsconfig.json`.

In Node.js, `toBuffer` returns a PNG `Buffer`. `makeFile` accepts the original static code and draws the merchant details and QR image on a template.

```js
import { toBuffer, makeFile } from '@agungjsp/qris-dinamis';

const png = await toBuffer(payload);
const path = await makeFile(source, { nominal: '25000', path: 'receipts/order.png' });
const jpegURL = await makeFile(source, { nominal: 25000, base64: true });
```

| Node.js `makeFile` option | Behavior |
| --- | --- |
| `path` | Writes a `.jpg`, `.jpeg` or `.png` file and returns its path. The default is a unique JPEG in `output/` under the working directory. Missing directories are created automatically. |
| `templatePath` | Reads a local template instead of the bundled image. Leave room for the merchant details above the QR code. Use the bundled `assets/template.png` as a layout reference. |
| `base64: true` | Returns a JPEG data URL instead of writing a file. |

Choose file paths in your application. Do not use untrusted request data as a path. Handle rejected promises for invalid payloads, unreadable templates and file errors.

## Migrate from 1.x

- Keep `makeString` and `makeFile` imports. CommonJS callers can use `const qris = require('@agungjsp/qris-dinamis')`.
- Replace incomplete example strings with valid static QRIS data. Version 2 verifies field lengths, duplicate tags and the original checksum before conversion. It rejects an existing amount and already-dynamic input.
- Remove `fee` and `taxtype`, including zero defaults. Version 2 rejects these options and QR fields 55 to 57. See [Bank Indonesia's guidance on additional charges](https://www.bi.go.id/id/publikasi/ruang-media/cerita-bi/Pages/panduan-praktis-qris.aspx).
- Read the returned file path instead of constructing one from the merchant name. Use `toDataURL` for the same plain PNG format on both platforms.
- Remove browser aliases for Node.js built-ins. Use package imports instead of importing internal files.

## Develop and release

Use the current Node.js 24 LTS patch for development. Run `npm ci`, then `npm run check` and `npm test`. Run `npm run dev` for the local example. `npm run test:package` builds the library, installs its tarball in a temporary project, exercises both module formats, checks TypeScript declarations and builds the browser example from the installation.

Install Chromium with `npx playwright install chromium --only-shell`. Run `npm run test:browser` to repeat the package test and decode the browser output at desktop and mobile sizes.

### Publish a release

After provider testing, start from a clean, up-to-date `main` branch. For a patch release, run:

```sh
tag=$(npm version patch) && git push --atomic origin main "refs/tags/$tag"
```

`npm version` updates the package and lockfile, commits them and creates an annotated tag. Git pushes `main` and that tag together. Use `minor` or `major` instead of `patch` when appropriate.

A `v` tag must match the version in `package.json`. GitHub Actions tests Node.js 22, 24 and 26, publishes to npm with provenance, then creates a GitHub Release with generated notes and a link to the package. Prerelease versions such as `v2.1.0-beta.1` use npm's `next` tag and GitHub's prerelease flag.

If a job fails, rerun the failed jobs in GitHub Actions. A full rerun skips an npm version only if the tarball matches. It preserves published GitHub Releases and stops if it finds a draft.

The [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/) must match `agungjsp/Dynamic-QRIS`, workflow `release.yml`, environment `npm`. Keep the environment restricted to trusted release tags.

## License

[MIT](LICENSE) © Rachma Azis. This package is a fork of `qris-dinamis`.
