import { describe, expect, it } from 'vitest';
import { classifyCenters, classifyStickers, REFERENCE_RGB } from '../../src/color/classify';
import { deltaE, rgbToLab, type RGB } from '../../src/color/colorspace';
import { hungarian } from '../../src/color/hungarian';
import { fromFaceletString, type Color } from '../../src/cube/model';
import { scrambledFacelets } from '../../src/solver/solve';
import { validateCube } from '../../src/cube/validate';

// 可重現的亂數
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** 模擬拍照：光線色溫/亮度變化＋每格隨機雜訊 */
function shoot(colors: Color[], light: { gain: number; tint: RGB }, noise: number, rand: () => number): RGB[] {
  return colors.map((c) => {
    const base = REFERENCE_RGB[c];
    return base.map((v, k) => Math.max(0, Math.min(255, v * light.gain * light.tint[k] + (rand() - 0.5) * 2 * noise))) as RGB;
  });
}

const LIGHTS: Record<string, { gain: number; tint: RGB }> = {
  正常白光: { gain: 1, tint: [1, 1, 1] },
  偏暗: { gain: 0.6, tint: [1, 1, 1] },
  黃色燈泡: { gain: 0.95, tint: [1.05, 0.95, 0.75] },
  偏藍日光: { gain: 0.9, tint: [0.9, 0.98, 1.1] },
};

describe('色彩空間', () => {
  it('白色 Lab 約為 (100,0,0)', () => {
    const [L, a, b] = rgbToLab([255, 255, 255]);
    expect(L).toBeCloseTo(100, 0);
    expect(Math.abs(a)).toBeLessThan(0.5);
    expect(Math.abs(b)).toBeLessThan(0.5);
  });
  it('紅與橘的色差大於紅與紅', () => {
    const r = rgbToLab(REFERENCE_RGB.R), o = rgbToLab(REFERENCE_RGB.O);
    expect(deltaE(r, o)).toBeGreaterThan(20);
  });
});

describe('匈牙利演算法', () => {
  it('找到最小成本指派', () => {
    const cost = [
      [4, 1, 3],
      [2, 0, 5],
      [3, 2, 2],
    ];
    const a = hungarian(cost);
    const total = a.reduce((s, j, i) => s + cost[i][j], 0);
    expect(total).toBe(5); // (0,1)=1 + (1,0)=2 + (2,2)=2
    expect(new Set(a).size).toBe(3);
  });
});

describe('色彩分類', () => {
  it('中心塊對應到 6 種不同顏色', () => {
    const order: Color[] = ['W', 'R', 'G', 'Y', 'O', 'B'];
    expect(classifyCenters(order.map((c) => REFERENCE_RGB[c]))).toEqual(order);
  });

  for (const [name, light] of Object.entries(LIGHTS)) {
    it(`${name}：50 組隨機方塊全部辨識正確且通過防呆`, () => {
      const rand = rng(42);
      for (let k = 0; k < 50; k++) {
        const truth = fromFaceletString(scrambledFacelets(rand)) as Color[];
        const { colors } = classifyStickers(shoot(truth, light, 18, rand));
        expect(colors).toEqual(truth);
        expect(validateCube(colors).ok).toBe(true);
      }
    });
  }

  it('偏暗＋較大雜訊：1000 組錯誤率低於 0.5%（以 9 格平均色重新指派，改善前約 1%）', () => {
    const rand = rng(99);
    let bad = 0;
    for (let k = 0; k < 1000; k++) {
      const truth = fromFaceletString(scrambledFacelets(rand)) as Color[];
      const { colors } = classifyStickers(shoot(truth, LIGHTS.偏暗, 18, rand));
      if (colors.some((c, i) => c !== truth[i])) bad++;
    }
    expect(bad).toBeLessThan(5);
  });

  it('雜訊很大時仍維持每色 9 格（交給防呆與編輯修正）', () => {
    const rand = rng(7);
    const truth = fromFaceletString(scrambledFacelets(rand)) as Color[];
    const { colors } = classifyStickers(shoot(truth, LIGHTS.正常白光, 90, rand));
    for (const c of ['W', 'Y', 'R', 'O', 'B', 'G'] as Color[]) {
      expect(colors.filter((x) => x === c)).toHaveLength(9);
    }
  });
});
