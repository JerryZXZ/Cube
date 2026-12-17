// 魔術方塊資料模型
// 54 格採 Kociemba 慣例：面順序 U R F D L B，每面 9 格由左上到右下（以正對該面、依展開圖方向觀看）
//   U 面：B 在上、F 在下；D 面：F 在上、B 在下；R/F/B/L 面：U 在上

export const COLORS = ['W', 'Y', 'R', 'O', 'B', 'G'] as const;
export type Color = (typeof COLORS)[number];
export type Sticker = Color | null;
export type CubeColors = Sticker[];

export const COLOR_INFO: Record<Color, { name: string; hex: string }> = {
  W: { name: '白', hex: '#ffffff' },
  Y: { name: '黃', hex: '#ffd500' },
  R: { name: '紅', hex: '#c41e3a' },
  O: { name: '橘', hex: '#ff6a00' },
  B: { name: '藍', hex: '#0051ba' },
  G: { name: '綠', hex: '#009e60' },
};

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export type Face = (typeof FACES)[number];

export const FACE_INFO: Record<Face, { name: string }> = {
  U: { name: '上' },
  R: { name: '右' },
  F: { name: '前' },
  D: { name: '下' },
  L: { name: '左' },
  B: { name: '後' },
};

/** 標準配色（西方配色）：白上、綠前、紅右 */
export const STANDARD_CENTERS: Record<Face, Color> = { U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B' };

export const STICKER_COUNT = 54;
export const faceIndex = (face: Face) => FACES.indexOf(face);
export const centerIndex = (face: Face) => faceIndex(face) * 9 + 4;
export const isCenter = (i: number) => i % 9 === 4;
export const faceOf = (i: number): Face => FACES[Math.floor(i / 9)];

/** 只填好中心塊、其他格未填的狀態（手動輸入起點） */
export function emptyState(centers: Record<Face, Color> = STANDARD_CENTERS): CubeColors {
  const s: CubeColors = new Array(STICKER_COUNT).fill(null);
  for (const f of FACES) s[centerIndex(f)] = centers[f];
  return s;
}

/** 已完成（復原）的狀態 */
export function solvedState(centers: Record<Face, Color> = STANDARD_CENTERS): CubeColors {
  return FACES.flatMap((f) => new Array<Sticker>(9).fill(centers[f]));
}

export function centersOf(colors: CubeColors): Partial<Record<Face, Color>> {
  const out: Partial<Record<Face, Color>> = {};
  for (const f of FACES) {
    const c = colors[centerIndex(f)];
    if (c) out[f] = c;
  }
  return out;
}

/** 顏色 → Kociemba 面代號字串（需中心塊 6 色互不相同且全部填滿；呼叫前應先通過驗證） */
export function toFaceletString(colors: CubeColors): string {
  const colorToFace = new Map<Color, Face>();
  for (const f of FACES) {
    const c = colors[centerIndex(f)];
    if (!c) throw new Error(`中心塊 ${f} 未填色`);
    colorToFace.set(c, f);
  }
  return colors
    .map((c, i) => {
      if (!c) throw new Error(`第 ${i} 格未填色`);
      const f = colorToFace.get(c);
      if (!f) throw new Error(`顏色 ${c} 不是任何中心塊的顏色`);
      return f;
    })
    .join('');
}

/** Kociemba 面代號字串 → 顏色（以 centers 決定每面顏色） */
export function fromFaceletString(str: string, centers: Partial<Record<Face, Color>> = STANDARD_CENTERS): CubeColors {
  if (str.length !== STICKER_COUNT) throw new Error('面代號字串長度必須為 54');
  return [...str].map((ch) => {
    const c = centers[ch as Face];
    if (!c) throw new Error(`未知的面代號 ${ch}`);
    return c;
  });
}

export const cloneColors = (c: CubeColors): CubeColors => c.slice();
