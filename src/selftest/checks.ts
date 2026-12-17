// 功能自我檢測：App 內「自我檢測」頁與單元測試共用同一套檢查
import { classifyStickers, REFERENCE_RGB } from '../color/classify';
import type { RGB } from '../color/colorspace';
import { fromFaceletString, solvedState, toFaceletString, type Color, type CubeColors } from '../cube/model';
import { invertMoves, statesAlong } from '../cube/notation';
import { CORNER_FACELETS, EDGE_FACELETS, validateCube, type ErrorCode } from '../cube/validate';
import { randomFacelets, scrambledFacelets, verifySolution, type SolveOptions } from '../solver/solve';
import Cube from '../vendor/cubejs/cube.js';

export interface CheckResult {
  name: string;
  pass: boolean;
  detail: string;
}

export interface CheckDeps {
  /** 求解函式（App 內走 Worker；單元測試直接呼叫） */
  solve: (facelets: string, options?: SolveOptions) => Promise<string[]>;
  /** 環境檢查（相機、3D 元件等）只在瀏覽器執行 */
  browser?: boolean;
  randomCount?: number;
}

type Check = { name: string; run: (d: CheckDeps) => Promise<string> };

const swap = (c: CubeColors, a: number, b: number) => {
  const x = c.slice();
  [x[a], x[b]] = [x[b], x[a]];
  return x;
};

