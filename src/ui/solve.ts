// 解題畫面：步驟清單＋3D 動畫逐步示範＋2D 展開圖同步，完成後可重置進行下一輪
// 游標 cur（0..N）＝已經轉完幾步：
//   cur = 0：第 0 步（初始狀態），還沒轉，3D 與展開圖都顯示目前方塊的樣子
//   cur ≥ 1：第 cur 步，3D 動畫播放 moves[cur-1]（從狀態 cur-1 轉到 cur），展開圖顯示轉完後的狀態 cur
//   cur = N：最後一步轉完，顯示完成
import type { ScreenRenderer } from '../app';
import { describeMove, invertMoves, statesAlong } from '../cube/notation';
import { clear, h } from './dom';
import { renderNet } from './net';

type Player = HTMLElement & {
  alg: string;
  experimentalSetupAlg: string;
  timestamp: string | number;
  play(): void;
  pause(): void;
};

const STEP_MS = 1400; // 自動播放時每步間隔

export const renderSolve: ScreenRenderer = (root, app) => {
  const moves = app.state.moves;
  if (!moves) {
    app.go('edit');
    return;
  }
  const N = moves.length;
  const states = statesAlong(app.state.colors, moves);
  const inverse = invertMoves(moves);
  let cur = Math.min(app.state.step, N);
  let autoTimer: number | undefined;
  let player: Player | undefined;
  let disposed = false;

  const playerBox = h('div', { class: 'player-box', 'data-testid': 'player' }, h('span', { class: 'hint' }, '載入 3D 方塊中…'));
  const now = h('div', { class: 'step-now', 'aria-live': 'polite', 'data-testid': 'step-now' });
  const counter = h('div', { class: 'step-counter', 'data-testid': 'step-counter' });
  const list = h('ol', { class: 'moves', 'aria-label': '解題步驟' });
  const netTitle = h('h2', {});
  const netBox = h('div', { class: 'net-box', 'data-testid': 'step-net' });
  const prevBtn = h('button', { type: 'button', class: 'btn', 'data-testid': 'prev', onclick: () => { stopAuto(); go(cur - 1, true); } }, '⏮ 上一步');
  const replayBtn = h('button', { type: 'button', class: 'btn', 'data-testid': 'replay', onclick: () => { stopAuto(); go(cur, true); } }, '🔁 重播');
  const nextBtn = h('button', { type: 'button', class: 'btn btn--primary', 'data-testid': 'next', onclick: () => { stopAuto(); go(cur + 1, true); } }, '下一步 ⏭');
  const autoBtn = h('button', { type: 'button', class: 'btn', 'data-testid': 'auto', onclick: () => (autoTimer ? stopAuto() : startAuto()) }, '▶ 自動');
  const doneBanner = h('div', { class: 'done-banner', 'data-testid': 'done', hidden: true }, '🎉 完成！方塊已復原');

  function syncPlayer(animate: boolean) {
    if (!player) return;
    player.pause();
    if (cur === 0) {
      // 初始狀態：不轉動
      player.experimentalSetupAlg = inverse.join(' ');
      player.alg = '';
      player.timestamp = 'start';
      return;
    }
    // 第 cur 步：從狀態 cur-1 轉 moves[cur-1]；不播動畫時直接顯示轉完的樣子
    player.experimentalSetupAlg = [...inverse, ...moves!.slice(0, cur - 1)].join(' ');
    player.alg = moves![cur - 1];
    player.timestamp = animate ? 'start' : 'end';
    if (animate) requestAnimationFrame(() => !disposed && player?.play());
  }

  function go(c: number, animate: boolean) {
    cur = Math.max(0, Math.min(N, c));
    app.state.step = cur;
    syncPlayer(animate);
    render();
  }

  function startAuto() {
    if (cur >= N) go(0, false); // 已完成時從頭再播一次
    autoBtn.textContent = '⏸ 暫停';
    const tick = () => {
      if (disposed) return;
      go(cur + 1, true);
      if (cur >= N) return stopAuto();
      autoTimer = window.setTimeout(tick, STEP_MS);
    };
    tick();
  }

  function stopAuto() {
    if (autoTimer) window.clearTimeout(autoTimer);
    autoTimer = undefined;
    autoBtn.textContent = '▶ 自動';
  }

  function render() {
    clear(now);
    if (N === 0) {
      now.append(h('div', { class: 'move' }, '—'), h('div', { class: 'desc' }, '方塊已經是復原狀態，不需要轉動'));
    } else if (cur === 0) {
      now.append(
        h('div', { class: 'move', 'data-testid': 'current-move' }, '起點'),
        h('div', { class: 'desc', 'data-testid': 'current-desc' }, '這是目前方塊的樣子。拿好方塊（白上綠前）後按「下一步」開始'),
      );
    } else {
      now.append(
        h('div', { class: 'move', 'data-testid': 'current-move' }, moves![cur - 1]),
        h('div', { class: 'desc', 'data-testid': 'current-desc' }, describeMove(moves![cur - 1])),
      );
    }
    counter.textContent = N === 0 ? '共 0 步' : `第 ${cur} / ${N} 步${cur === 0 ? '（初始狀態）' : cur === N ? '（已完成）' : ''}`;

    clear(list);
    moves!.forEach((mv, i) => {
      const step = i + 1;
      list.append(h('li', { class: step < cur ? 'done' : step === cur ? 'now' : '' },
        h('button', {
          type: 'button',
          'aria-label': `第 ${step} 步 ${mv}：${describeMove(mv)}`,
          'aria-current': step === cur ? 'step' : undefined,
          onclick: () => { stopAuto(); go(step, true); },
        }, mv)));
    });

    netTitle.textContent = cur === 0 ? '目前方塊的樣子（第 0 步）' : cur === N ? '完成狀態' : `轉完第 ${cur} 步後的樣子`;
    clear(netBox);
    netBox.append(renderNet(states[cur], { compact: true }));

    prevBtn.disabled = cur <= 0;
    nextBtn.disabled = cur >= N;
    replayBtn.disabled = cur === 0;
    autoBtn.disabled = N === 0;
    doneBanner.hidden = cur < N;
  }

  root.append(
    h('header', { class: 'top' },
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => { stopAuto(); app.go('edit'); } }, '← 修改顏色'),
      h('h1', {}, `解題步驟（共 ${N} 步）`),
    ),
    h('main', { class: 'stack' },
      h('p', { class: 'hint' }, '全程保持白色中心朝上、綠色中心朝向自己。「順時針」是指正對那一面看時的方向。'),
      playerBox,
      now,
      counter,
      h('div', { class: 'controls' }, prevBtn, replayBtn, nextBtn, autoBtn),
      doneBanner,
      list,
      h('section', { class: 'card' }, netTitle, netBox),
      h('button', { type: 'button', class: 'btn btn--danger btn--big', 'data-testid': 'reset', onclick: () => { stopAuto(); app.reset(); } }, '🔄 重置，開始下一輪'),
    ),
  );
  go(cur, false);

  // 3D 元件較大，延遲載入
  import('cubing/twisty')
    .then(({ TwistyPlayer }) => {
      if (disposed) return;
      player = new TwistyPlayer({
        puzzle: '3x3x3',
        controlPanel: 'none',
        background: 'none',
        hintFacelets: 'floating',
        tempoScale: 1.5,
      }) as unknown as Player;
      clear(playerBox);
      playerBox.append(player);
      syncPlayer(false);
    })
    .catch(() => {
      clear(playerBox);
      playerBox.append(h('p', { class: 'hint' }, '3D 動畫載入失敗，請參考下方步驟與展開圖。'));
    });

  return () => {
    disposed = true;
    stopAuto();
  };
};
