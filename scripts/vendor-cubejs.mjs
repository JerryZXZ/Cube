// 將 cubejs（MIT）的 lib/cube.js + lib/solve.js 轉成單一 ESM 檔放入 src/vendor/cubejs。
// 原因：cubejs@1.3.2 誤將 npm@6 列為執行期依賴，安裝會帶入 58 個已知漏洞；改為 vendor 原始碼。
// 用法：npm i --no-save cubejs@1.3.2 && node scripts/vendor-cubejs.mjs
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { applyCubejsPatches } from './cubejs-patches.mjs';
const src = 'node_modules/cubejs';
const fix = (code) => code.replace(/\.call\(this\)/g, '.call(__ctx)').replace(/this\.Cube \|\| require\('\.\/cube'\)/, '__ctx.Cube');
const cube = fix(readFileSync(`${src}/lib/cube.js`, 'utf8'));
const solve = applyCubejsPatches(fix(readFileSync(`${src}/lib/solve.js`, 'utf8')));
if (/require\(/.test(cube + solve)) throw new Error('仍有 require 未處理');
const header = `// @ts-nocheck\n// Vendored from cubejs@1.3.2 (MIT) — https://github.com/ldez/cubejs\n// 由 scripts/vendor-cubejs.mjs 產生，請勿手動修改。已套用 scripts/cubejs-patches.mjs 的修正。\nconst module = undefined;\nconst __ctx = {};\n`;
writeFileSync('src/vendor/cubejs/cube.js', `${header}${cube}\n${solve}\nexport default __ctx.Cube;\n`);
copyFileSync(`${src}/LICENSE`, 'src/vendor/cubejs/LICENSE');
console.log('vendored cubejs -> src/vendor/cubejs/cube.js');
