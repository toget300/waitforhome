/* 請作者喝杯咖啡（App Store 消耗型商品，StoreKit 2，@capgo/native-purchases）
   coffee_30 超商咖啡 NT$30、coffee_90 咖啡店拿鐵 NT$90。可以重複買，不換任何功能。
   不需要後端：買到 → 記一杯到 localStorage → finishTransaction。
   App 中途被關掉的話，下次打開會從 getUnfinishedTransactions 找回來補記再 finish。
   網頁版沒有商店：整張卡片不顯示。

   測試用假商店：網址加 ?fakeStore=success（或 cancel / error / pending），?fakeStore=off 關掉。 */
(function () {
  'use strict';
  const ITEMS = {
    coffee_30: { amount: 30, name: '超商咖啡', icon: '☕' },
    coffee_90: { amount: 90, name: '咖啡店拿鐵', icon: '🥤' }
  };
  const KEY = 'wfh-coffee', FAKE_KEY = 'wfh-fakeStore';
  const FAKE_MODES = ['success', 'cancel', 'error', 'pending'];
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function fakeMode() {
    try {
      const q = new URLSearchParams(location.search).get('fakeStore');
      if (q === 'off') ls.del(FAKE_KEY);
      else if (q && FAKE_MODES.includes(q)) ls.set(FAKE_KEY, q);
    } catch (e) {}
    const m = ls.get(FAKE_KEY);
    return FAKE_MODES.includes(m) ? m : null;
  }
  const CAP = window.Capacitor;
  const IOS = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform() && CAP.getPlatform() === 'ios');
  const NP = () => CAP && CAP.Plugins && CAP.Plugins.NativePurchases;
  const fake = fakeMode();
  const prices = {};
  let available = false;

  /* ---- 喝了幾杯（只存在這支手機） ---- */
  const tally = () => { try { return JSON.parse(ls.get(KEY) || '{}'); } catch (e) { return {}; } };
  function grant(id, txId) {
    const t = tally();
    t.seen = t.seen || [];
    if (txId && t.seen.includes(String(txId))) return true; // 同一筆不重複記
    t[id] = (t[id] || 0) + 1;
    if (txId) t.seen = [...t.seen, String(txId)].slice(-50);
    ls.set(KEY, JSON.stringify(t));
    return true;
  }

  /* ---- 真的商店 ---- */
  async function deliver(tx) {
    if (!tx || !ITEMS[tx.productIdentifier]) return false;
    if (tx.purchaseState != null && String(tx.purchaseState) !== '1') return false;
    if (tx.revocationDate) { try { await NP().finishTransaction({ transactionId: String(tx.transactionId) }); } catch (e) {} return false; }
    grant(tx.productIdentifier, tx.transactionId);
    try { await NP().finishTransaction({ transactionId: String(tx.transactionId) }); } catch (e) {}
    return true;
  }
  async function recover() {
    let n = 0;
    try {
      const list = (await NP().getUnfinishedTransactions()).transactions || [];
      for (const tx of list) if (await deliver(tx)) n++;
    } catch (e) {}
    return n;
  }
  async function init() {
    if (fake) {
      if (fake !== 'error') { available = true; Object.keys(ITEMS).forEach((k) => { prices[k] = 'NT$' + ITEMS[k].amount; }); }
      return;
    }
    const np = NP();
    if (!IOS || !np) return;
    try { await np.configure({ autoFinishTransactions: false }); } catch (e) {}
    try { const { isBillingSupported } = await np.isBillingSupported(); if (!isBillingSupported) return; } catch (e) { return; }
    available = true;
    try { await np.addListener('transactionUpdated', (tx) => { deliver(tx).then((ok) => ok && thanks(tx.productIdentifier)); }); } catch (e) {}
    try {
      const { products } = await np.getProducts({ productIdentifiers: Object.keys(ITEMS), productType: 'inapp' });
      (products || []).forEach((p) => { if (ITEMS[p.identifier] && p.priceString) prices[p.identifier] = p.priceString; });
    } catch (e) {}
    if (await recover()) render();
  }
  async function buy(id) {
    if (fake) {
      await new Promise((r) => setTimeout(r, 350));
      if (fake === 'cancel') return 'cancel';
      if (fake === 'pending') return 'pending';
      grant(id, 'fake-' + Date.now());
      return 'ok';
    }
    let tx;
    try {
      tx = await NP().purchaseProduct({ productIdentifier: id, productType: 'inapp', isConsumable: true, autoAcknowledgePurchases: false });
    } catch (e) {
      const code = String((e && (e.code || e.message)) || '');
      if (/cancel/i.test(code)) return 'cancel';
      if (/PENDING|deferred/i.test(code)) return 'pending';
      return 'error';
    }
    if (tx && tx.purchaseState != null && String(tx.purchaseState) !== '1') return 'pending';
    return (await deliver(tx)) ? 'ok' : 'error';
  }

  /* ---- 畫面：頁尾上方的卡片 ---- */
  const $ = (s) => document.querySelector(s);
  const toast = (m) => { try { window.WFH && WFH.helpers.toast(m); } catch (e) {} };
  const card = document.createElement('section');
  card.id = 'coffee';
  card.className = 'coffee';
  card.hidden = true;
  card.innerHTML = `
    <div class="cf-head"><canvas id="cfDog" class="px" aria-hidden="true"></canvas>
      <div><b>請作者喝杯咖啡</b><span>等一個家是我一個人做的，免費給大家用。</span></div></div>
    <p>如果它幫上了忙，可以請我喝杯咖啡。你的支持會讓我繼續每天更新資料、修問題、加新功能，讓更多狗狗被看見、被帶回家。</p>
    <div class="cf-btns">
      <button type="button" data-id="coffee_30"><i>☕</i><b>超商咖啡</b><span data-price></span></button>
      <button type="button" data-id="coffee_90"><i>🥤</i><b>咖啡店拿鐵</b><span data-price></span></button>
    </div>
    <p class="cf-note">這是給作者的心意，不是捐款給收容所，也不會解鎖任何功能。想直接幫助狗狗，可以打電話問收容所需要什麼物資，或去當志工。</p>
    <p class="cf-mine" hidden></p>`;
  const foot = $('.foot');
  foot.parentNode.insertBefore(card, foot);

  const thanksEl = document.createElement('div');
  thanksEl.id = 'thanks';
  thanksEl.className = 'thanks';
  thanksEl.hidden = true;
  thanksEl.innerHTML = `<div class="th-card" role="dialog" aria-modal="true">
    <canvas id="thDog" class="px" aria-hidden="true"></canvas>
    <b id="thTitle"></b><p id="thText"></p>
    <button type="button" class="th-ok">不客氣 ♥</button></div>`;
  document.body.appendChild(thanksEl);

  const DOG = { body: 'medium', ear: 'erect', tail: 'curl', fluffy: false, shortSnout: false, pattern: 'solid', main: '黃', second: null, seed: 3 };
  let frames = null, anim = 0;
  function paintDog(canvas, img, scale) {
    canvas.width = DogSprite.W * scale; canvas.height = DogSprite.H * scale;
    const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
  }
  function thanks(id) {
    const it = ITEMS[id]; if (!it) return;
    render();
    $('#thTitle').textContent = `謝謝你請我喝${it.name}！`;
    $('#thText').textContent = '我會把它變成更多更新和新功能，讓更多狗狗被看見。也謝謝你願意關心牠們。';
    thanksEl.hidden = false;
    frames = frames || DogSprite.frames(DOG);
    let i = 0;
    clearInterval(anim);
    const seq = [frames.wave1, frames.wave2, frames.wave1, frames.wave2, frames.smileHappy, frames.smile];
    const step = () => { if (thanksEl.hidden) { clearInterval(anim); return; } paintDog($('#thDog'), seq[i++ % seq.length], 5); };
    step(); anim = setInterval(step, 260);
    try { CAP.Plugins.Haptics.notification({ type: 'SUCCESS' }); } catch (e) {}
  }
  thanksEl.addEventListener('click', (e) => { if (e.target === thanksEl || e.target.closest('.th-ok')) { thanksEl.hidden = true; clearInterval(anim); } });

  function render() {
    card.hidden = !available;
    card.querySelectorAll('button[data-id]').forEach((b) => {
      b.querySelector('[data-price]').textContent = prices[b.dataset.id] || ('NT$' + ITEMS[b.dataset.id].amount);
    });
    const t = tally(), n = (t.coffee_30 || 0) + (t.coffee_90 || 0);
    const mine = card.querySelector('.cf-mine');
    mine.hidden = !n;
    if (n) mine.textContent = `你已經請我喝了 ${n} 杯，謝謝你 ♥`;
  }
  let busy = false;
  card.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-id]');
    if (!b || busy) return;
    busy = true; card.classList.add('busy');
    try {
      const r = await buy(b.dataset.id);
      if (r === 'ok') thanks(b.dataset.id);
      else if (r === 'pending') toast('付款處理中，完成後會自動記上這杯');
      else if (r === 'error') toast('暫時連不到 App Store，請稍後再試');
    } finally { busy = false; card.classList.remove('busy'); }
  });

  paintDog($('#cfDog'), DogSprite.frames(DOG).sit, 2);
  init().then(render);
  window.WFHCoffee = { ITEMS, thanks };
})();
