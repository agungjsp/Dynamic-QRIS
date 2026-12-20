import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';

const cwd = await mkdtemp(join(tmpdir(), 'qris-consumer-'));
const options = { cwd, stdio: 'inherit' };
try {
  const [pack] = JSON.parse(
    execFileSync('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', cwd], {
      encoding: 'utf8',
    }),
  );
  for (const { path } of pack.files) {
    assert.match(
      path,
      /^(?:LICENSE|README\.md|CHANGELOG\.md|package\.json|dist\/[\w.-]+\.[cm][jt]s|assets\/(?:template\.png|font\/[\w/-]+\.ttf(?:\.fnt|_\d\.png)))$/,
    );
  }
  await writeFile(join(cwd, 'package.json'), '{"private":true,"type":"module"}');
  execFileSync(
    'npm',
    [
      'install',
      '--no-audit',
      '--no-fund',
      '--prefer-offline',
      '--ignore-scripts',
      `./${pack.filename}`,
      '@types/node@22',
    ],
    options,
  );
  await mkdir(join(cwd, 'tests'));
  await copyFile('tests/fixtures.ts', join(cwd, 'tests/fixtures.ts'));
  await copyFile('tests/consumer.mjs', join(cwd, 'consumer.mjs'));
  execFileSync(process.execPath, ['consumer.mjs'], options);

  const pkg = '@agungjsp/qris-dinamis';
  const types = `
    import api, { makeString, type AmountOptions } from '${pkg}';
    import { parseQRIS, type ParsedQRIS } from '${pkg}/core';
    const options: AmountOptions = {nominal: 25000};
    declare const input: string;
    const code: string = makeString(input, options);
    const info: ParsedQRIS = parseQRIS(code);
    const image: Promise<Buffer> = api.toBuffer(code);
    // @ts-expect-error v2 does not accept fee options.
    makeString(code, { nominal: 1, fee: '50' });`;
  for (const file of ['app.mts', 'app.cts']) await writeFile(join(cwd, file), types);
  execFileSync(
    resolve('node_modules/.bin/tsc'),
    ['--module', 'nodenext', '--types', 'node', '--strict', '--noEmit', 'app.mts', 'app.cts'],
    options,
  );
  await writeFile(
    join(cwd, 'browser.mts'),
    `
    import { makeFile, toDataURL } from '${pkg}';
    declare const input: string;
    const image: Promise<string> = toDataURL(input);
    // @ts-expect-error browsers cannot write files.
    makeFile(input, { nominal: 1, path: 'test.jpg' });`,
  );
  execFileSync(
    resolve('node_modules/.bin/tsc'),
    [
      '--module',
      'esnext',
      '--moduleResolution',
      'bundler',
      '--customConditions',
      'browser',
      '--strict',
      '--noEmit',
      'browser.mts',
    ],
    options,
  );
  await copyFile('index.html', join(cwd, 'index.html'));
  await build({
    root: cwd,
    configFile: false,
    build: { outDir: resolve('demo-dist'), emptyOutDir: true },
  });
} finally {
  await rm(cwd, { recursive: true, force: true });
}
