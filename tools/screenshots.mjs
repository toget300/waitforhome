// App Store 截圖：開真實的 www/ 畫面，用點擊、打字操作介面，資料是農業部開放資料當天的真實清單。
// 用法：node tools/screenshots.mjs            全部（6.3 × zh-Hant）
//       node tools/screenshots.mjs --frame-only  只重做標題（用現有的 raw 畫面）
// 輸出：App 畫面 screenshots/raw/6.3/zh-Hant/*.png；加上標題的商店截圖 screenshots/6.3/zh-Hant/01-….png（上傳這個）
//   6.3 = 402×874 @3x → 1206×2622
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

let chromium;
try { ({ chromium } = await import('playwright')); }
catch { ({ chromium } = await import('file:///C:/Projects/wordfridge/node_modules/playwright/index.mjs')); }

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'www');
const [W, H] = [402, 874], SCALE = 3, SIZE = '6.3', LANG = 'zh-Hant';
const flags = process.argv.slice(2);
const RAW = path.join(ROOT, 'screenshots', 'raw', SIZE, LANG), OUT = path.join(ROOT, 'screenshots', SIZE, LANG);

/* ---- 靜態伺服器 ---- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(WWW, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

/* ---- 安全區域留白（瀏覽器裡 env(safe-area-inset-*) 是 0）與仿 iPhone 狀態列 ---- */
const SAFE_CSS = `
.top{padding-top:62px!important}
.bar.stuck{padding-top:54px!important}
.park-top{padding-top:60px!important}
.park-bottom{padding-bottom:40px!important}
.sheet-card{padding-bottom:50px!important}
.foot{padding-bottom:56px!important}
:focus,:focus-visible{outline:none!important}
#__sb{position:fixed;left:0;right:0;top:0;height:54px;z-index:999;display:flex;align-items:center;justify-content:space-between;
  padding:8px 34px 0 48px;font:600 17px/1 -apple-system,"Segoe UI",system-ui,sans-serif;color:#2b2320;pointer-events:none;box-sizing:border-box}
#__hi{position:fixed;left:50%;bottom:9px;width:140px;height:5px;margin-left:-70px;border-radius:3px;background:#2b2320;opacity:.85;z-index:999;pointer-events:none}`;
const CHROME_HTML = `<div id="__sb"><span>9:41</span><span style="display:flex;gap:7px;align-items:center">
<svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
<svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.4c2.3 0 4.4.9 6 2.4l1.3-1.3A10.2 10.2 0 0 0 8 .6 10.2 10.2 0 0 0 .7 3.5L2 4.8a8.4 8.4 0 0 1 6-2.4Zm0 3.6c1.3 0 2.5.5 3.4 1.3l1.3-1.3A6.7 6.7 0 0 0 8 4.2c-1.8 0-3.5.7-4.7 1.8l1.3 1.3C5.5 6.5 6.7 6 8 6Zm0 3.6c-.4 0-.8.2-1.1.4L8 11.2 9.1 10c-.3-.2-.7-.4-1.1-.4Z"/></svg>
<svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x=".5" y=".5" width="23" height="12" rx="3.5" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2" fill="currentColor"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" opacity=".4"/></svg>
</span></div><div id="__hi"></div>`;

/* ---- 標題（照這裡的順序編號） ---- */
const CAPTIONS = [
  { raw: 'lost', t: '狗狗走丟了？', s: '比對全台收容所今天的清單，找出可能是牠的' },
  { raw: 'near', t: '離你最近的收容所', s: '地圖上看全台收容所，各有幾隻在等家' },
  { raw: 'park', t: '走進收容所看看牠們', s: '每隻狗狗都在園區裡，點一下認識牠' },
  { raw: 'detail', t: '牠的資料一次看懂', s: '品種、毛色、入所日期，一鍵打電話給收容所' },
  { raw: 'new', t: '每天新來的狗狗', s: '剛進收容所的，最需要被看見' },
];

const browser = await chromium.launch({ channel: 'chrome' });

