/* 廣告（Google AdMob，只有 iOS App 有；網頁版沒有外掛就什麼都不做）
   畫面最下方一條自適應橫幅。打開狗園、狗狗詳細資料、謝謝視窗時先收起來，不擋操作，也不跟狗狗搶注意力。
   不問 App 追蹤權限（ATT）、一律要非個人化廣告（npa）；歐盟、英國、瑞士用 UMP 先問同意。
   App ID 在 ios/App/App/Info.plist 的 GADApplicationIdentifier。
   自己測試時不要點正式廣告（會被停權）：TESTING = true 一律用 Google 的測試廣告。 */
(function () {
  const TESTING = true;
  const BANNER = TESTING ? 'ca-app-pub-3940256099942544/2934735716' : 'ca-app-pub-4525005739426311/5171685482';

  const C = window.Capacitor;
  const ios = C && C.isNativePlatform && C.isNativePlatform() && C.getPlatform() === 'ios' && C.Plugins && C.Plugins.AdMob;
  const root = document.documentElement;
  root.style.setProperty('--ad-h', '0px');
  if (!ios) return;
  const A = C.Plugins.AdMob;

  let started = null, created = false, shown = false, wanted = false, h = 0;
  const start = () => started || (started = (async () => {
    await A.initialize({ initializeForTesting: TESTING });
    try {
      const info = await A.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === 'REQUIRED') await A.showConsentForm();
    } catch (e) { /* 問不到就照常載入非個人化廣告 */ }
  })().catch(() => {}));

  const setH = () => root.style.setProperty('--ad-h', (shown ? h : 0) + 'px');
  A.addListener('bannerAdSizeChanged', (s) => { h = (s && s.height) || 0; setH(); });
  A.addListener('bannerAdFailedToLoad', () => { h = 0; setH(); });

  let busy = Promise.resolve();
  const queue = (fn) => (busy = busy.then(fn).catch(() => {}));
  function sync() {
    const block = ['park', 'sheet', 'thanks'].some((id) => { const el = document.getElementById(id); return el && !el.hidden; });
    wanted = !block;
    queue(async () => {
      if (wanted && !shown) {
        await start();
        if (!wanted) return;
        if (created) { await A.resumeBanner(); }
        else { await A.showBanner({ adId: BANNER, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: TESTING, npa: true }); created = true; }
        shown = true; setH();
      } else if (!wanted && shown) {
        shown = false; setH();
        await A.hideBanner();
      }
    });
  }
  const mo = new MutationObserver(sync);
  const watch = () => ['park', 'sheet', 'thanks'].forEach((id) => { const el = document.getElementById(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }); });
  watch();
  setTimeout(() => { watch(); sync(); }, 1500);
})();
