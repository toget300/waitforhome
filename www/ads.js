/* 廣告（Google AdMob，iOS 與 Android App 才有；網頁版沒有外掛就什麼都不做）
   畫面最下方一條自適應橫幅。打開收容所、狗狗詳細資料、謝謝視窗時先收起來，不擋操作，也不跟狗狗搶注意力。
   不問 App 追蹤權限（ATT）、一律要非個人化廣告（npa）；歐盟、英國、瑞士用 UMP 先問同意。
   App ID：iOS 在 ios/App/App/Info.plist 的 GADApplicationIdentifier；Android 在 android/app/src/main/res/values/strings.xml 的 admob_app_id。
   自己測試時不要點正式廣告（會被停權）：TESTING = true 一律用 Google 的測試廣告。 */
(function () {
  const TESTING = false;
  const C = window.Capacitor;
  const PLATFORM = C && C.getPlatform ? C.getPlatform() : 'web';
  // 獎勵廣告（收容所的玩具）：看完一段廣告，丟一個玩具進收容所玩一次
  const IDS = {
    ios: { banner: 'ca-app-pub-4525005739426311/5171685482', reward: 'ca-app-pub-4525005739426311/6164495110' },
    android: { banner: 'ca-app-pub-4525005739426311/1866458773', reward: 'ca-app-pub-4525005739426311/1942480393' }
  };
  const TEST = {
    ios: { banner: 'ca-app-pub-3940256099942544/2934735716', reward: 'ca-app-pub-3940256099942544/1712485313' },
    android: { banner: 'ca-app-pub-3940256099942544/6300978111', reward: 'ca-app-pub-3940256099942544/5224354917' }
  };
  const ID = (TESTING ? TEST : IDS)[PLATFORM] || IDS.ios;
  const BANNER = ID.banner, REWARD = ID.reward;

  const native = C && C.isNativePlatform && C.isNativePlatform() && (PLATFORM === 'ios' || PLATFORM === 'android') && C.Plugins && C.Plugins.AdMob;
  const root = document.documentElement;
  root.style.setProperty('--ad-h', '0px');
  // 沒有廣告外掛（網頁版）：玩具直接給
  window.WFHAds = { native: false, reward: async () => 'free' };
  if (!native) return;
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
  // 獎勵廣告：先預載一則；看完（拿到獎勵）回 'ok'，中途關掉回 'cancel'，載不到回 'noad'
  let rPrep = null;
  const prepReward = () => rPrep || (rPrep = (async () => {
    await start();
    await A.prepareRewardVideoAd({ adId: REWARD, isTesting: TESTING, npa: true });
  })().catch((e) => { rPrep = null; throw e; }));
  async function reward() {
    try { await prepReward(); } catch (e) { return 'noad'; }
    rPrep = null;
    let closed; const done = new Promise((r) => { closed = r; });
    const h = await A.addListener('onRewardedVideoAdDismissed', () => closed());
    let ok = false;
    try { await A.showRewardVideoAd(); ok = true; } catch (e) { closed(); }
    await Promise.race([done, new Promise((r) => setTimeout(r, 90000))]);   // 等廣告關掉再開始玩
    try { h.remove(); } catch (e) {}
    setTimeout(() => prepReward().catch(() => {}), 1000);
    return ok ? 'ok' : 'cancel';
  }
  window.WFHAds = { native: true, reward };
  setTimeout(() => prepReward().catch(() => {}), 4000);

  const mo = new MutationObserver(sync);
  const watch = () => ['park', 'sheet', 'thanks'].forEach((id) => { const el = document.getElementById(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }); });
  watch();
  setTimeout(() => { watch(); sync(); }, 1500);
})();
