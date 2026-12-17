// 色彩分類：把 54 格取樣顏色對應到 6 種方塊顏色
// 做法：
//   1. 6 個中心塊取樣 → 以匈牙利演算法對應到 6 種標準色（每色恰一個中心）
//   2. 54 格 → 以「與各中心塊取樣色的 Lab 色差」為成本，做「每色恰 9 格」的最佳指派
//      （同一顆方塊在相同光線下拍攝，與中心塊比對比與固定色票比對更耐光線變化；
//       每色 9 格的限制可修正紅/橘、白/黃等易混淆色）
import { COLORS, FACES, centerIndex, type Color, type CubeColors } from '../cube/model';
import { deltaE, rgbToLab, type Lab, type RGB } from './colorspace';
import { hungarian } from './hungarian';

/** 一般方塊貼紙的參考色 */
export const REFERENCE_RGB: Record<Color, RGB> = {
  W: [235, 235, 235],
  Y: [240, 210, 30],
  R: [190, 30, 45],
  O: [250, 110, 20],
  B: [20, 80, 190],
  G: [20, 160, 90],
};

export interface ClassifyResult {
  colors: CubeColors;
  /** 與第二接近顏色差距很小、可能辨識錯誤的格子 */
  uncertain: number[];
}

export function classifyCenters(centerSamples: RGB[]): Color[] {
  const labs = centerSamples.map(rgbToLab);
  const refs = COLORS.map((c) => rgbToLab(REFERENCE_RGB[c]));
  const assign = hungarian(labs.map((l) => refs.map((r) => deltaE(l, r))));
  return assign.map((k) => COLORS[k]);
}

/** samples 長度 54，Kociemba 順序（U R F D L B） */
export function classifyStickers(samples: RGB[]): ClassifyResult {
  if (samples.length !== 54) throw new Error('需要 54 格取樣');
  const labs: Lab[] = samples.map(rgbToLab);
  const centerIdx = FACES.map(centerIndex);
  const centerColors = classifyCenters(centerIdx.map((i) => samples[i]));
  const centerLabs = centerIdx.map((i) => labs[i]);

  // 54 個欄位：每個中心色各 9 個名額；中心塊固定屬於自己那一色
  const BIG = 1e6;
  const assignTo = (refs: Lab[]) => {
    const cost = labs.map((l, i) => {
      const row: number[] = [];
      for (let k = 0; k < 6; k++) {
        const isOwnCenter = centerIdx[k] === i;
        const isOtherCenter = !isOwnCenter && centerIdx.includes(i);
        const d = isOwnCenter ? 0 : isOtherCenter ? BIG : deltaE(l, refs[k]);
        for (let s = 0; s < 9; s++) row.push(d);
      }
      return row;
    });
    return hungarian(cost).map((col) => Math.floor(col / 9));
  };

  // 先以中心塊取樣為基準指派，再反覆以「每色 9 格的平均色」為基準重新指派直到穩定
  // （平均 9 格可降低單一中心塊取樣的雜訊；光線偏暗時紅/橘差距小，這一步可明顯減少誤判）
  let refs = centerLabs;
  let group = assignTo(refs);
  for (let iter = 0; iter < 5; iter++) {
    refs = [0, 1, 2, 3, 4, 5].map((k) => {
      const members = labs.filter((_, i) => group[i] === k);
      return [0, 1, 2].map((d) => members.reduce((sum, m) => sum + m[d], 0) / members.length) as Lab;
    });
    const next = assignTo(refs);
    const same = next.every((g, i) => g === group[i]);
    group = next;
    if (same) break;
  }
  const colors: CubeColors = group.map((k) => centerColors[k]);

  const uncertain: number[] = [];
  labs.forEach((l, i) => {
    if (centerIdx.includes(i)) return;
    const d = refs.map((c) => deltaE(l, c)).sort((a, b) => a - b);
    if (d[1] - d[0] < 8) uncertain.push(i);
  });
  return { colors, uncertain };
}
