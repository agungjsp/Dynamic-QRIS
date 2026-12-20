import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { index: 'src/index.ts', browser: 'src/browser.ts', core: 'src/public-core.ts' },
  format: ['esm', 'cjs'],
  target: 'es2022',
  fixedExtension: true,
  dts: true,
});
