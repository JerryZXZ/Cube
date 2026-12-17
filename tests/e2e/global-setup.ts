// 產生假攝影機用的 Y4M 影片（Chrome --use-file-for-fake-video-capture）
// 畫面：640×480，正中央一面方塊（顏色見 CAMERA_FACE），幾何與 App 取樣框一致
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAMERA_FACE, CAMERA_Y4M } from './camera-fixture';
import { PHOTO_RGB } from './helpers';

export default function globalSetup() {
  const W = 640, H = 480, FRAMES = 2;
  const rgb = new Uint8Array(W * H * 3);
  const put = (x: number, y: number, c: readonly number[]) => rgb.set(c, (y * W + x) * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, [100, 88, 72]);

  const side = Math.min(W, H), cube = side * 0.7;
  const x0 = (W - cube) / 2, y0 = (H - cube) / 2, cell = cube / 3, gap = cell * 0.08;
  for (let y = Math.floor(y0); y < y0 + cube; y++) for (let x = Math.floor(x0); x < x0 + cube; x++) put(x, y, [15, 15, 15]);
  CAMERA_FACE.forEach((c, k) => {
    const cx = x0 + (k % 3) * cell + gap, cy = y0 + Math.floor(k / 3) * cell + gap, s = cell - gap * 2;
    for (let y = Math.ceil(cy); y < cy + s; y++) for (let x = Math.ceil(cx); x < cx + s; x++) put(x, y, PHOTO_RGB[c]);
  });

  // RGB → YUV 4:2:0（BT.601 limited range）
  const Y = new Uint8Array(W * H), U = new Uint8Array((W / 2) * (H / 2)), V = new Uint8Array((W / 2) * (H / 2));
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 3, r = rgb[p], g = rgb[p + 1], b = rgb[p + 2];
      Y[y * W + x] = clamp(16 + 0.257 * r + 0.504 * g + 0.098 * b);
      if (y % 2 === 0 && x % 2 === 0) {
        const q = (y / 2) * (W / 2) + x / 2;
        U[q] = clamp(128 - 0.148 * r - 0.291 * g + 0.439 * b);
        V[q] = clamp(128 + 0.439 * r - 0.368 * g - 0.071 * b);
      }
    }
  }
  const header = Buffer.from(`YUV4MPEG2 W${W} H${H} F30:1 Ip A1:1 C420jpeg\n`);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Y, U, V]);
  const out = join(dirname(fileURLToPath(import.meta.url)), CAMERA_Y4M);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.concat([header, ...new Array(FRAMES).fill(frame)]));
}
