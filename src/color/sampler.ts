// 從影像（攝影機畫面或照片）取出 3×3 格的代表色
// 幾何約定（與畫面上的對位框一致）：
//   取影像正中央的正方形（邊長 = 短邊）→ 內縮 15% 為方塊框 → 切成 3×3 → 每格取中央 40% 區域
import type { RGB } from './colorspace';

export const GRID_INSET = 0.15;
export const CELL_SAMPLE = 0.4;

/** 取區域內各通道中位數（不受反光亮點、黑色格線影響） */
function medianRGB(data: Uint8ClampedArray): RGB {
  const n = data.length / 4;
  const r = new Array<number>(n), g = new Array<number>(n), b = new Array<number>(n);
  for (let k = 0; k < n; k++) { r[k] = data[k * 4]; g[k] = data[k * 4 + 1]; b[k] = data[k * 4 + 2]; }
  const med = (a: number[]) => { a.sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
  return [med(r), med(g), med(b)];
}

export function sampleFace(source: CanvasImageSource, width: number, height: number, canvas?: HTMLCanvasElement): RGB[] {
  const side = Math.min(width, height);
  const sx = (width - side) / 2, sy = (height - side) / 2;
  const size = 300; // 縮到固定大小取樣即可，也讓手機上計算更快
  const cv = canvas ?? document.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);

  const grid = size * (1 - GRID_INSET * 2);
  const g0 = size * GRID_INSET;
  const cell = grid / 3;
  const s = cell * CELL_SAMPLE;
  const out: RGB[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x = Math.round(g0 + col * cell + (cell - s) / 2);
      const y = Math.round(g0 + row * cell + (cell - s) / 2);
      out.push(medianRGB(ctx.getImageData(x, y, Math.round(s), Math.round(s)).data));
    }
  }
  return out;
}
