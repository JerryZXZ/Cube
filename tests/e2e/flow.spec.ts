// 完整流程：上傳 6 面照片 → 辨色 → 編輯確認 → 解題 → 逐步播放 → 重置
import { expect, test } from '@playwright/test';
import { STANDARD_CENTERS, type Color, type Face } from '../../src/cube/model';
import { drawFacePhoto, readNet, screen, watchErrors, type PhotoOptions } from './helpers';

// 打亂：R U2 F' L D B2 R' U F2 D' L2 B U' R2（Kociemba 面代號，URFDLB 順序）
const SCRAMBLED = 'FBUFUUDDBDFBDRRFUBLLRUFBRDRDFURDBULDLLFBLRRDFLRUFBLLUB';
const FACE_ORDER = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
const truth: Color[] = [...SCRAMBLED].map((f) => STANDARD_CENTERS[f as Face]);
const faceColors = (f: Face) => truth.slice(FACE_ORDER.indexOf(f) * 9, FACE_ORDER.indexOf(f) * 9 + 9);

/** App 的拍攝順序 */
const SCAN_ORDER: Face[] = ['F', 'R', 'B', 'L', 'U', 'D'];

/** 每一面用不同的光線與手持偏移，模擬真實拍攝 */
const SHOTS: PhotoOptions[] = [
  { gain: 1, seed: 1 },
  { gain: 0.75, seed: 2, offset: [0.02, -0.015] },
  { gain: 0.95, tint: [1.06, 0.97, 0.8], seed: 3 }, // 黃色燈光
  { gain: 0.9, tint: [0.92, 0.98, 1.08], seed: 4, offset: [-0.02, 0.02] }, // 偏藍日光
  { gain: 1.05, seed: 5, noise: 28 },
  { gain: 0.85, seed: 6, width: 1200, height: 900 }, // 橫拍
];

test('拍照辨色 → 解題 → 逐步播放 → 重置', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await screen(page, 'home');

  // 1. 掃描：本測試不給相機，使用「改用照片」備援
  await page.getByTestId('go-scan').click();
  await screen(page, 'scan');
  await expect(page.locator('.camera__msg')).toContainText('改用照片');

  for (const [i, face] of SCAN_ORDER.entries()) {
    await expect(page.getByTestId('scan-title')).toContainText(`第 ${i + 1}/6 面`);
    const jpg = await drawFacePhoto(page, faceColors(face), SHOTS[i]);
    await page.getByTestId('upload').setInputFiles({ name: `${face}.jpg`, mimeType: 'image/jpeg', buffer: jpg });
    if (i === 0) {
      // 重拍上一面：回到第 1 面再拍一次，結果應覆蓋
      await expect(page.getByTestId('scan-title')).toContainText('第 2/6 面');
      await page.getByTestId('scan-back').click();
      await expect(page.getByTestId('scan-title')).toContainText('第 1/6 面');
      await expect(page.getByTestId('scan-preview').locator('span')).toHaveCount(9);
      await page.getByTestId('upload').setInputFiles({ name: 'F2.jpg', mimeType: 'image/jpeg', buffer: jpg });
    }
  }

  // 2. 辨識結果應完全等於真實狀態，且通過防呆
  await screen(page, 'edit');
  expect(await readNet(page)).toEqual(truth);
  await expect(page.getByTestId('validation')).toContainText('顏色檢查通過');
  await expect(page.getByTestId('solve')).toBeEnabled();

  // 3. 解題
  await page.getByTestId('solve').click();
  await screen(page, 'solve');
  const counter = page.getByTestId('step-counter');
  await expect(counter).toHaveText(/^第 0 \/ \d+ 步（初始狀態）$/);
  const N = Number(/\/ (\d+)/.exec((await counter.textContent())!)![1]);
  expect(N).toBeGreaterThan(0);
  expect(N).toBeLessThanOrEqual(22);
  const moves = await page.locator('ol.moves button').allTextContents();
  expect(moves).toHaveLength(N);

  // 3D 元件載入
  await expect(page.getByTestId('player').locator('twisty-player')).toBeAttached({ timeout: 30_000 });

  // 4. 第 0 步：初始狀態，展開圖＝辨識出的方塊，尚未有任何步驟被標示
  await expect(page.getByTestId('current-move')).toHaveText('起點');
  await expect(page.getByTestId('prev')).toBeDisabled();
  await expect(page.getByTestId('replay')).toBeDisabled();
  await expect(page.getByTestId('done')).toBeHidden();
  await expect(page.locator('ol.moves li.now')).toHaveCount(0);
  expect(await readNet(page, '[data-testid="step-net"] .net')).toEqual(truth);

  // 逐步播放：第 k 步顯示 moves[k-1] 的記號、中文說明、清單標示一致
  for (let k = 1; k <= N; k++) {
    await page.getByTestId('next').click();
    await expect(counter).toHaveText(`第 ${k} / ${N} 步${k === N ? '（已完成）' : ''}`);
    await expect(page.getByTestId('current-move')).toHaveText(moves[k - 1]);
    await expect(page.getByTestId('current-desc')).toHaveText(/^[上下前後左右]面 (順時針 90°|逆時針 90°|轉 180°)$/);
    await expect(page.locator('ol.moves li.now button')).toHaveText(moves[k - 1]);
    await expect(page.getByTestId('done')).toBeVisible({ visible: k === N });
  }
  await expect(page.getByTestId('done')).toBeVisible();
  await expect(page.getByTestId('next')).toBeDisabled();

  // 最後的展開圖必須是復原狀態
  const solved = FACE_ORDER.flatMap((f) => new Array<Color>(9).fill(STANDARD_CENTERS[f]));
  expect(await readNet(page, '[data-testid="step-net"] .net')).toEqual(solved);

  // 上一步、點清單跳步
  await page.getByTestId('prev').click();
  await expect(counter).toHaveText(`第 ${N - 1} / ${N} 步`);
  await expect(page.getByTestId('done')).toBeHidden();
  await page.locator('ol.moves button').first().click();
  await expect(counter).toHaveText(`第 1 / ${N} 步`);

  // 自動播放會前進，暫停後停止
  await page.getByTestId('auto').click();
  await expect(page.getByTestId('auto')).toHaveText('⏸ 暫停');
  await expect(counter).toHaveText(`第 3 / ${N} 步`, { timeout: 10_000 });
  await page.getByTestId('auto').click();
  await expect(page.getByTestId('auto')).toHaveText('▶ 自動');
  const paused = await counter.textContent();
  await page.waitForTimeout(2000);
  await expect(counter).toHaveText(paused!);

  // 5. 重置：回首頁，狀態清空
  await page.getByTestId('reset').click();
  await screen(page, 'home');
  await page.getByTestId('go-edit').click();
  await screen(page, 'edit');
  const after = await readNet(page);
  after.forEach((c, i) => expect(c).toBe(i % 9 === 4 ? STANDARD_CENTERS[FACE_ORDER[Math.floor(i / 9)]] : null));
  await expect(page.getByTestId('solve')).toBeDisabled();

  expect(errors).toEqual([]);
});
