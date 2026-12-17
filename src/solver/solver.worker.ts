// 求解 Worker：查表初始化與求解都在背景執行緒，不卡畫面
import { initSolver, solveFacelets, verifySolution, type SolveOptions } from './solve';

export type SolverRequest = { id: number; type: 'init' } | { id: number; type: 'solve'; facelets: string; options?: SolveOptions };
export type SolverResponse =
  | { id: number; ok: true; moves?: string[] }
  | { id: number; ok: false; error: string };

self.onmessage = (ev: MessageEvent<SolverRequest>) => {
  const req = ev.data;
  try {
    if (req.type === 'init') {
      initSolver();
      self.postMessage({ id: req.id, ok: true } satisfies SolverResponse);
      return;
    }
    const moves = solveFacelets(req.facelets, req.options);
    if (!verifySolution(req.facelets, moves)) throw new Error('解法驗證失敗：套用後未復原');
    self.postMessage({ id: req.id, ok: true, moves } satisfies SolverResponse);
  } catch (e) {
    self.postMessage({ id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) } satisfies SolverResponse);
  }
};
