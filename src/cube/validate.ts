// 防呆驗證：判斷 54 格顏色是否為「實體魔術方塊可能出現、且可解」的狀態
// 依據「魔術方塊基本定理」(First law of cubology)：
//   1. 每個角塊/邊塊都是真實存在的方塊且各出現一次
//   2. 角塊扭轉總和 ≡ 0 (mod 3)
//   3. 邊塊翻轉總和 ≡ 0 (mod 2)
//   4. 角塊排列與邊塊排列的奇偶性相同
import { COLORS, COLOR_INFO, FACES, FACE_INFO, centerIndex, faceOf, type Color, type CubeColors, type Face } from './model';

// Kociemba 角塊/邊塊位置對應的格子索引（0-based）
const U = 0, R = 9, F = 18, D = 27, L = 36, B = 45;
export const CORNER_FACELETS: number[][] = [
  [U + 8, R + 0, F + 2], // URF
  [U + 6, F + 0, L + 2], // UFL
  [U + 0, L + 0, B + 2], // ULB
  [U + 2, B + 0, R + 2], // UBR
  [D + 2, F + 8, R + 6], // DFR
  [D + 0, L + 8, F + 6], // DLF
  [D + 6, B + 8, L + 6], // DBL
  [D + 8, R + 8, B + 6], // DRB
];
export const CORNER_FACES: Face[][] = [
  ['U', 'R', 'F'], ['U', 'F', 'L'], ['U', 'L', 'B'], ['U', 'B', 'R'],
  ['D', 'F', 'R'], ['D', 'L', 'F'], ['D', 'B', 'L'], ['D', 'R', 'B'],
];
export const EDGE_FACELETS: number[][] = [
  [U + 5, R + 1], [U + 7, F + 1], [U + 3, L + 1], [U + 1, B + 1],
  [D + 5, R + 7], [D + 1, F + 7], [D + 3, L + 7], [D + 7, B + 7],
  [F + 5, R + 3], [F + 3, L + 5], [B + 5, L + 3], [B + 3, R + 5],
];
export const EDGE_FACES: Face[][] = [
  ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'],
  ['D', 'R'], ['D', 'F'], ['D', 'L'], ['D', 'B'],
  ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R'],
];

export type ErrorCode =
  | 'unfilled'
  | 'color-count'
  | 'center-duplicate'
  | 'corner-invalid'
  | 'edge-invalid'
  | 'corner-duplicate'
  | 'edge-duplicate'
  | 'corner-twist'
  | 'edge-flip'
  | 'parity';

export interface ValidationError {
  code: ErrorCode;
  message: string;
  /** 有問題的格子索引（用於標紅），無法定位時為空陣列 */
  stickers: number[];
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationError[];
}

/** 給人看的格子位置，例如「前面第 3 格」 */
export const stickerLabel = (i: number) => `${FACE_INFO[faceOf(i)].name}面第 ${(i % 9) + 1} 格`;
const colorName = (c: Color) => COLOR_INFO[c].name;

function permutationParity(perm: number[]): number {
  let parity = 0;
  const seen = new Array(perm.length).fill(false);
  for (let i = 0; i < perm.length; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = perm[j]) {
      seen[j] = true;
      len++;
    }
    parity ^= (len - 1) & 1;
  }
  return parity;
}

