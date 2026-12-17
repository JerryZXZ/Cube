// 自我檢測畫面：在手機上直接驗證各功能是否正常
import type { ScreenRenderer } from '../app';
import { CHECKS, runChecks } from '../selftest/checks';
import { h } from './dom';

export const renderSelftest: ScreenRenderer = (root, app) => {
  const list = h('ul', { class: 'checks', 'data-testid': 'checks' });
  const summary = h('p', { class: 'summary', 'aria-live': 'polite', 'data-testid': 'selftest-summary' }, '檢測中…');
  const items = CHECKS.map((c) => {
    const detail = h('span', { class: 'detail' }, '執行中…');
    const li = h('li', { class: 'check--run' }, h('span', {}, '⏳'), h('div', {}, c.name, detail));
    list.append(li);
    return { li, detail };
  });
  let disposed = false;

  root.append(
    h('header', { class: 'top' },
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => app.go('home') }, '← 首頁'),
      h('h1', {}, '功能自我檢測'),
    ),
    h('main', { class: 'stack' },
      h('p', { class: 'hint' }, '自動驗證防呆、色彩辨識、求解、步驟畫面與執行環境。第一次求解需幾秒鐘準備。'),
      summary,
      list,
    ),
  );

  const t0 = performance.now();
  void runChecks({ solve: (f, o) => app.solver.solve(f, o), browser: true }, (r, i) => {
    if (disposed) return;
    items[i].li.className = r.pass ? 'check--pass' : 'check--fail';
    items[i].li.firstElementChild!.textContent = r.pass ? '✅' : '❌';
    items[i].detail.textContent = r.detail;
  }).then((results) => {
    if (disposed) return;
    const failed = results.filter((r) => !r.pass).length;
    const sec = ((performance.now() - t0) / 1000).toFixed(1);
    summary.textContent = failed ? `❌ ${failed} 項未通過（共 ${results.length} 項，${sec} 秒）` : `✅ 全部 ${results.length} 項通過（${sec} 秒）`;
    summary.dataset.result = failed ? 'fail' : 'pass';
  });

  return () => { disposed = true; };
};
