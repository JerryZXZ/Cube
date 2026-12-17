// 防呆：不合法狀態不能解題，修正後才可解題
import { expect, test } from '@playwright/test';
import { EDGE_FACELETS } from '../../src/cube/validate';
import { paint, readNet, screen, watchErrors } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('go-edit').click();
  await screen(page, 'edit');
});

test('空白時不能解題；中心塊不能修改', async ({ page }) => {
  await expect(page.getByTestId('solve')).toBeDisabled();
  await expect(page.getByTestId('validation').locator('li[data-code="unfilled"]')).toBeVisible();
  for (const i of [4, 13, 22, 31, 40, 49]) await expect(page.locator(`.net [data-index="${i}"]`)).toBeDisabled();
});

test('數量錯誤：顯示中文說明、標紅並停用解題，改回後恢復', async ({ page }) => {
  const errors = watchErrors(page);
  await page.getByTestId('random').click();
  await expect(page.getByTestId('solve')).toBeEnabled();
  const net = await readNet(page);

  // 找一格不是黃色的非中心格，改成黃色
  const i = net.findIndex((c, k) => k % 9 !== 4 && c !== 'Y');
  const orig = net[i]!;
  await paint(page, i, 'Y');
  await expect(page.getByTestId('solve')).toBeDisabled();
  const status = page.getByTestId('validation');
  await expect(status.locator('li[data-code="color-count"]').first()).toBeVisible();
  await expect(status).toContainText('黃色有 10 格');
  await expect(page.locator('.net .sticker--error').first()).toBeVisible();

  // 點同色格會清除 → 再填回原色
  await paint(page, i, 'Y');
  await expect(page.locator(`.net [data-index="${i}"]`)).toHaveClass(/sticker--empty/);
  await paint(page, i, orig);
  await expect(page.getByTestId('solve')).toBeEnabled();
  await expect(page.locator('.net .sticker--error')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('邊塊翻轉（每色數量都對）仍會被擋下', async ({ page }) => {
  await page.getByTestId('random').click();
  await expect(page.getByTestId('solve')).toBeEnabled();
  const net = await readNet(page);
  const [a, b] = EDGE_FACELETS[1]; // 上前邊塊
  const ca = net[a]!, cb = net[b]!;
  await paint(page, a, cb);
  await paint(page, b, ca);

  await expect(page.getByTestId('solve')).toBeDisabled();
  await expect(page.getByTestId('validation').locator('li[data-code="edge-flip"]')).toBeVisible();
  await expect(page.locator('.counts .count--ok')).toHaveCount(6); // 數量全部正確

  // 翻回來就能解題
  await paint(page, a, ca);
  await paint(page, b, cb);
  await expect(page.getByTestId('solve')).toBeEnabled();
});

test('全部清除後回到空白', async ({ page }) => {
  await page.getByTestId('random').click();
  await page.getByTestId('clear-all').click();
  const net = await readNet(page);
  expect(net.filter((c) => c !== null)).toHaveLength(6);
  await expect(page.getByTestId('solve')).toBeDisabled();
});
