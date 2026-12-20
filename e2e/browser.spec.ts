import { expect, test } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { dynamicQRIS } from '../tests/fixtures.js';

test('generates a decodable PNG and clears stale results on invalid input', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  await page.goto('/');
  const amount = page.getByLabel('Amount in rupiah');
  const button = page.getByRole('button', { name: 'Generate QR code' });
  const status = page.getByRole('status');
  const image = page.getByRole('img');
  await page.keyboard.press('Tab');
  await expect(amount).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Test amount: Rp25.000');
  await expect(image).toBeVisible();
  const src = await image.getAttribute('src');
  expect(src).toMatch(/^data:image\/png;base64,/);
  const png = PNG.sync.read(Buffer.from(src?.split(',')[1] ?? '', 'base64'));
  expect(jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data).toBe(dynamicQRIS);
  await page.screenshot({ path: info.outputPath('preview.png') });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect(await fits()).toBe(true);
  for (const value of ['', '0', '25.000', '10000001']) {
    await amount.fill(value);
    await button.click();
    await expect(status).toContainText(/nominal|rupiah|amount/i);
    await expect(page.locator('img')).not.toHaveAttribute('src');
    await expect(amount).toBeFocused();
    expect(await fits()).toBe(true);
  }
  await amount.fill('1');
  await amount.press('Enter');
  await expect(status).toHaveText('Test amount: Rp1');
  await expect(image).toBeVisible();
  expect(errors).toEqual([]);
});
