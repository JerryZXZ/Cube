// 編輯畫面：逐格修改顏色＋即時防呆驗證，驗證通過才能開始解題
import type { ScreenRenderer } from '../app';
import { COLORS, COLOR_INFO, emptyState, fromFaceletString, isCenter, toFaceletString, type Color } from '../cube/model';
import { validateCube } from '../cube/validate';
import { randomFacelets } from '../solver/solve';
import { clear, h } from './dom';
import { renderNet } from './net';

export const renderEdit: ScreenRenderer = (root, app) => {
  let brush: Color = 'W';
  let busy = false;

  const netBox = h('div', { class: 'net-box' });
  const palette = h('div', { class: 'palette', role: 'radiogroup', 'aria-label': '選擇顏色' });
  const counts = h('div', { class: 'counts', 'data-testid': 'counts' });
  const status = h('div', { class: 'status', 'aria-live': 'polite', 'data-testid': 'validation' });
  const solveBtn = h('button', { type: 'button', class: 'btn btn--primary btn--big', 'data-testid': 'solve' }, '開始解題');
  const msg = h('p', { class: 'msg', 'aria-live': 'polite', 'data-testid': 'solve-msg' });

  function paint(i: number) {
    if (isCenter(i) || busy) return;
    const s = app.state.colors;
    // 點同色格子＝清除，方便改錯
    s[i] = s[i] === brush ? null : brush;
    app.state.moves = undefined;
    refresh();
  }

  function refresh() {
    const colors = app.state.colors;
    const result = validateCube(colors);
    const highlight = new Set(result.errors.flatMap((e) => e.stickers));

    clear(netBox);
    netBox.append(renderNet(colors, { onSticker: paint, highlight }));

    clear(palette);
    for (const c of COLORS) {
      palette.append(
        h('button', {
          type: 'button',
          role: 'radio',
          'aria-checked': String(c === brush),
          'aria-label': `${COLOR_INFO[c].name}色`,
          class: `swatch${c === brush ? ' swatch--on' : ''}`,
          style: `background:${COLOR_INFO[c].hex}`,
          'data-color': c,
          onclick: () => { brush = c; refresh(); },
        }, COLOR_INFO[c].name),
      );
    }

    clear(counts);
    for (const c of COLORS) {
      const n = colors.filter((x) => x === c).length;
      counts.append(h('span', { class: `count${n === 9 ? ' count--ok' : n > 9 ? ' count--bad' : ''}` },
        h('i', { style: `background:${COLOR_INFO[c].hex}` }), `${n}/9`));
    }

    clear(status);
    if (result.ok) {
      status.className = 'status status--ok';
      status.append('✅ 顏色檢查通過，可以開始解題');
    } else {
      status.className = 'status status--bad';
      status.append(h('strong', {}, '⚠️ 尚無法解題：'), h('ul', {}, ...result.errors.map((e) => h('li', { 'data-code': e.code }, e.message))));
    }
    solveBtn.disabled = !result.ok || busy;
  }

  solveBtn.addEventListener('click', async () => {
    if (!validateCube(app.state.colors).ok || busy) return; // 防呆：雙重確認
    busy = true;
    refresh();
    msg.textContent = '計算中…（第一次使用需幾秒鐘準備）';
    try {
      app.state.moves = await app.solver.solve(toFaceletString(app.state.colors));
      app.state.step = 0;
      app.go('solve');
    } catch (e) {
      msg.textContent = `求解失敗：${e instanceof Error ? e.message : e}`;
      busy = false;
      refresh();
    }
  });

  root.append(
    h('header', { class: 'top' },
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => app.go('home') }, '← 首頁'),
      h('h1', {}, '編輯顏色'),
    ),
    h('main', { class: 'stack' },
      h('p', { class: 'hint' }, '先選顏色，再點格子填色；點到同色格子會清除。中心塊決定方向，不能修改。'),
      palette,
      netBox,
      counts,
      status,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', 'data-testid': 'rescan', onclick: () => app.go('scan') }, '📷 重新拍照'),
        h('button', { type: 'button', class: 'btn', 'data-testid': 'clear-all', onclick: () => {
          app.state.colors = emptyState();
          app.state.moves = undefined;
          refresh();
        } }, '全部清除'),
        h('button', { type: 'button', class: 'btn', 'data-testid': 'random', onclick: () => {
          app.state.colors = fromFaceletString(randomFacelets());
          app.state.moves = undefined;
          refresh();
        } }, '🎲 隨機範例'),
      ),
      solveBtn,
      msg,
    ),
  );
  refresh();
};
