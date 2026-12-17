import type { ScreenRenderer } from '../app';
import { emptyState } from '../cube/model';
import { h } from './dom';

export const renderHome: ScreenRenderer = (root, app) => {
  root.append(
    h('header', { class: 'top' }, h('h1', {}, '魔術方塊解題')),
    h('main', { class: 'stack' },
      h('p', { class: 'lead' }, '拍下方塊六個面，或手動填入顏色，系統會算出最短約 20 步內的解法，並一步一步示範怎麼轉。'),
      h('section', { class: 'card' },
        h('h2', {}, '拿方塊的方式'),
        h('p', {}, '整個過程請固定：', h('strong', {}, '白色中心朝上、綠色中心朝向自己'), '（紅色中心在右手邊）。'),
      ),
      h('button', { type: 'button', class: 'btn btn--primary btn--big', 'data-testid': 'go-scan', onclick: () => {
        app.state = { colors: emptyState(), step: 0 };
        app.go('scan');
      } }, '📷 拍照掃描'),
      h('button', { type: 'button', class: 'btn btn--big', 'data-testid': 'go-edit', onclick: () => {
        app.state = { colors: emptyState(), step: 0 };
        app.go('edit');
      } }, '✏️ 手動輸入顏色'),
      h('button', { type: 'button', class: 'btn btn--ghost', 'data-testid': 'go-selftest', onclick: () => app.go('selftest') }, '🧪 功能自我檢測'),
    ),
  );
};
