// 假攝影機：開啟相機 → 拍一面 → 取樣顏色與畫面上的貼紙一致
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { classifyCenters } from '../../src/color/classify';
import { deltaE, rgbToLab, type RGB } from '../../src/color/colorspace';
import { CAMERA_FACE, CAMERA_Y4M } from './camera-fixture';
import { PHOTO_RGB, screen, watchErrors } from './helpers';

const y4m = join(dirname(fileURLToPath(import.meta.url)), CAMERA_Y4M);

test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${y4m}`,
    ],
  },
});

test('假攝影機拍攝：每格取色接近真實顏色、位置正確', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await page.getByTestId('go-scan').click();
  await screen(page, 'scan');

  await expect(page.locator('.camera__msg')).toHaveText('對準白框後按「拍這一面」');
  await expect(page.getByTestId('capture')).toBeEnabled();
  await page.getByTestId('capture').click();

  await expect(page.getByTestId('scan-title')).toContainText('第 2/6 面');
  await page.getByTestId('scan-back').click();
  const swatches = page.getByTestId('scan-preview').locator('span');
  await expect(swatches).toHaveCount(9);
  const got: RGB[] = (await swatches.evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor)))
    .map((s) => s.match(/\d+/g)!.slice(0, 3).map(Number) as RGB);

  got.forEach((rgb, k) => {
    const d = deltaE(rgbToLab(rgb), rgbToLab(PHOTO_RGB[CAMERA_FACE[k]]));
    expect(d, `第 ${k + 1} 格 rgb(${rgb}) 與預期 ${CAMERA_FACE[k]} 色差 ${d.toFixed(1)}`).toBeLessThan(12);
  });
  // 9 格中有 6 種不同顏色：以參考色指派也要對得上（確認 3×3 順序沒有轉向或鏡像）
  const six = [0, 1, 2, 3, 4, 5].map((k) => got[k]);
  expect(classifyCenters(six)).toEqual(CAMERA_FACE.slice(0, 6));

  // 離開掃描畫面時要關閉相機
  await page.getByRole('button', { name: '← 首頁' }).click();
  await screen(page, 'home');
  expect(errors).toEqual([]);
});
