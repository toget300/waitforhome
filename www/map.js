// 等一個家：像素台灣地圖 + 收容所狗園
// 依賴 app.js 提供的 window.WFH：dogs()（套用體型/年齡/性別篩選後的狗）、openDetail(a)、isFav(id)、shelterStale(name)
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ================= 地圖 =================
  // 邏輯畫布 100×140，經緯度等距投影（經度 × cos23.5°）
  const MW = 100, MH = 140, LNG0 = 119.3, LAT1 = 25.4, PPD = MH / 3.6, KX = PPD * 0.917;
  const proj = (lng, lat) => [(lng - LNG0) * KX, (LAT1 - lat) * PPD];

  // 台灣本島海岸線（大約，順時針從富貴角開始）
  const COAST = [
    [121.54, 25.30], [121.74, 25.15], [121.94, 25.01], [121.84, 24.86], [121.87, 24.60], [121.80, 24.42], [121.66, 24.10],
    [121.62, 23.95], [121.52, 23.60], [121.42, 23.18], [121.25, 22.92], [121.15, 22.74], [120.92, 22.38], [120.87, 22.05],
    [120.85, 21.90], [120.72, 21.93], [120.70, 22.08], [120.62, 22.30], [120.45, 22.45], [120.28, 22.58], [120.18, 22.88],
    [120.13, 23.02], [120.06, 23.15], [120.10, 23.32], [120.14, 23.45], [120.15, 23.62], [120.20, 23.80], [120.30, 23.94],
    [120.40, 24.08], [120.50, 24.26], [120.58, 24.40], [120.68, 24.52], [120.84, 24.68], [120.92, 24.82], [121.04, 25.03],
    [121.25, 25.10], [121.40, 25.17], [121.47, 25.25],
  ].map(([a, b]) => proj(a, b));
  // 中央山脈稜線
  const RIDGE = [[121.58, 24.85], [121.30, 24.40], [121.10, 23.90], [120.98, 23.45], [120.88, 22.95], [120.82, 22.40]].map(([a, b]) => proj(a, b));
  const PENGHU = proj(119.60, 23.57);
  // 金門、馬祖在範圍外，放在左上角的小框
  const INSETS = [
    { name: '馬祖', box: [3, 3, 24, 15], island: [14, 10, 3.2, 2.2], county: '連江縣' },
    { name: '金門', box: [3, 22, 24, 15], island: [13, 30, 5, 2.6], county: '金門縣' },
  ];

  // 收容所大約位置（鄉鎮層級）；找不到就用縣市中心
  const SHELTER_POS = {
    '臺北市動物之家': [121.60, 25.06], '新北市板橋區公立動物之家': [121.44, 25.00], '新北市中和區公立動物之家': [121.48, 24.97],
    '新北市新店區公立動物之家': [121.53, 24.93], '新北市五股區公立動物之家': [121.42, 25.09], '新北市八里區公立動物之家': [121.39, 25.14],
    '新北市淡水區公立動物之家': [121.46, 25.19], '新北市三芝區公立動物之家': [121.50, 25.25], '新北市瑞芳區公立動物之家': [121.82, 25.10],
    '新北市政府動物保護防疫處': [121.46, 25.02], '基隆市寵物銀行': [121.70, 25.12], '桃園市動物保護教育園區': [121.07, 24.95],
    '新竹市動物保護教育園區': [120.93, 24.80], '新竹縣動物保護教育園區': [121.01, 24.84], '新竹縣動物保護防疫所': [121.03, 24.81],
    '苗栗縣動物保護教育園區': [120.82, 24.56], '苗栗縣生態保育教育中心(動物收容所)': [120.88, 24.50],
    '臺中市動物之家南屯園區': [120.62, 24.13], '臺中市動物之家后里園區': [120.72, 24.30],
    '彰化縣流浪狗中途之家': [120.57, 23.95], '彰化縣流浪狗中途之家臨時收容所': [120.52, 24.03], '南投縣公立動物收容所': [120.69, 23.91],
    '雲林縣流浪動物收容所': [120.53, 23.70], '嘉義市動物保護教育園區': [120.45, 23.48], '嘉義縣動物保護教育園區': [120.40, 23.56],
    '臺南市動物之家灣裡站': [120.19, 22.93], '臺南市動物之家善化站': [120.30, 23.13], '高雄市壽山動物保護教育園區': [120.27, 22.64],
    '高雄市燕巢動物保護關愛園區': [120.37, 22.80], '屏東縣公立犬貓中途之家': [120.55, 22.65], '宜蘭縣流浪動物中途之家': [121.78, 24.68],
    '花蓮縣狗貓躍動園區': [121.58, 23.95], '臺東縣動物收容中心': [121.12, 22.78], '澎湖縣流浪動物收容中心': [119.60, 23.57],
  };
  const COUNTY_POS = {
    臺北市: [121.56, 25.04], 新北市: [121.46, 25.01], 基隆市: [121.73, 25.12], 桃園市: [121.25, 24.95], 新竹市: [120.95, 24.80],
    新竹縣: [121.05, 24.80], 苗栗縣: [120.85, 24.53], 臺中市: [120.68, 24.15], 彰化縣: [120.54, 24.05], 南投縣: [120.80, 23.90],
    雲林縣: [120.48, 23.70], 嘉義市: [120.45, 23.48], 嘉義縣: [120.45, 23.45], 臺南市: [120.22, 23.00], 高雄市: [120.32, 22.70],
    屏東縣: [120.55, 22.60], 宜蘭縣: [121.75, 24.70], 花蓮縣: [121.60, 23.95], 臺東縣: [121.12, 22.78], 澎湖縣: [119.60, 23.57],
  };
  const countyOf = (name, addr) => (addr || name || '').replace(/^台/, '臺').slice(0, 3);
  function posOf(name, addr) {
    const c = countyOf(name, addr);
    const inset = INSETS.find((i) => i.county === c);
    if (inset) return [inset.island[0] + 2, inset.island[1] - 3];
    const ll = SHELTER_POS[name] || COUNTY_POS[c];
    return ll ? proj(...ll).map(Math.round) : null;
  }

  // 多邊形內判斷
  function inside(poly, x, y) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function distToLine(pts, x, y) {
    let d = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      d = Math.min(d, Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))));
    }
    return d;
  }
  const hash = (x, y) => { let h = x * 374761393 + y * 668265263; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  let baseMap = null;
  function drawBase() {
    const c = document.createElement('canvas'); c.width = MW; c.height = MH;
    const g = c.getContext('2d');
    const land = Array.from({ length: MH }, () => Array(MW).fill(false));
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const px = x + 0.5, py = y + 0.5;
      land[y][x] = inside(COAST, px, py) || Math.hypot((px - PENGHU[0]) / 2.4, (py - PENGHU[1]) / 3.2) <= 1;
    }
    INSETS.forEach(({ island: [cx, cy, rx, ry] }) => {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry) <= 1) land[y][x] = true;
    });
    const isLand = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && land[y][x];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      let col;
      if (!land[y][x]) {
        const nearLand = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isLand(x + dx, y + dy));
        col = nearLand ? '#2f5d73' : (hash(x, y) < 0.025 && (x + y) % 3 === 0 ? '#bfe3ee' : '#8ccbe0');
      } else {
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !isLand(x + dx, y + dy));
        const d = distToLine(RIDGE, x + 0.5, y + 0.5);
        if (edge) col = '#e9d9a6';
        else if (d < 2.2) col = hash(x, y) < 0.06 ? '#e8e4da' : hash(x, y) < 0.5 ? '#6f8458' : '#7d8f62';
        else if (d < 6) col = hash(x, y) < 0.15 ? '#4f8a4a' : '#5d9a52';
        else col = hash(x, y) < 0.08 ? '#86c06a' : '#79b45f';
      }
      g.fillStyle = col; g.fillRect(x, y, 1, 1);
    }
    // 小框
    g.strokeStyle = '#2f5d73'; g.lineWidth = 1;
    INSETS.forEach(({ box: [x, y, w, h] }) => g.strokeRect(x + 0.5, y + 0.5, w, h));
    return c;
  }

  // 房子圖示 5×5
  const HOUSE = ['..r..', '.rrr.', 'rrrrr', '.wdw.', '.wdw.'];
  function drawHouse(g, x, y, stale, hot) {
    HOUSE.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === '.') return;
      g.fillStyle = ch === 'r' ? (stale ? '#9c948c' : hot ? '#ffb020' : '#e0503c') : ch === 'w' ? '#fff8e8' : '#5a3a2a';
      g.fillRect(x - 2 + i, y - 4 + j, 1, 1);
    }));
    g.fillStyle = '#3b2f2a';
    for (let i = -3; i <= 3; i++) { g.fillRect(x + i, y + 1, 1, 1); }
  }

  let shelters = [];
  function collect() {
    const map = new Map();
    window.WFH.dogs().forEach((a) => {
      let s = map.get(a.shelter_name);
      if (!s) map.set(a.shelter_name, (s = { name: a.shelter_name, addr: a.shelter_address, tel: a.shelter_tel, dogs: [] }));
      s.dogs.push(a);
    });
    shelters = [...map.values()].map((s) => ({ ...s, county: countyOf(s.name, s.addr), pos: posOf(s.name, s.addr), stale: window.WFH.shelterStale(s.name) }));
    // 由北到南：依縣市內最北的收容所排；離島（金門、馬祖、澎湖）放最後
    const ISLES = ['連江縣', '金門縣', '澎湖縣'];
    const cy = {};
    shelters.forEach((s) => { const y = ISLES.includes(s.county) ? 1000 + ISLES.indexOf(s.county) : s.pos ? s.pos[1] : 999; cy[s.county] = Math.min(cy[s.county] ?? Infinity, y); });
    shelters.sort((a, b) => cy[a.county] - cy[b.county] || a.county.localeCompare(b.county) || b.dogs.length - a.dogs.length);
  }

  let mapScale = 3, hotName = null;
  function renderMap() {
    if (!baseMap) baseMap = drawBase();
    collect();
    const cv = $('#twmap');
    const avail = Math.min(window.innerWidth - 24, 480);
    mapScale = Math.max(2, Math.floor(avail / MW));
    cv.width = MW * mapScale; cv.height = MH * mapScale;
    cv.style.width = cv.width + 'px'; cv.style.height = cv.height + 'px';
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    // 先畫到 1 倍的暫存，再整數放大
    const tmp = document.createElement('canvas'); tmp.width = MW; tmp.height = MH;
    const tg = tmp.getContext('2d');
    tg.drawImage(baseMap, 0, 0);
    shelters.filter((s) => s.pos).sort((a, b) => a.pos[1] - b.pos[1]).forEach((s) => drawHouse(tg, s.pos[0], s.pos[1], s.stale, s.name === hotName));
    g.drawImage(tmp, 0, 0, cv.width, cv.height);
    // 小框文字
    g.fillStyle = '#2f5d73'; g.font = `${Math.max(10, mapScale * 3.4)}px sans-serif`; g.textBaseline = 'top';
    INSETS.forEach(({ name, box: [x, y] }) => g.fillText(name, (x + 2) * mapScale, (y + 1.5) * mapScale));
    // 清單
    const total = shelters.reduce((n, s) => n + s.dogs.length, 0);
    $('#mapCount').textContent = `${shelters.length} 個收容所・${total.toLocaleString()} 隻狗狗（點地圖上的小房子）`;
    let html = '', last = '';
    shelters.forEach((s, i) => {
      if (s.county !== last) { html += `<div class="sl-county">${esc(s.county)}</div>`; last = s.county; }
      html += `<button class="sl-row" data-i="${i}"><span class="sl-name">${esc(s.name)}</span><span class="sl-n">${s.dogs.length} 隻</span>${s.stale ? '<span class="tag old sl-tag">資料較舊</span>' : ''}</button>`;
    });
    $('#shelterList').innerHTML = html || '<div class="empty">這個條件下沒有狗狗</div>';
  }

  function pickAt(ev) {
    const cv = $('#twmap'), r = cv.getBoundingClientRect();
    const x = (ev.clientX - r.left) / mapScale, y = (ev.clientY - r.top) / mapScale;
    const hits = shelters.filter((s) => s.pos && Math.hypot(s.pos[0] - x, s.pos[1] - 2 - y) <= 5)
      .sort((a, b) => Math.hypot(a.pos[0] - x, a.pos[1] - 2 - y) - Math.hypot(b.pos[0] - x, b.pos[1] - 2 - y));
    return hits;
  }

  function choose(hits) {
    if (hits.length === 1) return openPark(hits[0]);
    const box = $('#pick');
    box.innerHTML = `<div class="pick-t">這附近有 ${hits.length} 個收容所</div>` + hits.map((s) =>
      `<button class="sl-row" data-name="${esc(s.name)}"><span class="sl-name">${esc(s.name)}</span><span class="sl-n">${s.dogs.length} 隻</span></button>`).join('');
    box.hidden = false;
  }

  // ================= 狗園 =================
  const PER = 24;
  let park = null, raf = 0;

  function openPark(s) {
    $('#pick').hidden = true;
    hotName = s.name;
    const ov = $('#park');
    ov.hidden = false;
    document.body.style.overflow = 'hidden';
    $('#parkName').textContent = s.name;
    const tel = (s.tel || '').replace(/[^\d#]/g, '');
    $('#parkCall').hidden = !tel; $('#parkCall').href = tel ? `tel:${tel}` : '#';
    $('#parkStale').hidden = !s.stale;
    park = { s, page: 0, listShown: 0 };
    layoutPark();
    setMode(localStorage.getItem('wfh-parkMode') === 'list' ? 'list' : 'park');
  }

  function layoutPark() {
    const cv = $('#parkCanvas');
    const box = $('#parkStage').getBoundingClientRect();
    const scale = 2;
    park.W = Math.floor(box.width / scale); park.H = Math.floor(box.height / scale);
    park.scale = scale;
    cv.width = park.W; cv.height = park.H;
    cv.style.width = park.W * scale + 'px'; cv.style.height = park.H * scale + 'px';
    park.bg = drawPark(park.W, park.H, park.s.name);
    park.top = 46; // 柵欄、樹、房子下面才是草地
  }

  function fillPark() {
    const list = park.s.dogs;
    const pages = Math.max(1, Math.ceil(list.length / PER));
    park.page = park.page % pages;
    const slice = list.slice(park.page * PER, park.page * PER + PER);
    $('#parkCount').textContent = list.length > PER
      ? `${list.length} 隻・第 ${park.page * PER + 1}–${park.page * PER + slice.length} 隻` : `${list.length} 隻在這裡等家`;
    $('#parkNext').hidden = list.length <= PER;
    const rand = Math.random;
    park.dogs = slice.map((a) => {
      const f = DogSprite.frames(a);
      const d = { a, f, dir: rand() < 0.5 ? 1 : -1, state: 'idle', t: 0, frame: 0, ft: 0, lift: 0, vz: 0, bang: 0 };
      rest(d, true);
      d.speed = (f.traits.shape === 'puppy' ? 22 : 14) * (0.8 + rand() * 0.4);
      placeRandom(d);
      return d;
    });
    park.fx = []; park.press = null;
    cancelAnimationFrame(raf);
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      step(dt); paintPark();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  // 狗的「腳底中心」座標 (x, y)
  function bounds(d) {
    const b = d.f.bbox;
    return { minX: 2 + (b.x1 - b.x0) / 2, maxX: park.W - 2 - (b.x1 - b.x0) / 2, minY: park.top + (DogSprite.FOOT - b.y0) - 6, maxY: park.H - 4 };
  }
  function placeRandom(d) {
    const B = bounds(d);
    d.x = B.minX + Math.random() * Math.max(1, B.maxX - B.minX);
    d.y = B.minY + Math.random() * Math.max(1, B.maxY - B.minY);
  }
  function clampIn(d) {
    const B = bounds(d);
    d.x = Math.min(Math.max(d.x, B.minX), B.maxX); d.y = Math.min(Math.max(d.y, B.minY), B.maxY);
  }
  function walkTo(d, dt, speed) {
    const dx = d.tx - d.x, dy = d.ty - d.y, dist = Math.hypot(dx, dy);
    if (dist < 1) return true;
    const v = speed * dt;
    d.x += (dx / dist) * Math.min(v, dist); d.y += (dy / dist) * Math.min(v, dist);
    if (Math.abs(dx) > 0.5) d.dir = dx > 0 ? 1 : -1;
    d.ft += dt; if (d.ft > 0.14 * 14 / speed) { d.ft = 0; d.frame = (d.frame + 1) % 4; }
    return false;
  }
  function step(dt) {
    const pr = park.press;
    // 按住不動 0.45 秒 → 摸摸
    if (pr && pr.d && pr.mode === 'press' && performance.now() - pr.t0 > 450) {
      pr.mode = 'pet'; pr.d.state = 'pet'; pr.d.asleep = false; pr.d.ft = 0; pr.d.heartT = 0; buzz();
    }
    park.dogs.forEach((d) => {
      d.t -= dt; if (d.bang > 0) d.bang -= dt;
      if (d.state === 'held') {
        d.lift += (10 - d.lift) * Math.min(1, dt * 14);
        d.ft += dt; if (d.ft > 0.07) { d.ft = 0; d.frame = (d.frame + 1) % 4; }
      } else if (d.state === 'fall') {
        d.vz -= 520 * dt; d.lift += d.vz * dt;
        if (d.lift <= 0) {
          if (!d.bounced && d.vz < -60) { d.bounced = true; d.vz = -d.vz * 0.35; d.lift = 0.01; buzz(); }
          else { d.lift = 0; d.vz = 0; d.state = 'happy'; d.t = 1.2; d.frame = 0; puff(d.x, d.y); }
        }
      } else if (d.state === 'pet') {
        d.ft += dt; if (d.ft > 0.12) { d.ft = 0; d.frame = d.frame ? 0 : 1; }
        d.heartT -= dt;
        if (d.heartT <= 0) { d.heartT = 0.32; park.fx.push({ k: 'heart', x: d.x + (Math.random() - 0.5) * 8, y: d.y - (d.f.bbox.y1 - d.f.bbox.y0) - 2, t: 0 }); }
      } else if (d.state === 'happy') {
        d.ft += dt; if (d.ft > 0.1) { d.ft = 0; d.frame = d.frame ? 0 : 1; }
        if (d.t <= 0) rest(d);
      } else if (d.state === 'come') {
        if (walkTo(d, dt, d.speed * 2.4) || d.t <= 0) { if (Math.random() < 0.4) { d.state = 'smile'; d.t = 1.8; } else { d.state = 'happy'; d.t = 1.4; } d.frame = 0; d.ft = 0; }
      } else if (d.state === 'idle') {
        idleTick(d, dt);
        if (d.t <= 0) decide(d);
      } else if (d.state === 'run') {
        if (walkTo(d, dt, d.speed * 3.2) || d.t <= 0) rest(d);
      } else if (d.state === 'smile' || d.state === 'wave') {
        d.ft += dt; if (d.ft > (d.state === 'wave' ? 0.22 : 0.45)) { d.ft = 0; d.frame = d.frame ? 0 : 1; }
        if (d.t <= 0) { d.state = 'idle'; d.pose = 'sit'; d.t = 2 + Math.random() * 3; d.frame = 0; }
      } else if (walkTo(d, dt, d.speed) || d.t <= 0) rest(d);
    });
    park.fx.forEach((f) => { f.t += dt; });
    park.fx = park.fx.filter((f) => f.t < (f.k === 'heart' ? 0.9 : f.k === 'ring' ? 0.45 : 0.35));
  }
  // 休息姿勢：大多是坐著、趴著，偶爾站著
  function rest(d, first) {
    const r = Math.random();
    d.pose = r < 0.4 ? 'sit' : r < 0.75 ? 'lie' : 'stand';
    d.state = 'idle'; d.frame = 0; d.ft = 0; d.wagT = 0; d.blinkT = 2 + Math.random() * 3; d.asleep = false;
    d.t = d.pose === 'lie' ? 6 + Math.random() * 10 : d.pose === 'sit' ? 3 + Math.random() * 6 : 1 + Math.random() * 3;
    if (first) d.t *= Math.random();
    d.sleepAt = d.pose === 'lie' && Math.random() < 0.5 ? d.t - 2.5 : -1;   // 趴久了可能睡著
  }
  // 休息完要做什麼：多半走一走，少數衝刺、對鏡頭笑、招手
  function decide(d) {
    const r = Math.random();
    const B = bounds(d);
    if (r < 0.03) {
      d.tx = Math.random() < 0.5 ? B.minX + Math.random() * 20 : B.maxX - Math.random() * 20;
      d.ty = B.minY + Math.random() * Math.max(1, B.maxY - B.minY);
      d.state = 'run'; d.t = 5; d.frame = 0;
    } else if (r < 0.05) { d.state = 'smile'; d.t = 2.4; d.frame = 0; d.ft = 0; }
    else if (r < 0.065) { d.state = 'wave'; d.t = 2; d.frame = 0; d.ft = 0; }
    else if (d.pose === 'lie' && r < 0.3) { d.pose = 'sit'; d.t = 2 + Math.random() * 4; }   // 先坐起來
    else {
      d.tx = B.minX + Math.random() * Math.max(1, B.maxX - B.minX);
      d.ty = Math.max(B.minY, Math.min(B.maxY, d.y + (Math.random() - 0.5) * 50));
      d.state = 'walk'; d.t = 8;
    }
  }
  function idleTick(d, dt) {
    d.ft += dt;
    if (d.sleepAt > 0 && d.t < d.sleepAt) d.asleep = true;
    d.blinkT -= dt;
    if (d.blinkT < -0.15) d.blinkT = 2 + Math.random() * 4;
    if (d.ft > 0.3) {
      d.ft = 0;
      if (d.wagT > 0) { d.wagT -= 0.3; d.frame = d.frame ? 0 : 1; }
      else { d.frame = 0; if (!d.asleep && Math.random() < (d.pose === 'stand' ? 0.12 : 0.05)) d.wagT = 1 + Math.random() * 1.5; }
    }
  }
  function puff(x, y) { park.fx.push({ k: 'dust', x, y, t: 0 }); }
  function buzz() {
    try { const H = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics; if (H) H.impact({ style: 'LIGHT' }); } catch {}
  }
  function spriteOf(d) {
    const f = d.f, w = d.frame;
    const restFrame = () => d.pose === 'sit' ? (w ? f.sitWag : d.blinkT < 0 ? f.sitBlink : f.sit)
      : d.pose === 'lie' ? (d.asleep ? f.sleep : w ? f.lieWag : f.lie)
      : (w ? f.wag : f.stand);
    switch (d.state) {
      case 'idle': case 'pet': return restFrame();
      case 'happy': return w ? f.wag : f.stand;
      case 'fall': return f.stand;
      case 'run': case 'come': return d.frame % 2 ? f.run2 : f.run1;
      case 'smile': return w ? f.smileHappy : f.smile;
      case 'wave': return w ? f.wave2 : f.wave1;
      default: return [f.step1, f.stand, f.step2, f.stand][d.frame % 4];
    }
  }
  function paintPark() {
    const cv = $('#parkCanvas'), g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(park.bg, 0, 0);
    const sorted = park.dogs.slice().sort((a, b) => a.y - b.y);
    sorted.forEach((d) => {
      const img = spriteOf(d), b = img.bb || d.f.bbox, a0 = d.f.bbox;
      const cx = (a0.x0 + a0.x1) / 2;
      const ox = Math.round(d.x - cx), oy = Math.round(d.y - d.lift - DogSprite.FOOT);
      // 地面影子（往右偏 2px；抱起來時變小）
      const sw = Math.max(4, Math.round((b.x1 - b.x0) * 0.7 * (1 - d.lift / 30))), sy = Math.round(d.y) + 1;
      g.fillStyle = '#6fae55';
      g.fillRect(Math.round(d.x - sw / 2) + 2, sy, sw, 1); g.fillRect(Math.round(d.x - sw / 2) + 3, sy + 1, sw - 2, 1);
      d.box = d.dir > 0 ? { x: ox + b.x0, y: oy + b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 }
        : { x: ox + (DogSprite.W - 1 - b.x1), y: oy + b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 };
      if (d.dir > 0) g.drawImage(img, ox, oy);
      else { g.save(); g.translate(ox + DogSprite.W, oy); g.scale(-1, 1); g.drawImage(img, 0, 0); g.restore(); }
      if (window.WFH.isFav(d.a.animal_id)) {
        const hx = d.box.x + Math.round(d.box.w / 2) - 2, hy = d.box.y - 6;
        pat(g, HEART, hx, hy, '#e0505f');
      }
      if (d.bang > 0) {  // 被叫到時頭上冒「!」
        const bx = d.box.x + Math.round(d.box.w / 2) - 2, by = d.box.y - 11;
        pat(g, BANG, bx, by, '#3b2f2a', '#fffdf8');
      }
    });
    park.fx.forEach((f) => {
      if (f.k === 'heart') {
        const y = Math.round(f.y - f.t * 14), x = Math.round(f.x + Math.sin(f.t * 9) * 1.5) - 2;
        if (f.t < 0.75 || Math.floor(f.t * 20) % 2) pat(g, HEART, x, y, '#e0505f');
      } else if (f.k === 'ring') {
        const r = 2 + f.t * 14, n = 16;
        g.fillStyle = '#fffdf8';
        for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; g.fillRect(Math.round(f.x + Math.cos(t) * r), Math.round(f.y + Math.sin(t) * r * 0.5), 1, 1); }
      } else if (f.k === 'dust') {
        const o = Math.round(3 + f.t * 16);
        g.fillStyle = '#e4d9c8';
        [[-o, 0], [-o + 1, -1], [o, 0], [o - 1, -1]].forEach(([dx, dy]) => g.fillRect(Math.round(f.x) + dx, Math.round(f.y) + dy, 2, 1));
      }
    });
  }
  const HEART = ['.#.#.', '#####', '.###.', '..#..'];
  const BANG = ['#####', '##.##', '##.##', '#####', '##.##', '#####', '..#..'];
  function pat(g, rows, x, y, col, inner) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === '#') { g.fillStyle = col; g.fillRect(x + i, y + j, 1, 1); }
      else if (ch === '.' && inner && j < 6 && i > 0 && i < 4) { g.fillStyle = inner; g.fillRect(x + i, y + j, 1, 1); }
    }));
  }

  // 狗園背景：上方柵欄、樹、小房子，下方草地
  function drawPark(W, H, name) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
    const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    // 天空到遠山
    rect(0, 0, W, 30, '#cfe9f0');
    for (let x = 0; x < W; x++) { const h = 6 + Math.round(4 * Math.sin(x / 13) + 3 * Math.sin(x / 5.3)); rect(x, 30 - h, 1, h, '#9cc79a'); }
    // 草地
    rect(0, 30, W, H - 30, '#8ccf6e');
    for (let y = 30; y < H; y++) for (let x = 0; x < W; x++) {
      const r = hash(x, y);
      if (r < 0.035) px(x, y, '#78bb5c'); else if (r < 0.05) px(x, y, '#a5dc84');
    }
    // 草叢
    for (let i = 0; i < W * H / 600; i++) {
      const x = Math.floor(hash(i, 7) * W), y = 50 + Math.floor(hash(i, 13) * (H - 54));
      px(x, y, '#5fa149'); px(x + 2, y, '#5fa149'); px(x + 1, y - 1, '#5fa149');
    }
    // 小花
    for (let i = 0; i < W * H / 1500; i++) {
      const x = Math.floor(hash(i, 29) * W), y = 52 + Math.floor(hash(i, 31) * (H - 56));
      const col = ['#ffffff', '#ffd84a', '#ff9fb0'][i % 3];
      px(x, y, col); px(x - 1, y, col); px(x + 1, y, col); px(x, y - 1, col); px(x, y + 1, col); px(x, y, '#f0a020');
    }
    // 樹
    for (let x = 10; x < W; x += 46) {
      const tx = x + Math.floor(hash(x, 3) * 12);
      rect(tx + 4, 24, 3, 10, '#7a4b31');
      for (let y = 0; y < 16; y++) for (let i = 0; i < 16; i++) {
        const d = Math.hypot(i - 7.5, y - 8);
        if (d < 7.5) px(tx - 2 + i, 8 + y, d > 6.3 ? '#2f6b3a' : (i + y < 12 ? '#6fbf5a' : '#4f9a48'));
      }
    }
    // 小房子＋招牌（左上）
    const hx = 6, hy = 18;
    rect(hx, hy + 8, 26, 16, '#f6ead2'); rect(hx, hy + 8, 26, 1, '#3b2f2a'); rect(hx, hy + 23, 26, 1, '#3b2f2a');
    rect(hx, hy + 8, 1, 16, '#3b2f2a'); rect(hx + 25, hy + 8, 1, 16, '#3b2f2a');
    for (let i = 0; i < 9; i++) rect(hx - 2 + i, hy + 8 - i, 30 - 2 * i, 1, i === 8 ? '#3b2f2a' : '#d4503f');
    rect(hx + 10, hy + 15, 6, 9, '#7a4b31'); rect(hx + 3, hy + 13, 4, 4, '#8ccbe0'); rect(hx + 19, hy + 13, 4, 4, '#8ccbe0');
    // 柵欄
    for (let x = 0; x < W; x += 6) { rect(x, 34, 2, 10, '#e9d3a8'); px(x, 34, '#fff3da'); rect(x, 43, 2, 1, '#b48a5a'); }
    rect(0, 36, W, 2, '#d6b984'); rect(0, 40, W, 2, '#d6b984');
    return c;
  }

  // 狗園／圖鑑切換
  const LIST_PAGE = 60;
  function setMode(mode) {
    park.mode = mode;
    try { localStorage.setItem('wfh-parkMode', mode); } catch {}
    document.querySelectorAll('#parkSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    const isList = mode === 'list';
    $('#parkCanvas').hidden = isList; $('#parkHint').hidden = isList; $('#parkList').hidden = !isList;
    if (isList) {
      cancelAnimationFrame(raf);
      $('#parkNext').hidden = true;
      const key = window.WFH.sortKey;
      park.sorted = park.s.dogs.slice().sort((a, b) => { const ka = key(a), kb = key(b); return ka[0] - kb[0] || ka[1] - kb[1]; });
      park.listShown = 0;
      $('#parkGrid').innerHTML = '';
      $('#parkCount').textContent = `${park.s.dogs.length} 隻在這裡等家`;
      moreList();
      $('#parkList').scrollTop = 0;
    } else {
      fillPark();
    }
  }
  function moreList() {
    const frag = document.createDocumentFragment();
    park.sorted.slice(park.listShown, park.listShown + LIST_PAGE).forEach((a) => frag.append(window.WFH.card(a)));
    park.listShown = Math.min(park.sorted.length, park.listShown + LIST_PAGE);
    $('#parkGrid').append(frag);
    $('#parkMore').hidden = park.listShown >= park.sorted.length;
  }

  function closePark() {
    cancelAnimationFrame(raf);
    $('#park').hidden = true;
    document.body.style.overflow = '';
    park = null;
    renderMap();
  }

  // 點草地：附近的狗跑過來
  function callDogs(x, y) {
    park.fx.push({ k: 'ring', x, y, t: 0 });
    const near = park.dogs.filter((d) => d.state !== 'held' && d.state !== 'fall')
      .map((d) => ({ d, r: Math.hypot(d.x - x, (d.y - y) * 1.5) })).sort((a, b) => a.r - b.r);
    const n = Math.max(1, Math.min(5, near.filter((o) => o.r < 90).length || 2));
    near.slice(0, n).forEach(({ d }, i) => {
      const ang = (i / n) * Math.PI * 2 + Math.random();
      d.tx = x + Math.cos(ang) * (6 + i * 3); d.ty = y + Math.sin(ang) * (3 + i * 2);
      const B = bounds(d); d.tx = Math.min(Math.max(d.tx, B.minX), B.maxX); d.ty = Math.min(Math.max(d.ty, B.minY), B.maxY);
      d.state = 'come'; d.t = 6; d.bang = 0.9;
    });
    buzz();
  }

  // ================= 事件 =================
  function bind() {
    $('#twmap').addEventListener('click', (e) => { const h = pickAt(e); if (h.length) choose(h); else $('#pick').hidden = true; });
    $('#twmap').addEventListener('mousemove', (e) => { $('#twmap').style.cursor = pickAt(e).length ? 'pointer' : 'default'; });
    $('#shelterList').addEventListener('click', (e) => { const b = e.target.closest('.sl-row'); if (b) openPark(shelters[+b.dataset.i]); });
    $('#pick').addEventListener('click', (e) => { const b = e.target.closest('.sl-row'); if (b) openPark(shelters.find((s) => s.name === b.dataset.name)); });
    $('#parkBack').addEventListener('click', closePark);
    $('#parkNext').addEventListener('click', () => { park.page++; fillPark(); });
    $('#parkSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && park && b.dataset.mode !== park.mode) setMode(b.dataset.mode); });
    $('#parkMore').addEventListener('click', moreList);
    const cv = $('#parkCanvas');
    const toPark = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / park.scale, y: (e.clientY - r.top) / park.scale }; };
    const hitDog = (x, y) => park.dogs.slice().sort((a, b) => b.y - a.y).find((d) => d.box && x >= d.box.x - 2 && x <= d.box.x + d.box.w + 1 && y >= d.box.y - 2 && y <= d.box.y + d.box.h + 1);
    cv.addEventListener('pointerdown', (e) => {
      if (!park || park.mode === 'list') return;
      const p = toPark(e), d = hitDog(p.x, p.y);
      park.press = { d, sx: e.clientX, sy: e.clientY, x: p.x, y: p.y, t0: performance.now(), mode: 'press', id: e.pointerId };
      if (d) { park.press.offX = d.x - p.x; park.press.offY = d.y - p.y; }
      try { cv.setPointerCapture(e.pointerId); } catch {}
    });
    cv.addEventListener('pointermove', (e) => {
      const pr = park && park.press;
      if (!pr || pr.id !== e.pointerId) {
        if (park && e.pointerType === 'mouse') { const p = toPark(e); cv.style.cursor = hitDog(p.x, p.y) ? 'grab' : 'pointer'; }
        return;
      }
      const moved = Math.hypot(e.clientX - pr.sx, e.clientY - pr.sy);
      const p = toPark(e);
      if (pr.d && (pr.mode === 'press' || pr.mode === 'pet') && moved > 8) {
        pr.mode = 'drag'; pr.d.state = 'held'; pr.d.bounced = false; cv.style.cursor = 'grabbing'; buzz();
      }
      if (pr.mode === 'drag') {
        const d = pr.d, nx = p.x + pr.offX;
        if (Math.abs(nx - d.x) > 0.3) d.dir = nx > d.x ? 1 : -1;
        d.x = nx; d.y = p.y + pr.offY; clampIn(d);
      }
      if (!pr.d && moved > 10) pr.mode = 'none';
    });
    const release = (e, cancelled) => {
      const pr = park && park.press;
      if (!pr || pr.id !== e.pointerId) return;
      park.press = null; cv.style.cursor = '';
      const d = pr.d;
      if (d && pr.mode === 'drag') { d.state = 'fall'; d.vz = 0; }
      else if (d && pr.mode === 'pet') { d.state = 'idle'; d.t = 2 + Math.random() * 2; d.wagT = 1.5; }
      else if (d && pr.mode === 'press' && !cancelled) window.WFH.openDetail(d.a);
      else if (!d && pr.mode === 'press' && !cancelled) callDogs(pr.x, pr.y);
    };
    cv.addEventListener('pointerup', (e) => release(e, false));
    cv.addEventListener('pointercancel', (e) => release(e, true));
    window.addEventListener('resize', () => {
      if (park) { layoutPark(); if (park.mode === 'list') return; park.dogs.forEach((d) => { const B = bounds(d); d.x = Math.min(Math.max(d.x, B.minX), B.maxX); d.y = Math.min(Math.max(d.y, B.minY), B.maxY); }); }
      else if (!$('#mapView').hidden) renderMap();
    });
  }

  window.WFHMap = { render: renderMap, bind, isParkOpen: () => !!park };
})();
