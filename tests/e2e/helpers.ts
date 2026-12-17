// E2E 共用工具：產生方塊照片、讀取展開圖、收集頁面錯誤
import { expect, type Page } from '@playwright/test';
import type { Color } from '../../src/cube/model';

/** 模擬手機照片時使用的貼紙顏色（刻意與 App 的參考色不同，貼近實拍） */
export const PHOTO_RGB: Record<Color, [number, number, number]> = {
  W: [226, 230, 236],
  Y: [236, 214, 40],
  R: [183, 28, 38],
  O: [244, 104, 26],
  B: [24, 76, 182],
  G: [22, 150, 84],
};

export interface PhotoOptions {
  width?: number;
  height?: number;
  /** 整體亮度 */
  gain?: number;
  /** 色溫（RGB 各通道倍率） */
  tint?: [number, number, number];
  /** 每個像素的雜訊幅度 */
  noise?: number;
  /** 方塊偏離畫面中心（占短邊比例），模擬手持不準 */
  offset?: [number, number];
  seed?: number;
}

/**
 * 在瀏覽器畫出一張「拍到方塊某一面」的照片並回傳 JPEG。
 * 幾何與 App 取樣一致：畫面中央正方形 → 內縮 15% 為方塊範圍 → 3×3 貼紙（含黑色框線、反光、雜訊）
 */
export async function drawFacePhoto(page: Page, face: Color[], opts: PhotoOptions = {}): Promise<Buffer> {
  const rgbs = face.map((c) => PHOTO_RGB[c]);
  const dataUrl = await page.evaluate(
    ({ rgbs, o }) => {
      const W = o.width ?? 900, H = o.height ?? 1200;
      const gain = o.gain ?? 1, tint = o.tint ?? [1, 1, 1], noise = o.noise ?? 18;
      let seed = o.seed ?? 1;
      const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d')!;
      // 背景：桌面
      ctx.fillStyle = '#6b5a48';
      ctx.fillRect(0, 0, W, H);
      const side = Math.min(W, H);
      const cube = side * 0.7;
      const x0 = (W - cube) / 2 + (o.offset?.[0] ?? 0) * side;
      const y0 = (H - cube) / 2 + (o.offset?.[1] ?? 0) * side;
      ctx.fillStyle = '#111';
      ctx.fillRect(x0 - side * 0.01, y0 - side * 0.01, cube + side * 0.02, cube + side * 0.02);
      const cell = cube / 3, gap = cell * 0.08;
      rgbs.forEach(([r, g, b], k) => {
        const cx = x0 + (k % 3) * cell + gap, cy = y0 + Math.floor(k / 3) * cell + gap;
        const s = cell - gap * 2;
        const f = (v: number, i: number) => Math.round(Math.max(0, Math.min(255, v * gain * tint[i])));
        const grad = ctx.createLinearGradient(cx, cy, cx + s, cy + s); // 光線不均
        grad.addColorStop(0, `rgb(${f(r * 1.05, 0)},${f(g * 1.05, 1)},${f(b * 1.05, 2)})`);
        grad.addColorStop(1, `rgb(${f(r * 0.92, 0)},${f(g * 0.92, 1)},${f(b * 0.92, 2)})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(cx, cy, s, s, s * 0.12);
        ctx.fill();
        // 小塊反光
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(cx + s * 0.12, cy + s * 0.12, s * 0.08, s * 0.08);
      });
      // 感光雜訊
      const img = ctx.getImageData(0, 0, W, H);
      for (let p = 0; p < img.data.length; p += 4) {
        for (let i = 0; i < 3; i++) img.data[p + i] += (rand() - 0.5) * 2 * noise;
      }
      ctx.putImageData(img, 0, 0);
      return cv.toDataURL('image/jpeg', 0.9);
    },
    { rgbs, o: opts },
  );
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

/** 讀取畫面上展開圖 54 格的顏色（Kociemba 順序），未填為 null */
export async function readNet(page: Page, scope = '.net'): Promise<(Color | null)[]> {
  const net = page.locator(scope).first();
  await expect(net).toBeVisible();
  return net.locator('[data-index]').evaluateAll((els) =>
    els
      .sort((a, b) => Number((a as HTMLElement).dataset.index) - Number((b as HTMLElement).dataset.index))
      .map((el) => {
        const m = [...el.classList].map((c) => /^sticker--([WYROBG])$/.exec(c)).find(Boolean);
        return m ? (m[1] as Color) : null;
      }),
  );
}

/** 收集頁面未捕捉的例外與 console.error，測試結束時應為空 */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  return errors;
}

/** 在編輯畫面把第 index 格塗成 color（先選色再點格） */
export async function paint(page: Page, index: number, color: Color) {
  await page.locator(`.palette [data-color="${color}"]`).click();
  await page.locator(`.net [data-index="${index}"]`).click();
}

export async function screen(page: Page, name: string) {
  await expect(page.locator('#app')).toHaveAttribute('data-screen', name);
}
