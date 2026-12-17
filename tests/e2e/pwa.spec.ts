// 自我檢測頁、PWA（manifest、Service Worker、離線開啟）
import { expect, test } from '@playwright/test';
import { CHECKS } from '../../src/selftest/checks';
import { screen, watchErrors } from './helpers';

test('自我檢測頁全部通過', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await page.getByTestId('go-selftest').click();
  await screen(page, 'selftest');
  const summary = page.getByTestId('selftest-summary');
  await expect(summary).toHaveAttribute('data-result', /pass|fail/, { timeout: 90_000 });
  const failed = await page.locator('.check--fail').allInnerTexts();
  expect(failed, '未通過的項目').toEqual([]);
  await expect(summary).toHaveAttribute('data-result', 'pass');
  await expect(page.locator('.check--pass')).toHaveCount(CHECKS.length);
  expect(errors).toEqual([]);
});

test('PWA：manifest、Service Worker、離線仍可開啟並解題', async ({ page, context }) => {
  await page.goto('./');
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBeTruthy();
  const manifest = await (await page.request.get(new URL(manifestHref!, page.url()).href)).json();
  expect(manifest).toMatchObject({ name: '魔術方塊解題', display: 'standalone', start_url: '/Cube/', scope: '/Cube/' });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));

  // 等 Service Worker 啟用並完成預快取
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // 離線：重新整理仍能開啟，並可完成求解（Worker 與 3D 元件都在快取中）
  await context.setOffline(true);
  await page.reload();
  await screen(page, 'home');
  await page.getByTestId('go-edit').click();
  await page.getByTestId('random').click();
  await page.getByTestId('solve').click();
  await screen(page, 'solve');
  await expect(page.getByTestId('player').locator('twisty-player')).toBeAttached({ timeout: 30_000 });
  await context.setOffline(false);
});
