// 產生 PWA 圖示（不依賴任何圖形套件）：深色底＋3×3 彩色方格
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BG = [27, 31, 39];
const COLORS = [
  [255, 255, 255], [183, 18, 52], [0, 155, 72],
  [255, 213, 0], [0, 70, 173], [255, 88, 0],
  [0, 155, 72], [255, 255, 255], [183, 18, 52],
];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const pad = Math.round(size * 0.16);          // 留邊，maskable 安全區
  const cell = (size - pad * 2) / 3;
  const gap = Math.max(2, Math.round(cell * 0.08));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let rgb = BG;
      const gx = x - pad, gy = y - pad;
      if (gx >= 0 && gy >= 0 && gx < cell * 3 && gy < cell * 3) {
        const cx = Math.floor(gx / cell), cy = Math.floor(gy / cell);
        const ix = gx - cx * cell, iy = gy - cy * cell;
        if (ix > gap && iy > gap && ix < cell - gap && iy < cell - gap) rgb = COLORS[cy * 3 + cx];
      }
      raw.set(rgb, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(`public/icons/${name}`, png(size));
  console.log(`public/icons/${name}`);
}