export function validateCube(colors: CubeColors): ValidationResult {
  const errors: ValidationError[] = [];

  // 1. 全部填色
  const unfilled = colors.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
  if (unfilled.length) {
    errors.push({ code: 'unfilled', message: `還有 ${unfilled.length} 格尚未填色`, stickers: unfilled });
    return { ok: false, errors };
  }
  const col = colors as Color[];

  // 2. 中心塊顏色互不相同
  const centerColors = FACES.map((f) => col[centerIndex(f)]);
  const dupCenters = FACES.filter((_, k) => centerColors.indexOf(centerColors[k]) !== k || centerColors.lastIndexOf(centerColors[k]) !== k);
  if (dupCenters.length) {
    errors.push({
      code: 'center-duplicate',
      message: `中心塊顏色重複：${dupCenters.map((f) => `${FACE_INFO[f].name}面(${colorName(col[centerIndex(f)])})`).join('、')}，6 個中心塊必須是 6 種不同顏色`,
      stickers: dupCenters.map(centerIndex),
    });
    return { ok: false, errors };
  }

  // 3. 每色恰好 9 格
  for (const c of COLORS) {
    const idx = col.map((x, i) => (x === c ? i : -1)).filter((i) => i >= 0);
    if (idx.length !== 9) {
      errors.push({
        code: 'color-count',
        message: `${colorName(c)}色有 ${idx.length} 格，必須剛好 9 格（${idx.length > 9 ? `多 ${idx.length - 9}` : `少 ${9 - idx.length}`} 格）`,
        stickers: idx.length > 9 ? idx : [],
      });
    }
  }
  if (errors.length) return { ok: false, errors };

  // 以中心塊把顏色轉成面
  const colorToFace = new Map<Color, Face>(FACES.map((f) => [col[centerIndex(f)], f]));
  const f = col.map((c) => colorToFace.get(c)!);
  const pieceName = (faces: Face[]) => faces.map((x) => colorName(col[centerIndex(x)])).join('');

  // 4. 角塊：辨識每個位置是哪一顆角塊、扭轉多少
  const cp: number[] = [], co: number[] = [];
  for (let i = 0; i < 8; i++) {
    const fl = CORNER_FACELETS[i];
    let ori = 0;
    while (ori < 3 && f[fl[ori]] !== 'U' && f[fl[ori]] !== 'D') ori++;
    const c1 = f[fl[(ori + 1) % 3]], c2 = f[fl[(ori + 2) % 3]];
    const j = ori < 3 ? CORNER_FACES.findIndex((cf) => cf[1] === c1 && cf[2] === c2) : -1;
    if (j < 0) {
      errors.push({
        code: 'corner-invalid',
        message: `角塊（${fl.map(stickerLabel).join('、')}）的顏色組合「${fl.map((x) => colorName(col[x])).join('、')}」不存在於真實方塊`,
        stickers: fl,
      });
      cp.push(-1); co.push(0);
    } else {
      cp.push(j); co.push(ori);
    }
  }

  // 5. 邊塊
  const ep: number[] = [], eo: number[] = [];
  for (let i = 0; i < 12; i++) {
    const fl = EDGE_FACELETS[i];
    let found = -1, ori = 0;
    for (let j = 0; j < 12; j++) {
      if (f[fl[0]] === EDGE_FACES[j][0] && f[fl[1]] === EDGE_FACES[j][1]) { found = j; ori = 0; break; }
      if (f[fl[0]] === EDGE_FACES[j][1] && f[fl[1]] === EDGE_FACES[j][0]) { found = j; ori = 1; break; }
    }
    if (found < 0) {
      errors.push({
        code: 'edge-invalid',
        message: `邊塊（${fl.map(stickerLabel).join('、')}）的顏色組合「${fl.map((x) => colorName(col[x])).join('、')}」不存在於真實方塊`,
        stickers: fl,
      });
    }
    ep.push(found); eo.push(ori);
  }
  if (errors.length) return { ok: false, errors };

  // 6. 每顆方塊恰出現一次
  for (let j = 0; j < 8; j++) {
    const pos = cp.map((x, i) => (x === j ? i : -1)).filter((i) => i >= 0);
    if (pos.length > 1) {
      errors.push({
        code: 'corner-duplicate',
        message: `「${pieceName(CORNER_FACES[j])}」角塊出現 ${pos.length} 次，每顆角塊只能出現一次`,
        stickers: pos.flatMap((p) => CORNER_FACELETS[p]),
      });
    }
  }
  for (let j = 0; j < 12; j++) {
    const pos = ep.map((x, i) => (x === j ? i : -1)).filter((i) => i >= 0);
    if (pos.length > 1) {
      errors.push({
        code: 'edge-duplicate',
        message: `「${pieceName(EDGE_FACES[j])}」邊塊出現 ${pos.length} 次，每顆邊塊只能出現一次`,
        stickers: pos.flatMap((p) => EDGE_FACELETS[p]),
      });
    }
  }
  if (errors.length) return { ok: false, errors };

  // 7. 可解性（基本定理）
  if (co.reduce((a, b) => a + b, 0) % 3 !== 0) {
    errors.push({
      code: 'corner-twist',
      message: '有一顆角塊被「扭轉」了（角塊方向總和不合法），實體方塊不可能出現這種狀態。請檢查角塊三面的顏色是否填錯位置',
      stickers: [],
    });
  }
  if (eo.reduce((a, b) => a + b, 0) % 2 !== 0) {
    errors.push({
      code: 'edge-flip',
      message: '有一顆邊塊被「翻轉」了（邊塊方向總和不合法），實體方塊不可能出現這種狀態。請檢查邊塊兩面的顏色是否對調',
      stickers: [],
    });
  }
  if (permutationParity(cp) !== permutationParity(ep)) {
    errors.push({
      code: 'parity',
      message: '有兩顆方塊位置被對調（排列奇偶不一致），實體方塊不可能出現這種狀態。請檢查是否有兩格以上填錯',
      stickers: [],
    });
  }

  return { ok: errors.length === 0, errors };
}
