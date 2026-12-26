// 等一個家：找走失的狗狗
// 用走失地點、日期和外觀，在今天的收容所清單裡找「可能是牠」的狗狗，依相似程度排序。
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const H = () => window.WFH.helpers;

  const COUNTIES = ['臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣',
    '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣'];
  const NEAR = {
    臺北市: ['新北市', '基隆市'], 新北市: ['臺北市', '基隆市', '桃園市', '宜蘭縣'], 基隆市: ['新北市', '臺北市'],
    桃園市: ['新北市', '新竹縣', '新竹市', '宜蘭縣'], 新竹市: ['新竹縣', '苗栗縣'], 新竹縣: ['新竹市', '桃園市', '苗栗縣', '臺中市', '宜蘭縣'],
    苗栗縣: ['新竹縣', '新竹市', '臺中市'], 臺中市: ['苗栗縣', '彰化縣', '南投縣', '新竹縣', '花蓮縣', '宜蘭縣'],
    彰化縣: ['臺中市', '南投縣', '雲林縣'], 南投縣: ['臺中市', '彰化縣', '雲林縣', '嘉義縣', '高雄市', '花蓮縣'],
    雲林縣: ['彰化縣', '南投縣', '嘉義縣'], 嘉義市: ['嘉義縣'], 嘉義縣: ['嘉義市', '雲林縣', '南投縣', '臺南市', '高雄市'],
    臺南市: ['嘉義縣', '嘉義市', '高雄市'], 高雄市: ['臺南市', '嘉義縣', '南投縣', '屏東縣', '臺東縣'], 屏東縣: ['高雄市', '臺東縣'],
    宜蘭縣: ['新北市', '桃園市', '新竹縣', '臺中市', '花蓮縣'], 花蓮縣: ['宜蘭縣', '臺中市', '南投縣', '臺東縣'],
    臺東縣: ['花蓮縣', '屏東縣', '高雄市'], 澎湖縣: [], 金門縣: [], 連江縣: [],
  };
  const COLOURS = ['黑', '白', '黃', '棕', '咖啡', '米', '灰', '虎斑', '花'];
  const KEY = 'wfh-lost';

  let form = null;      // 目前的條件
  let results = [];
  let shown = 0;

  const blank = () => ({ county: '', place: '', date: '', sex: '', size: '', age: '', colours: [], breed: '', marks: '' });
  // 手機上的本地日期（台灣早上 8 點前用 toISOString 會變成前一天）
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };

  // 從使用者輸入抓出可以比對的地名：區鄉鎮、路街、其他兩字以上的詞
  function placeTokens(text) {
    let t = (text || '').replace(/台/g, '臺');
    COUNTIES.forEach((c) => { t = t.split(c).join(' '); });
    const out = new Set();
    (t.match(/[一-鿿]{1,3}[區鄉鎮市里村]/g) || []).forEach((x) => { if (!COUNTIES.includes(x)) { out.add(x); if (x.length > 2) out.add(x.slice(0, -1)); } });
    (t.match(/[一-鿿\d]{1,6}[路街道巷]/g) || []).forEach((x) => out.add(x.replace(/[\d段]+$/, '')));
    t.split(/[\s,，、。;；\/]+/).forEach((w) => { w = w.trim(); if (w.length >= 2 && !COUNTIES.includes(w)) out.add(w); });
    return [...out].filter((x) => x.length >= 2);
  }
  const words = (text) => (text || '').split(/[\s,，、。;；\/]+/).map((w) => w.trim()).filter((w) => w.length >= 2);

  function score(a, f, ctx) {
    const h = H();
    const why = [];
    let s = 0;
    // 進收容所的時間：比走失早很多的，不可能是牠
    const inDay = h.dayNum(a.animal_createtime) ?? h.dayNum(a.animal_opendate);
    if (ctx.lostDay != null && inDay != null) {
      const gap = inDay - ctx.lostDay;
      if (gap < -2) return null;
      if (gap <= 14) { s += 20; why.push('走失後 2 週內進收容所'); }
      else if (gap <= 60) { s += 8; why.push('走失後才進收容所'); }
    }
    // 地點
    const county = h.area(a);
    const found = (a.animal_foundplace || '').replace(/台/g, '臺');
    if (f.county) {
      if (county === f.county) { s += 25; why.push('同縣市的收容所'); }
      else if ((NEAR[f.county] || []).includes(county)) { s += 8; why.push('鄰近縣市'); }
      else s -= 15;
    }
    const hitPlace = ctx.places.find((p) => found.includes(p));
    if (hitPlace) { s += 30; why.push(`發現地點有「${hitPlace}」`); }
    // 外觀
    if (f.sex) {
      if (a.animal_sex === f.sex) { s += 15; why.push('性別相同'); }
      else if (a.animal_sex === 'M' || a.animal_sex === 'F') s -= 40;
    }
    if (f.size) {
      const order = { SMALL: 0, MEDIUM: 1, BIG: 2 };
      const d = Math.abs((order[a.animal_bodytype] ?? 1) - order[f.size]);
      if (a.animal_bodytype === f.size) { s += 12; why.push('體型相同'); }
      else if (d === 2) s -= 25;
    }
    if (f.age && a.animal_age) {
      if (a.animal_age === f.age) { s += 6; } else s -= 10;
    }
    if (f.colours.length) {
      const c = a.animal_colour || '';
      const hit = f.colours.filter((x) => c.includes(x));
      if (hit.length === f.colours.length) { s += 22; why.push(`毛色${c}`); }
      else if (hit.length) { s += 10; why.push(`毛色有${hit.join('、')}`); }
      else if (c) s -= 15;
    }
    if (f.breed) {
      const b = (a.animal_Variety || '').replace(/\s/g, '');
      const want = f.breed.replace(/犬$/, '');
      if (want && b.includes(want)) { s += 18; why.push(`品種${h.breed(a)}`); }
    }
    if (ctx.marks.length) {
      const txt = `${a.animal_remark || ''}${found}`;
      const hit = ctx.marks.filter((m) => txt.includes(m));
      if (hit.length) { s += 10 * hit.length; why.push(`備註提到「${hit.join('、')}」`); }
    }
    return { a, s, why, inDay };
  }

  function search() {
    const h = H();
    const f = form;
    const ctx = { lostDay: f.date ? h.dayNum(f.date) : null, places: placeTokens(f.place), marks: words(f.marks) };
    const list = window.WFH.all();
    results = list.map((a) => score(a, f, ctx)).filter((r) => r && r.s >= 35)
      .sort((x, y) => y.s - x.s || (y.inDay ?? 0) - (x.inDay ?? 0));
    // 標出「上次查之後才出現」的
    // 「上次查」= 前一天以前最後一次查到的清單；同一天重查不會把標記洗掉
    const today = ymd(new Date());
    const st = h.store.get('wfh-lostSeen2', null);
    const base = new Set(st ? (st.day === today ? st.base : st.ids) : []);
    results.forEach((r) => { r.fresh = base.size > 0 && !base.has(r.a.animal_id); });
    h.store.set('wfh-lostSeen2', { day: today, base: [...base], ids: results.map((r) => r.a.animal_id) });
    shown = 0;
  }

  // ---------- 畫面 ----------
  function chips(name, opts, multi) {
    return `<div class="chips lchips" data-k="${name}"${multi ? ' data-multi' : ''}>${opts.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div>`;
  }
  function render() {
    const view = $('#lostView');
    view.innerHTML = `
      <div class="lost-intro">
        <b>別擔心，我們陪你一起找。</b>
        <p>走丟的狗狗常會被好心人或清潔隊送到收容所。填下牠的樣子和走失的地方，我們會在今天全台收容所的清單裡，找出可能是牠的狗狗。</p>
      </div>
      <form id="lostForm" class="lost-form" autocomplete="off">
        <label>在哪裡走失的</label>
        <select name="county" aria-label="走失的縣市"><option value="">選擇縣市</option>${COUNTIES.map((c) => `<option>${c}</option>`).join('')}</select>
        <input name="place" type="text" aria-label="走失的地點：區、路名或地標" placeholder="區、路名或地標，例如：板橋區 文化路" maxlength="60">
        <label>哪一天走失的</label>
        <input name="date" type="date" aria-label="哪一天走失的">
        <label>性別</label>${chips('sex', [['M', '公'], ['F', '母']])}
        <label>體型</label>${chips('size', [['SMALL', '小型・約 9 公斤以下'], ['MEDIUM', '中型'], ['BIG', '大型・約 23 公斤以上']])}
        <label>年紀</label>${chips('age', [['CHILD', '幼犬'], ['ADULT', '成犬']])}
        <label>毛色（可以選好幾個）</label>${chips('colours', COLOURS.map((c) => [c, c]), true)}
        <label>品種（不確定可以不填）</label>
        <input name="breed" type="text" aria-label="品種" placeholder="例如：柴犬、米克斯、貴賓" maxlength="20">
        <label>其他特徵（選填）</label>
        <input name="marks" type="text" aria-label="其他特徵" placeholder="例如：紅色項圈、斷尾、晶片" maxlength="60">
        <button type="submit" class="lost-go">幫我找找看</button>
        <p class="lost-note">不知道的就留空。條件越少，找到的越多。</p>
      </form>
      <div id="lostOut"></div>
      <div class="lost-tips">
        <b>同時也可以這樣做</b>
        <ol>
          <li>打電話給走失地點附近的收容所，說出牠的特徵。清單更新可能比實際晚幾天。</li>
          <li>如果牠有晶片，確認寵物登記上的聯絡電話是現在用的號碼，撿到牠的人才找得到你。</li>
          <li>在走失的地方附近貼協尋啟事、問問鄰居和附近的動物醫院。</li>
        </ol>
        <p>這裡只找得到已經被收容所登記的狗狗；被熱心民眾帶回家照顧的，不會出現在這裡。</p>
      </div>`;
    fillForm();
    const fm = $('#lostForm');
    fm.querySelectorAll('.lchips').forEach((box) => box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (box.hasAttribute('data-multi')) b.classList.toggle('on');
      else { const on = !b.classList.contains('on'); box.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.toggle('on', on); }
    }));
    fm.addEventListener('submit', (e) => {
      e.preventDefault();
      form = readForm();
      H().store.set(KEY, form);
      if (!waiting(true)) { search(); showResults(true); H().sfx(results.length ? 'found' : 'none'); }
    });
  }
  function fillForm() {
    const fm = $('#lostForm');
    ['county', 'place', 'date', 'breed', 'marks'].forEach((k) => { fm.elements[k].value = form[k] || ''; });
    fm.elements.date.max = ymd(new Date());
    fm.querySelectorAll('.lchips').forEach((box) => {
      const k = box.dataset.k, v = form[k];
      box.querySelectorAll('button').forEach((b) => b.classList.toggle('on', Array.isArray(v) ? v.includes(b.dataset.v) : v === b.dataset.v));
    });
  }
  function readForm() {
    const fm = $('#lostForm'), f = blank();
    ['county', 'place', 'date', 'breed', 'marks'].forEach((k) => { f[k] = fm.elements[k].value.trim(); });
    fm.querySelectorAll('.lchips').forEach((box) => {
      const on = [...box.querySelectorAll('button.on')].map((b) => b.dataset.v);
      f[box.dataset.k] = box.hasAttribute('data-multi') ? on : (on[0] || '');
    });
    return f;
  }

  // 收容所資料還沒到（或沒載到）時，不能說「沒有很像的狗狗」：講清楚現在的狀況，資料到了會自動重找
  function waiting(scroll) {
    const st = window.WFH.status();
    if (st === 'ready') return false;
    const out = $('#lostOut');
    out.innerHTML = st === 'loading'
      ? '<div class="lost-none"><b class="loading">還在載入收容所資料</b><p>你填的內容已經記住了，資料一到就會自動幫你找。</p></div>'
      : '<div class="lost-none"><b>現在載不到收容所的資料，還沒辦法比對。</b><p>你填的內容已經記住了。按上面的「再試一次」，資料載到後會自動幫你找。</p></div>';
    if (scroll) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  }
  const PAGE = 30;
  function showResults(scroll) {
    const out = $('#lostOut');
    const h = H();
    const fresh = results.filter((r) => r.fresh).length;
    if (!results.length) {
      out.innerHTML = `<div class="lost-none"><b>今天的清單裡還沒有很像的狗狗。</b>
        <p>這不代表找不到。牠可能還沒被登記，或被好心人帶回家照顧了。可以試著少填一些條件，或明天再回來看看，我們會記住你填的內容。</p></div>`;
    } else {
      out.innerHTML = `<div class="lost-head">找到 ${results.length} 隻可能的狗狗${fresh ? `，其中 <b>${fresh} 隻是上次查之後才出現的</b>` : ''}。<br>越上面越像。看照片時注意耳朵、尾巴和花紋。</div>
        <div id="lostList" class="lost-list"></div><button id="lostMore" class="more" hidden>再看 ${PAGE} 隻</button>`;
      more();
      $('#lostMore').onclick = more;
    }
    if (scroll) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function more() {
    const h = H();
    const box = $('#lostList');
    results.slice(shown, shown + PAGE).forEach((r) => {
      const a = r.a;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lost-card';
      const level = r.s >= 100 ? '很像' : r.s >= 70 ? '有點像' : '可能';
      const inText = r.inDay != null ? `${h.md(new Date(r.inDay * 864e5).toISOString().slice(0, 10))} 進收容所` : '';
      b.innerHTML = `<div class="lc-img">${a.album_file ? `<img src="${h.esc(a.album_file)}" alt="" loading="lazy">` : ''}</div>
        <div class="lc-body">
          <div class="lc-t"><span class="lc-lv lv${level === '很像' ? 3 : level === '有點像' ? 2 : 1}">${level}</span>${r.fresh ? '<span class="lc-new">新出現</span>' : ''}${h.esc(h.titleOf(a))}</div>
          <div class="lc-s">${h.esc([h.SEX[a.animal_sex], h.SIZE[a.animal_bodytype], h.AGE[a.animal_age]].filter(Boolean).join('・'))}${inText ? '・' + inText : ''}</div>
          <div class="lc-s">${h.esc(a.shelter_name)}</div>
          ${a.animal_foundplace ? `<div class="lc-s">發現於：${h.esc(a.animal_foundplace)}</div>` : ''}
          ${h.notYet(a) ? '<div class="lc-claim">公告期中：如果是你的狗，快打電話給收容所</div>' : ''}
          <div class="lc-why">${r.why.slice(0, 4).map((w) => `<span>${h.esc(w)}</span>`).join('')}</div>
        </div>`;
      const img = b.querySelector('img');
      const fallback = () => { const c = document.createElement('canvas'); c.className = 'px'; DogSprite.draw(c, a, 2); b.querySelector('.lc-img').replaceChildren(c); };
      if (img) img.onerror = fallback; else fallback();
      b.addEventListener('click', () => window.WFH.openDetail(a));
      box.append(b);
    });
    shown = Math.min(results.length, shown + PAGE);
    $('#lostMore').hidden = shown >= results.length;
  }

  let rendered = false;
  window.WFHLost = {
    ready() {
      form = Object.assign(blank(), H().store.get(KEY, {}));
      if (!form.date) form.date = '';
    },
    show() {
      if (!form) form = Object.assign(blank(), H().store.get(KEY, {}));
      if (!rendered) { render(); rendered = true; }
      // 之前查過的，自動用今天的資料重找一次
      if (H().store.get(KEY, null) && !waiting(false)) { search(); showResults(false); }
    },
  };
})();
