// cubejs@1.3.2 型別宣告（只列出本專案用到的 API）
declare class Cube {
  constructor(other?: Cube);
  static fromString(facelets: string): Cube;
  static random(): Cube;
  static initSolver(): void;
  /** [本專案修正] 搜尋時限（Date.now() 毫秒，0 表示不限）；超時時 solve() 丟出 Error('SearchTimeout') */
  static searchDeadline: number;
  static inverse(alg: string): string;
  static scramble(): string;
  asString(): string;
  clone(): Cube;
  isSolved(): boolean;
  move(alg: string): Cube;
  randomize(): Cube;
  /** Kociemba 兩階段求解，回傳如 "R U' F2" 的字串；已復原時回傳空字串；maxDepth 內找不到解回傳 null（本專案修正） */
  solve(maxDepth?: number): string | null;
}
export default Cube;
