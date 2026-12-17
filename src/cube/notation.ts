// 轉動記號：解析、中文說明、反向公式、逐步套用
import Cube from '../vendor/cubejs/cube.js';
import { FACE_INFO, centersOf, fromFaceletString, toFaceletString, type CubeColors, type Face } from './model';

const MOVE_RE = /^([URFDLB])(2|')?$/;

export interface MoveInfo {
  move: string;
  face: Face;
  /** 1 = 順時針 90°、-1 = 逆時針 90°、2 = 180° */
  turns: 1 | -1 | 2;
}

export function parseMove(move: string): MoveInfo {
  const m = MOVE_RE.exec(move);
  if (!m) throw new Error(`無法辨識的轉動記號：${move}`);
  return { move, face: m[1] as Face, turns: m[2] === '2' ? 2 : m[2] === "'" ? -1 : 1 };
}

/** 例：R → 「右面 順時針 90°」、U' → 「上面 逆時針 90°」、F2 → 「前面 轉 180°」 */
export function describeMove(move: string): string {
  const { face, turns } = parseMove(move);
  const dir = turns === 2 ? '轉 180°' : turns === 1 ? '順時針 90°' : '逆時針 90°';
  return `${FACE_INFO[face].name}面 ${dir}`;
}

export function invertMoves(moves: string[]): string[] {
  return moves
    .slice()
    .reverse()
    .map((mv) => {
      const { face, turns } = parseMove(mv);
      return turns === 2 ? `${face}2` : turns === 1 ? `${face}'` : face;
    });
}

/** 回傳「第 0 步（初始）到第 N 步（完成）」每一步的顏色狀態，共 moves.length + 1 個 */
export function statesAlong(colors: CubeColors, moves: string[]): CubeColors[] {
  const centers = centersOf(colors);
  const cube = Cube.fromString(toFaceletString(colors));
  const out: CubeColors[] = [colors.slice()];
  for (const mv of moves) {
    cube.move(mv);
    out.push(fromFaceletString(cube.asString(), centers));
  }
  return out;
}
