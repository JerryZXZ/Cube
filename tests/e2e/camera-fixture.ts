import type { Color } from '../../src/cube/model';

/** 假攝影機畫面中那一面的 9 格顏色（中心為綠，對應拍攝第 1 面：前面） */
export const CAMERA_FACE: Color[] = ['W', 'R', 'B', 'O', 'G', 'Y', 'G', 'B', 'R'];
/** 相對於 tests/e2e 的路徑（已列入 .gitignore，由 global-setup 產生） */
export const CAMERA_Y4M = 'fixtures/camera-face.y4m';
