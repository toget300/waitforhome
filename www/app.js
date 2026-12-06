// 等一個家 MVP
(function () {
  'use strict';
  const API = 'https://data.moa.gov.tw/Service/OpenData/TransService.aspx?UnitId=QcbUEzN6E6DL&IsTransData=1&animal_kind=%E7%8B%97';
  const KEEP = ['animal_id', 'animal_subid', 'animal_sex', 'animal_bodytype', 'animal_age', 'animal_colour', 'animal_Variety',
    'animal_sterilization', 'animal_bacterin', 'animal_foundplace', 'animal_remark', 'animal_opendate', 'animal_update',
    'shelter_name', 'shelter_address', 'shelter_tel', 'album_file', 'animal_createtime'];
  const PAGE = 60;
  const STALE_DAYS = 90, SHELTER_STALE_DAYS = 30, NEW_DAYS = 7;

  const $ = (s) => document.querySelector(s);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };
  const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dayNum = (s) => { if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null; const t = Date.parse(s.slice(0, 10)); return isNaN(t) || +s.slice(0, 4) < 2000 ? null : Math.floor(t / 864e5); };
  const TODAY = dayNum(todayStr());
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const SIZE = { SMALL: '小型', MEDIUM: '中型', BIG: '大型' };
  const sizeKg = (a) => { const z = DogSprite.SIZES[a.animal_bodytype]; return z ? `${z.label}（${z.kg}）` : '未填'; };
  const AGE = { CHILD: '幼犬', ADULT: '成犬' };
  const SEX = { M: '公', F: '母', N: '性別未知' };
  const YN = { T: '是', F: '否', N: '未知' };

  let all = [], shelterLatest = {}, view = [], shown = 0;
  const state = { tab: 'map', area: '', size: '', age: '', sex: '' };
  let favs = new Set(store.get('wfh-favs', []));
  let favData = store.get('wfh-favData', {});
  let diff = store.get('wfh-diff', null);

  // ---- 顯示用 ----
  const breed = (a) => { const v = (a.animal_Variety || '').trim(); return !v || v.startsWith('混種') ? '米克斯' : v.replace(/\(.*\)/, ''); };
  const colourName = (a) => (a.animal_colour || '').trim() || '';
  const titleOf = (a) => `${colourName(a)}${breed(a)}`;
  const area = (a) => (a.shelter_address || a.shelter_name || '').replace(/^台/, '臺').slice(0, 3);
  const waited = (a) => { const d = dayNum(a.animal_opendate); return d == null ? null : TODAY - d; };
  // 資料最後更新日：很多筆沒填 animal_update（約 1/4），就用入所日期；兩個都沒有就不判斷「很久沒更新」
  const updDay = (a) => dayNum(a.animal_update) ?? dayNum(a.animal_createtime);
  const recordStale = (a) => { const d = updDay(a); return d != null && TODAY - d > STALE_DAYS; };
  const shelterStale = (a) => { const d = shelterLatest[a.shelter_name]; return d == null || TODAY - d > SHELTER_STALE_DAYS; };
  const isNew = (a) => { const w = waited(a); return w != null && w <= NEW_DAYS; };
  const notYet = (a) => { const w = waited(a); return w != null && w < 0; };
  const md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
  const waitText = (a) => { const w = waited(a); return w == null ? '開放日期不明' : w < 0 ? `${md(a.animal_opendate)} 起開放認養` : w === 0 ? '今天開放認養' : `等了 ${w.toLocaleString()} 天`; };

  // ---- 資料 ----
  // 快取用精簡格式（不重複欄位名稱），iPhone 的 localStorage 才放得下
  const pack = (list) => list.map((a) => KEEP.map((k) => a[k] ?? ''));
  const unpack = (rows) => rows.map((r) => { const o = {}; KEEP.forEach((k, i) => { o[k] = r[i]; }); return o; });
  function readCache() {
    const c = store.get('wfh-cache2', null);
    if (!c || !Array.isArray(c.rows) || String(c.keys) !== String(KEEP)) return null;
    return { day: c.day, fetched: c.fetched, list: unpack(c.rows) };
  }
  async function load() {
    try { localStorage.removeItem('wfh-cache'); } catch {} // 舊格式
    const cache = readCache();
    if (cache && cache.day === todayStr()) return { list: cache.list, from: 'cache', fetched: cache.fetched };
    try {
      const res = await fetch(API, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const raw = await res.json();
      const list = raw.filter((a) => a.animal_status === 'OPEN').map((a) => {
        const o = {}; KEEP.forEach((k) => { o[k] = typeof a[k] === 'string' ? a[k].trim() : a[k]; }); return o;
      });
      updateDiff(list);
      store.set('wfh-cache2', { day: todayStr(), fetched: new Date().toISOString(), keys: KEEP, rows: pack(list) });
      return { list, from: 'net', fetched: new Date().toISOString() };
    } catch (e) {
      if (cache) return { list: cache.list, from: 'old-cache', fetched: cache.fetched, error: e };
      throw e;
    }
  }

  // 跟上次（不同天）比：新來的、收藏中離開清單的
  function updateDiff(list) {
    const last = store.get('wfh-last', null);
    const ids = list.map((a) => a.animal_id);
    if (last && last.day !== todayStr()) {
      const prev = new Set(last.ids);
      const now = new Set(ids);
      diff = {
        day: todayStr(), sinceDay: last.day,
        newIds: ids.filter((id) => !prev.has(id)),
        goneFavs: [...favs].filter((id) => prev.has(id) && !now.has(id)),
      };
      store.set('wfh-diff', diff);
    }
    if (!last || last.day !== todayStr()) store.set('wfh-last', { day: todayStr(), ids });
  }

  // ---- 篩選與排序 ----
  function filtered() {
    return all.filter((a) => (!state.size || a.animal_bodytype === state.size) && (!state.age || a.animal_age === state.age) && (!state.sex || a.animal_sex === state.sex));
  }
  function compute() {
    const isMap = state.tab === 'map', isLost = state.tab === 'lost';
    $('#mapView').hidden = !isMap; $('#listView').hidden = isMap || isLost; $('#lostView').hidden = !isLost;
    $('#fArea').hidden = isMap; $('.filters').hidden = isLost; $('#empty').hidden = true;
    if (isMap) { if (all.length) { WFHMap.render(); WFHMap.renderNear(); } return; }
    if (isLost) { if (window.WFHLost) WFHLost.show(); return; }
    let list;
    if (state.tab === 'fav') {
      const byId = new Map(all.map((a) => [a.animal_id, a]));
      list = [...favs].map((id) => byId.get(id) || (favData[id] && { ...favData[id], _gone: true })).filter(Boolean);
    } else {
      list = all.slice();
    }
    if (state.area) list = list.filter((a) => area(a) === state.area);
    if (state.size) list = list.filter((a) => a.animal_bodytype === state.size);
    if (state.age) list = list.filter((a) => a.animal_age === state.age);
    if (state.sex) list = list.filter((a) => a.animal_sex === state.sex);
    const od = (a) => dayNum(a.animal_opendate) ?? -1;
    if (state.tab === 'new') list = list.filter(isNew).sort((a, b) => od(b) - od(a));
    view = list; shown = 0;
    $('#grid').innerHTML = '';
    const n = list.length;
    const label = { new: `隻是這 ${NEW_DAYS} 天剛來的，牠們可能還有點害怕`, fav: '隻你放在心上的狗狗' }[state.tab];
    $('#count').textContent = `${n.toLocaleString()} ${label}`;
    const empty = $('#empty');
    empty.hidden = n > 0;
    if (!n) empty.innerHTML = state.tab === 'fav' ? '還沒有收藏。<br>點卡片右上角的 ♡，把放不下的那隻留在這裡。<br><button class="more" type="button" data-gopark>去收容所逛逛 ›</button>' : '這個條件下沒有狗狗。<br>試試放寬地區或體型，也許牠就在隔壁縣市等你。';
    more();
  }

  function more() {
    const frag = document.createDocumentFragment();
    view.slice(shown, shown + PAGE).forEach((a) => frag.append(card(a)));
    shown = Math.min(view.length, shown + PAGE);
    $('#grid').append(frag);
    $('#more').hidden = shown >= view.length;
  }

  function card(a) {
    const b = document.createElement('button');
    b.className = 'card';
    b.type = 'button';
    b.dataset.id = a.animal_id;
    const c = document.createElement('canvas'); c.className = 'px';
    DogSprite.draw(c, a, 4);
    b.append(c);
    const tag = a._gone ? '<span class="tag old">已離開清單</span>'
      : notYet(a) ? '<span class="tag">待領回期</span>'
      : isNew(a) ? '<span class="tag">新來的</span>'
      : (recordStale(a) || shelterStale(a)) ? '<span class="tag old">資料較舊</span>' : '';
    const sub = [area(a), SIZE[a.animal_bodytype], AGE[a.animal_age], SEX[a.animal_sex]].filter(Boolean).join('・');
    b.insertAdjacentHTML('beforeend', `${tag}<span class="heart${favs.has(a.animal_id) ? ' on' : ''}" data-fav>♥</span>
      <div class="t">${esc(titleOf(a))}</div><div class="s">${esc(sub)}</div>
      <div class="s">${waitText(a)}</div>`);
    b.addEventListener('click', (e) => {
      if (e.target.closest('[data-fav]')) { toggleFav(a); e.target.classList.toggle('on', favs.has(a.animal_id)); return; }
      openDetail(a);
    });
    return b;
  }

  function toggleFav(a) {
    if (favs.has(a.animal_id)) { favs.delete(a.animal_id); delete favData[a.animal_id]; }
    else { favs.add(a.animal_id); favData[a.animal_id] = a; toast('收藏好了。有空去收容所看看牠吧 ♥'); }
    store.set('wfh-favs', [...favs]); store.set('wfh-favData', favData);
  }

  // ---- 詳細頁 ----
  function openDetail(a) {
    const w = waited(a);
    const warns = [];
    if (notYet(a)) warns.push(`牠還在公告期，可能有原飼主來領回；${md(a.animal_opendate)} 起才開放認養。`);
    if (a._gone) warns.push('這隻已經不在今天的收容所清單上（可能被領養、轉出或其他原因），請打電話向收容所確認。');
    if (shelterStale(a)) warns.push(`「${a.shelter_name}」的資料已超過 ${SHELTER_STALE_DAYS} 天沒有更新，清單可能不是最新的。`);
    else if (recordStale(a) && !notYet(a)) warns.push(`這筆資料超過 ${STALE_DAYS} 天沒有更新，牠可能已經不在收容所。`);
    const tel = (a.shelter_tel || '').replace(/[^\d#]/g, '');
    const rows = [
      ['收容編號', a.animal_subid], ['品種', (a.animal_Variety || '').trim() || '未填'], ['性別', SEX[a.animal_sex] || '未填'],
      ['體型', sizeKg(a)], ['年齡', AGE[a.animal_age] || '未填'], ['毛色', colourName(a) || '未填'],
      ['已結紮', YN[a.animal_sterilization] || '未填'], ['已打狂犬疫苗', YN[a.animal_bacterin] || '未填'],
      ['發現地點', a.animal_foundplace || '未填'], ['開放認養', `${a.animal_opendate || '未填'}${w != null ? `（${waitText(a)}）` : ''}`],
      ['資料更新', a.animal_update || (a.animal_createtime ? `未填（${a.animal_createtime} 入所）` : '未填')], ['收容所', a.shelter_name], ['地址', a.shelter_address || '未填'],
    ];
    $('#detail').innerHTML = `
      ${a.album_file ? `<div class="photo"><img src="${esc(a.album_file)}" alt="收容所提供的照片"><canvas id="bigDog" class="px dpix" aria-hidden="true"></canvas></div>`
        : '<div class="hero"><canvas id="bigDog" class="px"></canvas><div class="note">收容所沒有提供照片・像素形象依資料自動產生</div></div>'}
      <div class="d-title">${esc(titleOf(a))}</div>
      <div class="d-sub">${esc([area(a), SIZE[a.animal_bodytype], AGE[a.animal_age], SEX[a.animal_sex]].filter(Boolean).join('・'))}</div>
      ${warns.map((t) => `<div class="warn">${esc(t)}</div>`).join('')}
      <div class="actions">
        ${tel ? `<a class="call" href="tel:${esc(tel)}">打電話確認</a>` : '<button disabled>沒有電話</button>'}
        <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.shelter_address || a.shelter_name)}" target="_blank" rel="noopener">地圖導航</a>
        <button class="fav${favs.has(a.animal_id) ? ' on' : ''}" id="favBtn">${favs.has(a.animal_id) ? '♥ 已收藏' : '♡ 收藏'}</button>
        ${!WFHMap.isParkOpen() && !a._gone && WFHMap.hasShelter(a.shelter_name) ? '<button class="topark" id="toParkBtn">到牠住的收容所看看 ›</button>' : ''}
      </div>
      ${notYet(a) ? '' : `<p class="d-warm">${esc(warmLine(a))}</p>`}
      ${a.animal_remark ? `<div class="remark">收容所備註：${esc(a.animal_remark)}</div>` : ''}
      <div class="ruler" id="ruler"></div>
      <table class="rows">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>
      <details class="think">
        <summary>帶牠回家之前，想一想</summary>
        <ul>
          <li>狗狗可以陪你 10～15 年，搬家、換工作、家裡多了小孩時，牠都還在。</li>
          <li>家人都同意，住的地方可以養狗。</li>
          <li>飼料、預防針、看醫生，每個月都會有一筆花費。</li>
          <li>每天留一點時間陪牠散步、說說話。</li>
          <li>先去收容所跟牠相處，多去幾次也沒關係；認識過再決定，對你和牠都好。</li>
        </ul>
      </details>
      <div class="help">
        <b>沒辦法帶牠回家，也能幫牠</b>
        <p>把牠分享給可能適合的朋友。多一個人看見，就多一次被帶回家的機會。</p>
        <button id="shareBtn" class="share">分享牠的資料</button>
      </div>`;
    DogSprite.draw($('#bigDog'), a, a.album_file ? 2 : 8);
    // 體型對照：同一隻狗畫成小、中、大，標出牠是哪一級
    const tr = DogSprite.traitsFor(a);
    Object.entries(DogSprite.SIZES).forEach(([k, z]) => {
      const box = document.createElement('div');
      box.className = 'r' + (k === tr.size && a.animal_bodytype ? ' on' : '');
      const c = document.createElement('canvas'); c.className = 'px';
      DogSprite.draw(c, { ...tr, size: k }, 2);
      box.append(c);
      box.insertAdjacentHTML('beforeend', `<b>${z.label}</b><span>${z.kg.replace('約 ', '')}</span>`);
      $('#ruler').append(box);
    });
    const img = $('#detail .photo img');
    if (img) img.onerror = () => { img.parentElement.innerHTML = '<div class="none">照片載入失敗</div>'; };
    $('#favBtn').onclick = () => {
      toggleFav(a);
      const on = favs.has(a.animal_id);
      $('#favBtn').classList.toggle('on', on); $('#favBtn').textContent = on ? '♥ 已收藏' : '♡ 收藏';
      if (state.tab === 'fav') compute();
    };
    $('#shareBtn').onclick = () => shareDog(a);
    const tp = $('#toParkBtn');
    if (tp) tp.onclick = () => { closeDetail(); WFHMap.openByName(a.shelter_name); };
    $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function warmLine(a) {
    const w = waited(a);
    if (a._gone) return '牠已經不在今天的清單上了，希望牠是被帶回家了。';
    if (notYet(a)) return '牠剛到收容所，還在公告期。如果你是牠的家人，快打電話帶牠回家。';
    if (w == null) return '牠在收容所等一個願意認識牠的人。';
    if (w <= NEW_DAYS) return '牠剛來不久，對新環境可能還有點害怕。';
    return `牠已經在收容所等了 ${w.toLocaleString()} 天，等一個願意認識牠的人。`;
  }
  // 下載連結：Android 版分享 Google Play，其他（iOS、網頁）分享 App Store（Apple ID 6843209944）
  const ANDROID = !!(window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'android');
  const APP_URL = ANDROID ? 'https://play.google.com/store/apps/details?id=tw.waitforhome.app' : 'https://apps.apple.com/tw/app/id6843209944';
  async function shareDog(a) {
    const w = waited(a);
    const text = `${titleOf(a)}（${[SIZE[a.animal_bodytype], AGE[a.animal_age], SEX[a.animal_sex]].filter(Boolean).join('・')}）在「${a.shelter_name}」等一個家` +
      `${w > 0 ? `，已經等了 ${w} 天` : ''}。收容編號 ${a.animal_subid}${a.shelter_tel ? `，電話 ${a.shelter_tel}` : ''}。` +
      `${a.album_file ? `\n照片：${a.album_file}` : ''}\n\n用「等一個家」看全台收容所等家的狗狗：${APP_URL}\n（資料來源：農業部動物認領養開放資料）`;
    try {
      // Android 的 WebView 沒有網頁分享，改用系統的分享選單
      const SP = ANDROID && window.Capacitor.Plugins && window.Capacitor.Plugins.Share;
      if (SP) { await SP.share({ text, dialogTitle: '分享這隻狗狗' }); return; }
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch (e) { if (e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''))) return; }
    try { await navigator.clipboard.writeText(text); toast('已複製，可以貼給朋友了'); }
    catch { toast('這台裝置不能分享，請截圖傳給朋友'); }
  }
  let toastTimer = 0;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }
  function closeDetail() { $('#sheet').hidden = true; document.body.style.overflow = WFHMap.isParkOpen() ? 'hidden' : ''; refreshHearts(); }
  function refreshHearts() {
    document.querySelectorAll('.card').forEach((c) => c.querySelector('.heart').classList.toggle('on', favs.has(Number(c.dataset.id))));
  }

  // 給地圖／狗園用
  window.WFH = {
    all: () => all,
    helpers: { dayNum, TODAY, esc, titleOf, area, breed, notYet, waitText, md, SIZE, AGE, SEX, store, toast },
    dogs: filtered,
    openDetail,
    isFav: (id) => favs.has(id),
    card,
    sortKey: (a) => [notYet(a) ? 1 : 0, -(dayNum(a.animal_opendate) ?? -1)],
    shelterStale: (name) => { const d = shelterLatest[name]; return d == null || TODAY - d > SHELTER_STALE_DAYS; },
  };
  WFHMap.bind();

  // ---- 介面事件 ----
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    state.tab = b.dataset.tab; compute(); window.scrollTo(0, 0);
  }));
  [['#fSize', 'size'], ['#fAge', 'age'], ['#fSex', 'sex']].forEach(([sel, key]) => {
    document.querySelectorAll(`${sel} button`).forEach((b) => b.addEventListener('click', () => {
      state[key] = state[key] === b.dataset.v ? '' : b.dataset.v;
      document.querySelectorAll(`${sel} button`).forEach((x) => x.classList.toggle('on', x.dataset.v === state[key]));
      store.set('wfh-filter', state); compute();
    }));
  });
  $('#fArea').addEventListener('change', (e) => { state.area = e.target.value; store.set('wfh-filter', state); compute(); });
  $('#more').addEventListener('click', more);
  if (store.get('wfh-letterClosed', false)) $('#letter').hidden = true;
  $('#letterClose').addEventListener('click', () => { $('#letter').hidden = true; store.set('wfh-letterClosed', true); });
  $('#goLost').addEventListener('click', () => document.querySelector('.tabs button[data-tab="lost"]').click());
  $('#goPark').addEventListener('click', () => WFHMap.openSome());
  $('#empty').addEventListener('click', (e) => { if (e.target.closest('[data-gopark]')) { document.querySelector('.tabs button[data-tab="map"]').click(); WFHMap.openSome(); } });
  // 往下捲時只留分頁和篩選在上面；貼住頂端時讓出瀏海的空間
  const bar = $('#bar');
  const stick = () => bar.classList.toggle('stuck', bar.getBoundingClientRect().top <= 0.5);
  window.addEventListener('scroll', stick, { passive: true }); stick();
  $('#toPark').addEventListener('click', () => { document.querySelector('.tabs button[data-tab="map"]').click(); WFHMap.openSome(); });
  $('#sheet').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeDetail(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeDetail(); });

  // ---- 啟動 ----
  const LOGO = { body: 'medium', ear: 'erect', tail: 'curl', fluffy: false, shortSnout: false, pattern: 'solid', main: '黃', second: null, seed: 3 };
  DogSprite.draw($('#logoDog'), LOGO, 2);
  DogSprite.draw($('#spDog'), LOGO, 4);
  // 開場畫面：至少停 0.6 秒，資料好了（或失敗）就淡出；最多等 8 秒
  const t0 = Date.now();
  const hideSplash = () => { const sp = $('#splash'); if (!sp || sp.classList.contains('out')) return;
    setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 500); }, Math.max(0, 600 - (Date.now() - t0))); };
  setTimeout(hideSplash, 8000);

  load().then(({ list, from, fetched, error }) => {
    all = list;
    shelterLatest = {};
    all.forEach((a) => { const d = updDay(a); if (d != null && (shelterLatest[a.shelter_name] ?? -1) < d) shelterLatest[a.shelter_name] = d; });
    const newest = all.reduce((m, a) => (a.animal_update > m ? a.animal_update : m), '');
    const when = new Date(fetched);
    $('#stat').textContent = `今天全台有 ${all.length.toLocaleString()} 隻狗狗在等家・資料 ${newest ? md(newest) : '—'} 更新` + (from === 'old-cache' ? `（離線，顯示 ${when.getMonth() + 1}/${when.getDate()} 的資料）` : '');
    // 地區選單
    const areas = [...new Set(all.map(area).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    $('#fArea').insertAdjacentHTML('beforeend', areas.map((x) => `<option>${esc(x)}</option>`).join(''));
    // 還原上次的篩選
    const saved = store.get('wfh-filter', null);
    if (saved) {
      ['area', 'size', 'age', 'sex'].forEach((k) => { state[k] = saved[k] || ''; });
      if (!areas.includes(state.area)) state.area = '';
      $('#fArea').value = state.area;
      [['#fSize', 'size'], ['#fAge', 'age'], ['#fSex', 'sex']].forEach(([sel, key]) =>
        document.querySelectorAll(`${sel} button`).forEach((x) => x.classList.toggle('on', x.dataset.v === state[key])));
    }
    // 上次來之後
    if (diff && diff.day === todayStr() && (diff.newIds.length || diff.goneFavs.length)) {
      const parts = [];
      if (diff.newIds.length) parts.push(`上次（${diff.sinceDay.slice(5).replace('-', '/')}）之後新上架 ${diff.newIds.length} 隻`);
      if (diff.goneFavs.length) parts.push(`收藏中有 ${diff.goneFavs.length} 隻離開清單了，希望牠們都找到家`);
      const el = $('#since'); el.hidden = false; el.textContent = parts.join('，') + ' ›';
      el.onclick = () => document.querySelector(`.tabs button[data-tab="${diff.goneFavs.length ? 'fav' : 'new'}"]`).click();
    }
    const ln = $('#letterN'); if (ln) ln.textContent = all.length.toLocaleString();
    if (window.WFHLost) WFHLost.ready();
    compute();
    hideSplash();
  }).catch((e) => {
    hideSplash();
    $('#stat').textContent = '資料載入失敗';
    const el = $('#empty'); el.hidden = false;
    el.innerHTML = `暫時連不上農業部的資料（${esc(e.message)}）。<br>狗狗們還在，請確認網路後再試一次。<br><button class="more" type="button" onclick="location.reload()">重新載入</button>`;
  });
})();
