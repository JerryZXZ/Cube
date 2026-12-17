// 掃描畫面：依序拍 6 面（相機或上傳照片），辨識顏色後進入編輯畫面確認
import type { ScreenRenderer } from '../app';
import { classifyStickers } from '../color/classify';
import { rgbCss, type RGB } from '../color/colorspace';
import { sampleFace } from '../color/sampler';
import { COLOR_INFO, STANDARD_CENTERS, faceIndex, type Face } from '../cube/model';
import { clear, h } from './dom';

interface FaceStep {
  face: Face;
  title: string;
  how: string;
}

/** 拍攝順序與方塊拿法（以標準配色、白上綠前為基準，對應 Kociemba 每面的格子方向） */
export const SCAN_STEPS: FaceStep[] = [
  { face: 'F', title: '前面（綠）', how: '白色朝上，綠色中心面對鏡頭。' },
  { face: 'R', title: '右面（紅）', how: '整顆方塊向左轉 90°：紅色中心面對鏡頭，白色仍朝上。' },
  { face: 'B', title: '後面（藍）', how: '再向左轉 90°：藍色中心面對鏡頭，白色仍朝上。' },
  { face: 'L', title: '左面（橘）', how: '再向左轉 90°：橘色中心面對鏡頭，白色仍朝上。' },
  { face: 'U', title: '上面（白）', how: '轉回綠色朝自己，再把上面往自己翻下來：白色中心面對鏡頭，藍色在畫面上方。' },
  { face: 'D', title: '下面（黃）', how: '轉回白上綠前，再把下面往前翻上來：黃色中心面對鏡頭，綠色在畫面上方。' },
];

export const renderScan: ScreenRenderer = (root, app) => {
  const samples: (RGB[] | undefined)[] = new Array(6).fill(undefined);
  let cur = 0;
  let stream: MediaStream | undefined;
  let disposed = false;

  const video = h('video', { playsinline: true, muted: true, autoplay: true, 'aria-label': '相機畫面' });
  video.muted = true; // iOS 需以屬性設定才能自動播放
  const camMsg = h('div', { class: 'camera__msg', 'aria-live': 'polite' }, '正在開啟相機…');
  const overlay = h('div', { class: 'grid-overlay', 'aria-hidden': 'true' }, ...Array.from({ length: 9 }, () => h('span', {}, h('i'))));
  const camera = h('div', { class: 'camera' }, video, overlay, camMsg);
  const stepsBar = h('div', { class: 'scan-steps' });
  const guide = h('div', { class: 'face-guide' });
  const preview = h('div', { class: 'preview-row', 'data-testid': 'scan-preview' });
  const captureBtn = h('button', { type: 'button', class: 'btn btn--primary btn--big', 'data-testid': 'capture', disabled: true }, '📸 拍這一面');
  const fileInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, 'data-testid': 'upload' });
  const uploadBtn = h('button', { type: 'button', class: 'btn', onclick: () => fileInput.click() }, '🖼️ 改用照片');
  const backBtn = h('button', { type: 'button', class: 'btn', 'data-testid': 'scan-back', onclick: () => go(cur - 1) }, '↩︎ 重拍上一面');
  const msg = h('p', { class: 'msg', 'aria-live': 'polite', 'data-testid': 'scan-msg' });

  function go(i: number) {
    cur = Math.max(0, Math.min(5, i));
    render();
  }

  function render() {
    clear(stepsBar);
    SCAN_STEPS.forEach((_, i) => {
      stepsBar.append(h('div', { class: `scan-step${samples[i] ? ' scan-step--done' : ''}${i === cur ? ' scan-step--on' : ''}` }, `${samples[i] ? '✓ ' : ''}${i + 1}`));
    });
    const step = SCAN_STEPS[cur];
    const centerHex = COLOR_INFO[STANDARD_CENTERS[step.face]].hex;
    clear(guide);
    guide.append(
      h('div', { class: 'mini', 'aria-hidden': 'true' }, ...Array.from({ length: 9 }, (_, k) => h('span', { style: k === 4 ? `background:${centerHex}` : '' }))),
      h('div', {},
        h('h2', { 'data-testid': 'scan-title' }, `第 ${cur + 1}/6 面：${step.title}`),
        h('p', {}, step.how),
        h('p', { class: 'hint' }, '讓方塊剛好填滿白框，9 格中央的虛線框都落在貼紙上。'),
      ),
    );
    clear(preview);
    const s = samples[cur];
    if (s) for (const rgb of s) preview.append(h('span', { class: 'sticker', style: `aspect-ratio:1;background:${rgbCss(rgb)}` }));
    backBtn.disabled = cur === 0;
  }

  function accept(face: RGB[]) {
    samples[cur] = face;
    if (samples.every(Boolean)) return finish();
    const next = samples.findIndex((x) => !x);
    go(next);
    msg.textContent = `已記錄，請拍第 ${next + 1} 面`;
  }

  function finish() {
    // 拍攝順序（F R B L U D）→ Kociemba 順序（U R F D L B）
    const all: RGB[] = new Array(54);
    SCAN_STEPS.forEach((s, i) => samples[i]!.forEach((rgb, k) => (all[faceIndex(s.face) * 9 + k] = rgb)));
    const { colors } = classifyStickers(all);
    app.state.colors = colors;
    app.state.moves = undefined;
    app.go('edit');
  }

  captureBtn.addEventListener('click', () => {
    if (!video.videoWidth) return;
    accept(sampleFace(video, video.videoWidth, video.videoHeight));
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      accept(sampleFace(bmp, bmp.width, bmp.height));
      bmp.close();
    } catch {
      msg.textContent = '讀取照片失敗，請換一張照片再試';
    }
  });

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      camMsg.textContent = '此瀏覽器無法使用相機，請按「改用照片」';
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } },
      });
      if (disposed) return stopCamera();
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      camMsg.textContent = '對準白框後按「拍這一面」';
      captureBtn.disabled = false;
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      camMsg.textContent = name === 'NotAllowedError'
        ? '相機權限被拒絕：請到設定允許相機，或按「改用照片」'
        : '無法開啟相機，請按「改用照片」';
    }
  }

  function stopCamera() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = undefined;
  }

  root.append(
    h('header', { class: 'top' },
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => app.go('home') }, '← 首頁'),
      h('h1', {}, '拍照掃描'),
    ),
    h('main', { class: 'stack' },
      stepsBar,
      guide,
      camera,
      captureBtn,
      h('div', { class: 'row' }, uploadBtn, backBtn,
        h('button', { type: 'button', class: 'btn', onclick: () => app.go('edit') }, '✏️ 改手動輸入')),
      fileInput,
      preview,
      msg,
    ),
  );
  render();
  void startCamera();

  return () => {
    disposed = true;
    stopCamera();
  };
};