async function shoot() {
  fs.mkdirSync(RAW, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, locale: 'zh-TW',
    geolocation: { latitude: 25.0330, longitude: 121.5654 }, permissions: ['geolocation'] });
  await ctx.addInitScript(() => { try { localStorage.setItem('wfh-letterClosed', 'true'); localStorage.setItem('wfh-parkTips', '1'); } catch (e) {} });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  const wait = (ms) => page.waitForTimeout(ms);
  const prep = async () => {
    await page.addStyleTag({ content: SAFE_CSS });
    await page.evaluate((h) => { if (!document.getElementById('__sb')) document.body.insertAdjacentHTML('beforeend', h); }, CHROME_HTML);
  };
  const snap = async (name) => { await prep(); await wait(300); await page.screenshot({ path: path.join(RAW, name + '.png') }); console.log('raw', name); };
  const imgsLoaded = () => page.waitForFunction(() => [...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight && i.getBoundingClientRect().bottom > 0).every((i) => i.complete), null, { timeout: 20000 }).catch(() => {});

  await page.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('.sl-row').length > 0, null, { timeout: 120000 });
  await prep(); await wait(1200);

  // 2 地圖＋最近的收容所
  await page.click('[data-near="find"]'); await wait(1800);
  await snap('near');

  // 3 收容所園區
  await page.click('[data-near="go"]'); await wait(3500);
  await snap('park');
  await page.click('#parkBack'); await wait(600);

  // 5 新來的
  await page.click('[data-tab="new"]'); await wait(1200); await imgsLoaded(); await wait(500);
  await snap('new');

  // 4 狗狗詳細資料
  await page.locator('#grid .card').first().click(); await wait(1200); await imgsLoaded(); await wait(400);
  await snap('detail');
  await page.locator('#sheet .close').first().click().catch(() => {}); await wait(500);

  // 1 找走失：填表、按「幫我找找看」
  await page.click('[data-tab="lost"]'); await wait(800);
  await page.selectOption('#lostForm select[name="county"]', '新北市');
  await page.click('.lchips[data-k="size"] button[data-v="MEDIUM"]');
  await page.click('.lchips[data-k="colours"] button[data-v="黃"]');
  await page.fill('#lostForm input[name="breed"]', '米克斯');
  await page.click('.lost-go'); await wait(1500);
  await page.evaluate(() => { const o = document.getElementById('lostOut'); window.scrollTo(0, o.getBoundingClientRect().top + scrollY - 175); });
  await wait(800); await imgsLoaded(); await wait(500);
  await snap('lost');
  await ctx.close();
}

async function frame() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.png')) fs.unlinkSync(path.join(OUT, f));
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  const page = await ctx.newPage();
  const top = Math.round(H * 0.215), s = (H - top - 26) / H;
  for (const [i, c] of CAPTIONS.entries()) {
    const img = 'data:image/png;base64,' + fs.readFileSync(path.join(RAW, c.raw + '.png')).toString('base64');
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{background:linear-gradient(170deg,#f6b26b 0%,#ee8f5a 55%,#d9714a 100%);color:#fff;text-align:center;
  font-family:"Microsoft JhengHei UI","Microsoft JhengHei",sans-serif;position:relative}
.dot{position:absolute;border-radius:50%;background:rgba(255,255,255,.12)}
.cap{position:absolute;left:18px;right:18px;top:0;height:${top}px;display:flex;flex-direction:column;justify-content:center;gap:10px;padding-top:6px}
h1{font-size:33px;font-weight:700;line-height:1.15;letter-spacing:.04em;text-shadow:0 2px 6px rgba(120,50,20,.25)}
p{font-size:16.5px;line-height:1.3;opacity:.95}
img{position:absolute;left:50%;top:${top}px;width:${W * s}px;height:${H * s}px;margin-left:${-W * s / 2}px;border-radius:${30 * s}px;
  box-shadow:0 10px 30px rgba(90,40,10,.35),0 0 0 3px rgba(255,255,255,.55)}
</style><div class="dot" style="width:150px;height:150px;left:-40px;top:-30px"></div><div class="dot" style="width:90px;height:90px;right:-18px;top:${top * 0.55}px"></div>
<div class="dot" style="width:200px;height:200px;right:-70px;bottom:-60px"></div>
<div class="cap"><h1>${c.t}</h1><p>${c.s}</p></div><img src="${img}">`);
    await page.evaluate(() => document.fonts.ready);
    const f = path.join(OUT, `0${i + 1}-${c.raw}.png`);
    await page.screenshot({ path: f });
    console.log('saved', path.relative(ROOT, f));
  }
  await ctx.close();
}

try {
  if (!flags.includes('--frame-only')) await shoot();
  await frame();
} finally { await browser.close(); server.close(); }
