import { describe, expect, it } from 'vitest';
import Cube from '../../src/vendor/cubejs/cube.js';
import { emptyState, fromFaceletString, solvedState, toFaceletString, type CubeColors } from '../../src/cube/model';
import { CORNER_FACELETS, EDGE_FACELETS, validateCube, type ErrorCode } from '../../src/cube/validate';

const codes = (c: CubeColors) => validateCube(c).errors.map((e) => e.code);
const fromAlg = (alg: string) => fromFaceletString(new Cube().move(alg).asString());
const swap = (c: CubeColors, a: number, b: number) => {
  const x = c.slice();
  [x[a], x[b]] = [x[b], x[a]];
  return x;
};
/** 循環移動一組格子的顏色（模擬扭轉角塊） */
const rotate = (c: CubeColors, idx: number[]) => {
  const x = c.slice();
  const v = idx.map((i) => c[i]);
  idx.forEach((i, k) => (x[i] = v[(k + 1) % idx.length]));
  return x;
};

describe('防呆驗證：合法狀態', () => {
  it('已復原狀態通過', () => {
    expect(validateCube(solvedState())).toEqual({ ok: true, errors: [] });
  });

  it('打亂公式產生的狀態通過', () => {
    expect(validateCube(fromAlg("R U R' U' F2 D L' B")).ok).toBe(true);
  });

  it('200 組隨機狀態全部通過', () => {
    for (let k = 0; k < 200; k++) {
      const s = fromFaceletString(Cube.random().asString());
      const r = validateCube(s);
      if (!r.ok) throw new Error(`${toFaceletString(s)}: ${r.errors.map((e) => e.message).join(';')}`);
    }
  });
});

describe('防呆驗證：不合法狀態', () => {
  const cases: [string, () => CubeColors, ErrorCode][] = [
    ['有格子未填', () => emptyState(), 'unfilled'],
    ['中心塊重複', () => swap(solvedState(), 4, 0).map((c, i) => (i === 13 ? 'W' : c)), 'center-duplicate'],
    ['某色超過 9 格', () => solvedState().map((c, i) => (i === 0 ? 'Y' : c)), 'color-count'],
    // URF 角塊的白色與 UR 邊塊的紅色對調 → 角塊變成「紅紅綠」
    ['不存在的角塊（紅紅綠）', () => swap(solvedState(), 8, 9 + 1), 'corner-invalid'],
    // UR 邊塊的紅色與 DF 邊塊的黃色對調 → UR 邊塊變成「白黃」
    ['不存在的邊塊（白黃邊）', () => swap(solvedState(), 9 + 1, 27 + 1), 'edge-invalid'],
    ['角塊扭轉', () => rotate(solvedState(), CORNER_FACELETS[0]), 'corner-twist'],
    ['邊塊翻轉', () => swap(solvedState(), EDGE_FACELETS[0][0], EDGE_FACELETS[0][1]), 'edge-flip'],
  ];
  for (const [name, make, code] of cases) {
    it(name, () => {
      const r = validateCube(make());
      expect(r.ok).toBe(false);
      expect(r.errors.map((e) => e.code)).toContain(code);
      for (const e of r.errors) expect(e.message.length).toBeGreaterThan(0);
    });
  }

  it('兩顆邊塊對調（排列奇偶不一致）', () => {
    // 把 UR 與 UF 兩顆邊塊整顆交換（含方向），只違反奇偶性
    const s = solvedState();
    const [a, b] = [EDGE_FACELETS[0], EDGE_FACELETS[1]];
    const x = s.slice();
    x[a[0]] = s[b[0]]; x[a[1]] = s[b[1]];
    x[b[0]] = s[a[0]]; x[b[1]] = s[a[1]];
    expect(codes(x)).toEqual(['parity']);
  });

  it('同一顆角塊、邊塊出現兩次（顏色數量仍合法）', () => {
    const x = solvedState();
    // UFL 位置塗成 URF 角塊（白、紅、綠）→ 紅 +1、橘 -1
    const [u, f1, l] = CORNER_FACELETS[1];
    x[u] = 'W'; x[f1] = 'R'; x[l] = 'G';
    // UR 邊塊的紅改成橘 → 變成第二顆 UL 邊塊，同時把顏色數量補平
    x[EDGE_FACELETS[0][1]] = 'O';
    const r = validateCube(x);
    expect(r.ok).toBe(false);
    expect(r.errors.map((e) => e.code).sort()).toEqual(['corner-duplicate', 'edge-duplicate']);
  });

  it('角塊不合法時標出 3 格', () => {
    const s = solvedState();
    const x = s.slice();
    x[CORNER_FACELETS[0][1]] = 'Y';
    x[CORNER_FACELETS[5][0]] = 'R'; // 補回黃色/紅色數量，讓顏色數量合法
    const r = validateCube(x);
    expect(r.ok).toBe(false);
    const corner = r.errors.find((e) => e.code === 'corner-invalid');
    expect(corner?.stickers).toHaveLength(3);
  });

  it('中心塊與顏色轉換可逆', () => {
    const s = fromAlg("F R U' D2 B L'");
    expect(fromFaceletString(toFaceletString(s))).toEqual(s);
  });
});
