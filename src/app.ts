// App 狀態與畫面切換（單頁、不使用路由，避免 iOS 主畫面 PWA 換頁時相機串流中斷的已知問題）
import { emptyState, type CubeColors } from './cube/model';
import { SolverClient } from './solver/client';

export type Screen = 'home' | 'scan' | 'edit' | 'solve' | 'selftest';

export interface AppState {
  colors: CubeColors;
  /** 求解後的步驟；undefined 表示尚未求解 */
  moves?: string[];
  step: number;
}

export interface App {
  state: AppState;
  solver: SolverClient;
  go(screen: Screen): void;
  /** 重置為初始狀態，回到首頁開始下一輪 */
  reset(): void;
}

export type ScreenRenderer = (root: HTMLElement, app: App) => void | (() => void);

export function createApp(root: HTMLElement, screens: Record<Screen, ScreenRenderer>): App {
  let dispose: (() => void) | void;
  const app: App = {
    state: { colors: emptyState(), step: 0 },
    solver: new SolverClient(),
    go(screen) {
      dispose?.();
      root.replaceChildren();
      root.dataset.screen = screen;
      dispose = screens[screen](root, app);
      window.scrollTo(0, 0);
    },
    reset() {
      app.state = { colors: emptyState(), step: 0 };
      app.go('home');
    },
  };
  return app;
}