const INVALID_CASES: [string, () => CubeColors, ErrorCode][] = [
  ['有格子未填', () => solvedState().map((c, i) => (i === 0 ? null : c)), 'unfilled'],
  ['某色超過 9 格', () => solvedState().map((c, i) => (i === 0 ? 'Y' : c)), 'color-count'],
  ['中心塊重複', () => solvedState().map((c, i) => (i === 13 ? 'W' : c)), 'center-duplicate'],
  ['不存在的角塊', () => swap(solvedState(), 8, 10), 'corner-invalid'],
  ['不存在的邊塊', () => swap(solvedState(), 10, 28), 'edge-invalid'],
  ['角塊扭轉', () => {
    const s = solvedState(), x = s.slice(), [a, b, c] = CORNER_FACELETS[0];
    x[a] = s[b]; x[b] = s[c]; x[c] = s[a];
    return x;
  }, 'corner-twist'],
  ['邊塊翻轉', () => swap(solvedState(), EDGE_FACELETS[0][0], EDGE_FACELETS[0][1]), 'edge-flip'],
  ['兩顆邊塊對調', () => {
    const s = solvedState(), x = s.slice(), [a, b] = [EDGE_FACELETS[0], EDGE_FACELETS[1]];
    x[a[0]] = s[b[0]]; x[a[1]] = s[b[1]]; x[b[0]] = s[a[0]]; x[b[1]] = s[a[1]];
    return x;
  }, 'parity'],
];

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export const CHECKS: Check[] = [
  {
    name: '防呆：合法狀態可通過',
    async run() {
      if (!validateCube(solvedState()).ok) throw new Error('已復原狀態被擋下');
      for (let k = 0; k < 50; k++) {
        const f = randomFacelets();
        const r = validateCube(fromFaceletString(f));
        if (!r.ok) throw new Error(`隨機狀態被擋下：${r.errors[0].message}`);
      }
      return '已復原＋50 組隨機狀態皆通過';
    },
  },
  {
    name: '防呆：不合法狀態會被擋下',
    async run() {
      for (const [label, make, code] of INVALID_CASES) {
        const r = validateCube(make());
        if (r.ok) throw new Error(`「${label}」沒有被擋下`);
        if (!r.errors.some((e) => e.code === code)) throw new Error(`「${label}」錯誤類型不符：${r.errors.map((e) => e.code).join(',')}`);
      }
      return `${INVALID_CASES.length} 種錯誤皆正確擋下`;
    },
  },
  {
    name: '色彩辨識：模擬不同光線',
    async run() {
      const rand = rng(2024);
      const lights: [string, number, RGB][] = [['白光', 1, [1, 1, 1]], ['偏暗', 0.6, [1, 1, 1]], ['黃光', 0.95, [1.05, 0.95, 0.75]]];
      let total = 0;
      for (const [name, gain, tint] of lights) {
        for (let k = 0; k < 10; k++) {
          const truth = fromFaceletString(scrambledFacelets(rand)) as Color[];
          const samples = truth.map((c) => REFERENCE_RGB[c].map((v, i) => Math.max(0, Math.min(255, v * gain * tint[i] + (rand() - 0.5) * 30))) as RGB);
          const got = classifyStickers(samples).colors;
          const wrong = got.filter((c, i) => c !== truth[i]).length;
          if (wrong) throw new Error(`${name}第 ${k + 1} 組辨識錯 ${wrong} 格`);
          total++;
        }
      }
      return `${total} 組模擬拍攝全部辨識正確`;
    },
  },
  {
    name: '求解：隨機打亂皆能復原',
    async run(d) {
      const n = d.randomCount ?? 20;
      let maxLen = 0;
      for (let k = 0; k < n; k++) {
        const f = randomFacelets();
        const moves = await d.solve(f, { shortenMs: 100 }); // 只驗證正確性，縮短時限設小以加快檢測
        if (!verifySolution(f, moves)) throw new Error(`第 ${k + 1} 組解法套用後未復原`);
        if (moves.length > 22) throw new Error(`第 ${k + 1} 組步數 ${moves.length} 超過 22`);
        maxLen = Math.max(maxLen, moves.length);
      }
      return `${n} 組全部復原，最長 ${maxLen} 步`;
    },
  },
  {
    name: '求解：輕度打亂不繞遠路',
    async run(d) {
      // 打亂幾步，解法就不應超過幾步，且不能有「已復原後還繼續轉」或繞圈的多餘轉動
      const cases = ['R', "U'", 'F2', "R U", "R' F L", "R U R' U'", "R' B L2 U' B R B"];
      for (const alg of cases) {
        const f = new Cube().move(alg).asString();
        const moves = await d.solve(f);
        if (!verifySolution(f, moves)) throw new Error(`打亂 ${alg} 的解法未復原`);
        const n = alg.split(' ').length;
        if (moves.length > n) throw new Error(`打亂 ${alg}（${n} 步）的解法有 ${moves.length} 步：${moves.join(' ')}`);
      }
      return `${cases.length} 組輕度打亂，解法步數皆不超過打亂步數`;
    },
  },
  {
    name: '步驟畫面：逐步狀態與重置',
    async run(d) {
      const start = fromFaceletString(randomFacelets());
      const moves = await d.solve(toFaceletString(start));
      const states = statesAlong(start, moves);
      if (states.length !== moves.length + 1) throw new Error('逐步狀態數量不符');
      if (toFaceletString(states.at(-1)!) !== toFaceletString(solvedState())) throw new Error('最後一步不是復原狀態');
      if (invertMoves(invertMoves(moves)).join(' ') !== moves.join(' ')) throw new Error('反向公式不可逆');
      return `${moves.length} 步，第 0～${moves.length} 步狀態正確，最後為復原狀態`;
    },
  },
  {
    name: '環境：相機 API',
    async run(d) {
      if (!d.browser) return '（非瀏覽器環境，略過）';
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('此瀏覽器不支援相機，請改用「改用照片」功能');
      if (!window.isSecureContext) throw new Error('非 HTTPS 環境，相機無法使用');
      return '支援 getUserMedia（實際權限於掃描時詢問）';
    },
  },
  {
    name: '環境：3D 動畫元件',
    async run(d) {
      if (!d.browser) return '（非瀏覽器環境，略過）';
      const { TwistyPlayer } = await import('cubing/twisty');
      if (typeof TwistyPlayer !== 'function') throw new Error('TwistyPlayer 載入失敗');
      return '已載入';
    },
  },
  {
    name: '環境：離線（Service Worker）',
    async run(d) {
      if (!d.browser) return '（非瀏覽器環境，略過）';
      if (!('serviceWorker' in navigator)) throw new Error('不支援 Service Worker，無法離線使用');
      const reg = await navigator.serviceWorker.getRegistration();
      return reg ? '已註冊，可離線使用' : '尚未註冊（開發模式正常；正式網址第一次開啟後才會註冊）';
    },
  },
];

export async function runChecks(d: CheckDeps, onResult?: (r: CheckResult, i: number) => void): Promise<CheckResult[]> {
  const out: CheckResult[] = [];
  for (const [i, c] of CHECKS.entries()) {
    let r: CheckResult;
    try {
      r = { name: c.name, pass: true, detail: await c.run(d) };
    } catch (e) {
      r = { name: c.name, pass: false, detail: e instanceof Error ? e.message : String(e) };
    }
    out.push(r);
    onResult?.(r, i);
  }
  return out;
}
