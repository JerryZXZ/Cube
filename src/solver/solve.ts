// 求解核心（不含 Worker 外殼，方便單元測試與自我檢測共用）
import Cube from '../vendor/cubejs/cube.js';

let initialized = false;

/** 建立 Kociemba 演算法查表（約 2–5 秒，只需一次） */
export function initSolver(): void {
  if (initialized) return;
  Cube.initSolver();
  initialized = true;
}

export const MAX_DEPTH = 22;

/** 找到第一個解後，繼續尋找更短解的時間上限（毫秒） */
export const DEFAULT_SHORTEN_MS = 1000;

export interface SolveOptions {
  /** 尋找更短解的時間上限，0 表示只取第一個解 */
  shortenMs?: number;
}

const split = (s: string) => s.trim().split(/\s+/).filter(Boolean);

/** 在 maxDepth 內求解；找不到或超過時限回傳 null */
function trySolve(cube: Cube, maxDepth: number, deadline: number): string[] | null {
  Cube.searchDeadline = deadline;
  try {
    const s = cube.solve(maxDepth);
    return s === null ? null : split(s);
  } catch (e) {
    if (e instanceof Error && e.message === 'SearchTimeout') return null;
    throw e;
  } finally {
    Cube.searchDeadline = 0;
  }
}

/**
 * 去掉解法中「轉回之前出現過的狀態」的片段（繞一圈回原處的多餘轉動），並合併相鄰同一面的轉動。
 * 正常情況下求解器不會產生這種片段，這裡作為保險，保證每一步都讓方塊進入新的狀態。
 */
export function removeRedundantMoves(facelets: string, moves: string[]): string[] {
  let cur = moves.slice();
  for (let changed = true; changed; ) {
    changed = false;
    // 1. 合併相鄰同一面：R R → R2、R R' → （消掉）
    const merged: string[] = [];
    for (const mv of cur) {
      const prev = merged.at(-1);
      if (prev && prev[0] === mv[0]) {
        const q = (m: string) => (m[1] === '2' ? 2 : m[1] === "'" ? 3 : 1);
        const t = (q(prev) + q(mv)) % 4;
        merged.pop();
        if (t) merged.push(mv[0] + ['', '', '2', "'"][t]);
        changed = true;
      } else merged.push(mv);
    }
    cur = merged;
    // 2. 狀態重複：第 i 步與第 j 步之後的狀態相同 → 刪去中間的轉動
    const cube = Cube.fromString(facelets);
    const seen = new Map<string, number>([[cube.asString(), 0]]);
    for (let k = 0; k < cur.length; k++) {
      cube.move(cur[k]);
      const st = cube.asString();
      const i = seen.get(st);
      if (i !== undefined) {
        cur.splice(i, k + 1 - i);
        changed = true;
        break;
      }
      seen.set(st, k + 1);
    }
  }
  return cur;
}

/** 輸入 54 字元面代號字串，回傳解法步驟陣列（已復原則回傳空陣列） */
export function solveFacelets(facelets: string, { shortenMs = DEFAULT_SHORTEN_MS }: SolveOptions = {}): string[] {
  initSolver();
  const cube = Cube.fromString(facelets);
  if (cube.isSolved()) return [];
  const first = cube.solve(MAX_DEPTH);
  if (first === null) throw new Error(`${MAX_DEPTH} 步內找不到解法`);
  let best = split(first);
  // 兩階段演算法的第一個解常常繞遠路（尤其是輕度打亂），在時限內反覆要求更短的解
  const deadline = Date.now() + shortenMs;
  while (shortenMs > 0 && best.length > 1 && Date.now() < deadline) {
    const shorter = trySolve(cube, best.length - 1, deadline);
    if (!shorter) break;
    best = shorter;
  }
  return removeRedundantMoves(facelets, best);
}

/** 驗證：把解法套回原狀態，確認真的復原 */
export function verifySolution(facelets: string, moves: string[]): boolean {
  const cube = Cube.fromString(facelets);
  if (moves.length) cube.move(moves.join(' '));
  return cube.isSolved();
}

export function randomFacelets(): string {
  return Cube.random().asString();
}

/** 以指定亂數來源產生打亂狀態（隨機 30 步，不連續轉同一面），結果可重現，供測試與自我檢測使用 */
export function scrambledFacelets(rand: () => number, length = 30): string {
  const cube = new Cube();
  let prev = -1;
  for (let k = 0; k < length; k++) {
    let f: number;
    do f = Math.floor(rand() * 6); while (f === prev);
    prev = f;
    cube.move('URFDLB'[f] + ['', "'", '2'][Math.floor(rand() * 3)]);
  }
  return cube.asString();
}
