// 產生 App 圖示 1024×1024：32×32 像素畫，每格放大 32 倍（藍天＋草地＋黃色米克斯）
// 用法：node tools/make-icon.mjs（需要 playwright；沒有就借 wordfridge 的）
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
let pw;
try { pw = await import('playwright'); } catch { pw = await import('file:///C:/Projects/wordfridge/node_modules/playwright/index.mjs'); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const b = await pw.chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
await p.goto(pathToFileURL(path.join(root, 'tools', 'templates.html')).href);
const dataUrl = await p.evaluate(() => {
  const L = 32, S = 32;
  const c = document.createElement('canvas'); c.width = L; c.height = L;
  const g = c.getContext('2d');
  g.fillStyle = '#cfe9f0'; g.fillRect(0, 0, L, L);
  g.fillStyle = '#9cc79a'; for (let x = 0; x < L; x++) { const h = 3 + Math.round(1.5 * Math.sin(x / 4) + Math.sin(x / 1.7)); g.fillRect(x, 13 - h, 1, h); }
  g.fillStyle = '#8ccf6e'; g.fillRect(0, 13, L, L - 13);
  [[3, 26], [27, 22], [6, 18], [24, 28], [14, 29]].forEach(([x, y]) => { g.fillStyle = '#5fa149'; g.fillRect(x, y, 1, 1); g.fillRect(x + 2, y, 1, 1); g.fillRect(x + 1, y - 1, 1, 1); });
  [[4, 21, '#ffffff'], [28, 25, '#ffd84a'], [9, 28, '#ff9fb0']].forEach(([x, y, col]) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); });
  const t = { shape: 'adult', size: 'MEDIUM', ear: 'erect', tail: 'curl', fluffy: false, shortSnout: false, pattern: 'solid', main: '黃', second: null, seed: 3 };
  const f = DogSprite.frames(t);
  const bx = Math.round((L - (f.bbox.x1 - f.bbox.x0 + 1)) / 2) - f.bbox.x0;
  const by = 28 - DogSprite.FOOT;
  g.drawImage(f.stand, bx, by);
  const out = document.createElement('canvas'); out.width = L * S; out.height = L * S;
  const o = out.getContext('2d'); o.imageSmoothingEnabled = false; o.drawImage(c, 0, 0, L * S, L * S);
  return out.toDataURL('image/png');
});
const fs = await import('node:fs');
const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
for (const f of ['resources/icon.png', 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png']) fs.writeFileSync(path.join(root, f), buf);
console.log('icon written', buf.length, 'bytes');
await b.close();
