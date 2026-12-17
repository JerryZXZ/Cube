import { beforeAll, describe, expect, it } from 'vitest';
import Cube from '../../src/vendor/cubejs/cube.js';
import { fromFaceletString, solvedState, toFaceletString } from '../../src/cube/model';
import { describeMove, invertMoves, parseMove, statesAlong } from '../../src/cube/notation';
import { MAX_DEPTH, initSolver, randomFacelets, removeRedundantMoves, scrambledFacelets, solveFacelets, verifySolution } from '../../src/solver/solve';

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** 解法每一步都進入新狀態（沒有繞圈、沒有已復原後還繼續轉） */
function hasNoLoop(facelets: string, moves: string[]) {
  const c = Cube.fromString(facelets);
  const seen = new Set([c.asString()]);
  for (const mv of moves) {
    c.move(mv);
    if (seen.has(c.asString())) return false;
    seen.add(c.asString());
  }
  return true;
}

const RANDOM_CASES = 500;

beforeAll(() => initSolver());

describe('求解器', () => {
  it('已復原狀態回傳 0 步', () => {
    expect(solveFacelets(toFaceletString(solvedState()))).toEqual([]);
  });

  it('單步打亂能解回', () => {
    for (const mv of ['R', "U'", 'F2', 'D', "L'", 'B2']) {
      const f = new Cube().move(mv).asString();
      const moves = solveFacelets(f);
      expect(verifySolution(f, moves)).toBe(true);
      expect(moves.length).toBeLessThanOrEqual(MAX_DEPTH);
    }
  });

  it(`${RANDOM_CASES} 組隨機打亂（第一個解）：套用解法後必定復原，步數 ≤ ${MAX_DEPTH}，且沒有多餘轉動`, () => {
    let maxLen = 0;
    for (let k = 0; k < RANDOM_CASES; k++) {
      const f = randomFacelets();
      const moves = solveFacelets(f, { shortenMs: 0 });
      expect(hasNoLoop(f, moves), `第 ${k} 組有多餘轉動：${moves.join(' ')}`).toBe(true);
      if (!verifySolution(f, moves)) throw new Error(`第 ${k} 組未復原：${f} -> ${moves.join(' ')}`);
      expect(moves.length).toBeLessThanOrEqual(MAX_DEPTH);
      moves.forEach(parseMove); // 每一步都是合法記號
      maxLen = Math.max(maxLen, moves.length);
    }
    expect(maxLen).toBeGreaterThan(0);
  });
});

describe('求解器：不繞遠路（使用者回報：第 7 步已復原，解法卻有 15 步）', () => {
  it('回報案例：打亂 7 步 → 解法 ≤ 7 步', () => {
    const f = new Cube().move("R' B L2 U' B R B").asString();
    const moves = solveFacelets(f);
    expect(verifySolution(f, moves)).toBe(true);
    expect(moves.length).toBeLessThanOrEqual(7);
  });

  it('所有單步打亂 → 1 步解', () => {
    for (const face of 'URFDLB') for (const s of ['', "'", '2']) {
      const f = new Cube().move(face + s).asString();
      expect(solveFacelets(f), face + s).toHaveLength(1);
    }
  });

  it('300 組 1～7 步打亂：解法步數不超過打亂步數、沒有多餘轉動', () => {
    const rand = rng(2026);
    for (let k = 0; k < 300; k++) {
      const n = 1 + (k % 7);
      const f = scrambledFacelets(rand, n);
      const moves = solveFacelets(f);
      expect(verifySolution(f, moves)).toBe(true);
      expect(hasNoLoop(f, moves), moves.join(' ')).toBe(true);
      expect(moves.length, `打亂 ${n} 步 → ${moves.join(' ')}`).toBeLessThanOrEqual(n);
    }
  });

  it('隨機打亂（預設會縮短解法）：20 組皆復原，且每組在 1.5 秒內完成', () => {
    for (let k = 0; k < 20; k++) {
      const f = randomFacelets();
      const t0 = Date.now();
      const moves = solveFacelets(f);
      expect(Date.now() - t0).toBeLessThan(1500);
      expect(verifySolution(f, moves)).toBe(true);
      expect(hasNoLoop(f, moves)).toBe(true);
    }
  });

  it('removeRedundantMoves：刪去繞圈片段、合併同一面', () => {
    const f = new Cube().move("R' B L2 U' B R B").asString();
    const bad = "B' R' B' U L2 B' R U2 R2 L2 U2 D2 R2 L2 D2".split(' '); // 修正前的 15 步解法
    expect(removeRedundantMoves(f, bad)).toEqual("B' R' B' U L2 B' R".split(' '));
    const solved = new Cube().asString();
    expect(removeRedundantMoves(solved, ['R', 'R'])).toEqual(['R2']);
    expect(removeRedundantMoves(solved, ['R', "R'"])).toEqual([]);
    expect(removeRedundantMoves(solved, ['U', 'R', 'R', 'R', 'R'])).toEqual(['U']);
  });
});

describe('轉動記號', () => {
  it('中文說明', () => {
    expect(describeMove('R')).toBe('右面 順時針 90°');
    expect(describeMove("U'")).toBe('上面 逆時針 90°');
    expect(describeMove('F2')).toBe('前面 轉 180°');
    expect(describeMove('B')).toBe('後面 順時針 90°');
  });

  it('不合法記號會丟錯', () => {
    expect(() => parseMove('X')).toThrow();
    expect(() => parseMove("R2'")).toThrow();
  });

  it('反向公式：打亂後套用反向公式回到原狀', () => {
    const alg = ['R', "U'", 'F2', 'D', "L'", 'B'];
    const c = new Cube().move(alg.join(' '));
    c.move(invertMoves(alg).join(' '));
    expect(c.isSolved()).toBe(true);
  });

  it('逐步狀態：第一個是初始、最後一個是已復原，數量為步數 + 1', () => {
    const start = fromFaceletString(new Cube().move("R U R' U'").asString());
    const moves = solveFacelets(toFaceletString(start));
    const states = statesAlong(start, moves);
    expect(states).toHaveLength(moves.length + 1);
    expect(states[0]).toEqual(start);
    expect(states.at(-1)).toEqual(solvedState());
  });
});
