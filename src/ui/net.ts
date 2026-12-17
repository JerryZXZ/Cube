// 魔術方塊展開圖（十字形）
//          U
//     L  F  R  B
//          D
import { COLOR_INFO, FACES, FACE_INFO, isCenter, type CubeColors, type Face } from '../cube/model';
import { stickerLabel } from '../cube/validate';
import { h } from './dom';

const FACE_POS: Record<Face, [col: number, row: number]> = {
  U: [3, 0], L: [0, 3], F: [3, 3], R: [6, 3], B: [9, 3], D: [3, 6],
};

export interface NetOptions {
  onSticker?: (index: number) => void;
  highlight?: Set<number>;
  /** 中心塊是否可點（預設不可，中心塊決定方向） */
  centersEditable?: boolean;
  compact?: boolean;
}

export function renderNet(colors: CubeColors, opts: NetOptions = {}): HTMLElement {
  const grid = h('div', { class: `net${opts.compact ? ' net--compact' : ''}`, role: 'group', 'aria-label': '魔術方塊展開圖' });
  FACES.forEach((face, fi) => {
    const [c0, r0] = FACE_POS[face];
    grid.append(
      h('div', {
        class: 'net__label',
        style: `grid-column:${c0 + 1}/span 3;grid-row:${r0 + 1}/span 3`,
        'aria-hidden': 'true',
      }, FACE_INFO[face].name),
    );
    for (let k = 0; k < 9; k++) {
      const i = fi * 9 + k;
      const c = colors[i];
      const locked = isCenter(i) && !opts.centersEditable;
      const cls = ['sticker', c ? `sticker--${c}` : 'sticker--empty', opts.highlight?.has(i) ? 'sticker--error' : '', locked ? 'sticker--center' : '']
        .filter(Boolean)
        .join(' ');
      const style = `grid-column:${c0 + (k % 3) + 1};grid-row:${r0 + Math.floor(k / 3) + 1}` + (c ? `;background:${COLOR_INFO[c].hex}` : '');
      const label = `${stickerLabel(i)}：${c ? COLOR_INFO[c].name + '色' : '未填'}${locked ? '（中心塊）' : ''}`;
      const el = opts.onSticker
        ? h('button', { type: 'button', class: cls, style, 'aria-label': label, 'data-index': i, disabled: locked, onclick: () => opts.onSticker!(i) })
        : h('div', { class: cls, style, 'aria-label': label, 'data-index': i, role: 'img' });
      grid.append(el);
    }
  });
  return grid;
}
