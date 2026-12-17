// 主執行緒端的求解器介面（Promise 包裝 Worker 訊息）
import type { SolveOptions } from './solve';
import type { SolverRequest, SolverResponse } from './solver.worker';

type RequestBody = SolverRequest extends infer T ? (T extends SolverRequest ? Omit<T, 'id'> : never) : never;
type Pending ={ resolve: (moves: string[]) => void; reject: (e: Error) => void };

export class SolverClient {
  private worker: Worker;
  private seq = 0;
  private pending = new Map<number, Pending>();
  private readyPromise: Promise<void>;

  constructor() {
    this.worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev: MessageEvent<SolverResponse>) => {
      const res = ev.data;
      const p = this.pending.get(res.id);
      if (!p) return;
      this.pending.delete(res.id);
      if (res.ok) p.resolve(res.moves ?? []);
      else p.reject(new Error(res.error));
    };
    this.worker.onerror = (ev) => {
      const err = new Error(`求解器錯誤：${ev.message}`);
      for (const p of this.pending.values()) p.reject(err);
      this.pending.clear();
    };
    // 一建立就開始建查表，使用者掃描/編輯期間就能準備好
    this.readyPromise = this.send({ type: 'init' }).then(() => undefined);
  }

  private send(req: RequestBody): Promise<string[]> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...req, id } as SolverRequest);
    });
  }

  ready(): Promise<void> {
    return this.readyPromise;
  }

  async solve(facelets: string, options?: SolveOptions): Promise<string[]> {
    await this.readyPromise;
    return this.send({ type: 'solve', facelets, options });
  }
}
