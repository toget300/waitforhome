// 等一個家：像素台灣地圖 + 收容所狗園
// 依賴 app.js 提供的 window.WFH：dogs()（套用體型/年齡/性別篩選後的狗）、openDetail(a)、isFav(id)、shelterStale(name)
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ================= 地圖 =================
  // 邏輯畫布 120×174，經緯度等距投影（經度 × cos23.5°），整數倍放大；規格見 畫風規格.md「台灣地圖」
  const MW = 120, MH = 174, LNG0 = 119.3, LAT1 = 25.52, PPD = 168 / 3.6, KX = PPD * 0.917;
  const proj = (lng, lat) => [(lng - LNG0) * KX, (LAT1 - lat) * PPD];
  const P = (arr) => arr.map(([a, b]) => proj(a, b));

  // 台灣本島海岸線（順時針，從富貴角開始，約 80 點）
  const COAST = P([
    [121.537, 25.297], [121.60, 25.27], [121.64, 25.23], [121.69, 25.205], [121.73, 25.16], [121.76, 25.145], [121.80, 25.14],
    [121.86, 25.12], [121.925, 25.125], [121.96, 25.06], [122.005, 25.01], [121.93, 24.96], [121.86, 24.89], [121.84, 24.82],
    [121.83, 24.74], [121.84, 24.66], [121.87, 24.60], [121.85, 24.55], [121.81, 24.47], [121.78, 24.38], [121.75, 24.30],
    [121.71, 24.20], [121.66, 24.10], [121.62, 24.00], [121.60, 23.92], [121.56, 23.80], [121.53, 23.68], [121.51, 23.58],
    [121.48, 23.46], [121.43, 23.30], [121.39, 23.17], [121.33, 23.05], [121.27, 22.94], [121.20, 22.84], [121.15, 22.75],
    [121.07, 22.67], [121.00, 22.58], [120.95, 22.48], [120.91, 22.37], [120.89, 22.25], [120.88, 22.13], [120.87, 22.03],
    [120.86, 21.95], [120.84, 21.90], [120.80, 21.925], [120.745, 21.92], [120.72, 21.96], [120.74, 22.01], [120.71, 22.07],
    [120.69, 22.15], [120.66, 22.24], [120.60, 22.34], [120.54, 22.40], [120.48, 22.44], [120.43, 22.48], [120.37, 22.52],
    [120.31, 22.57], [120.27, 22.63], [120.25, 22.70], [120.22, 22.80], [120.18, 22.89], [120.15, 22.98], [120.12, 23.06],
    [120.08, 23.13], [120.08, 23.20], [120.10, 23.28], [120.13, 23.37], [120.13, 23.45], [120.14, 23.53], [120.16, 23.62],
    [120.19, 23.70], [120.23, 23.79], [120.29, 23.87], [120.33, 23.93], [120.39, 24.02], [120.44, 24.10], [120.50, 24.20],
    [120.54, 24.28], [120.59, 24.37], [120.63, 24.44], [120.68, 24.52], [120.75, 24.60], [120.82, 24.67], [120.88, 24.74],
    [120.92, 24.81], [120.97, 24.87], [121.03, 24.93], [121.08, 25.01], [121.14, 25.07], [121.21, 25.11], [121.28, 25.13],
    [121.35, 25.15], [121.40, 25.17], [121.44, 25.21], [121.48, 25.26],
  ]);
  // 山脈：稜線、高度 0–1、寬度（邏輯 px）
  const RANGES = [
    { pts: P([[121.66, 24.80], [121.45, 24.52], [121.28, 24.22], [121.16, 23.92], [121.06, 23.60], [120.98, 23.30], [120.93, 23.00], [120.90, 22.75]]), h: 1, w: 9 },
    { pts: P([[120.90, 22.80], [120.87, 22.45], [120.84, 22.10]]), h: 0.5, w: 6 }, // 南段（大武山以南漸低）
    { pts: P([[121.42, 24.78], [121.24, 24.50], [121.10, 24.30], [121.00, 24.15]]), h: 0.85, w: 6 }, // 雪山山脈
    { pts: P([[121.02, 23.70], [120.96, 23.47], [120.90, 23.25]]), h: 1, w: 5 }, // 玉山
    { pts: P([[120.82, 23.75], [120.74, 23.48], [120.66, 23.18]]), h: 0.5, w: 4.5 }, // 阿里山
    { pts: P([[121.50, 23.85], [121.40, 23.50], [121.28, 23.17], [121.20, 22.92]]), h: 0.42, w: 3 }, // 海岸山脈
    { pts: P([[121.50, 25.20], [121.58, 25.16]]), h: 0.38, w: 3.5 }, // 大屯山
  ];
  const RIVERS = [
    P([[121.56, 24.96], [121.51, 25.04], [121.47, 25.10], [121.42, 25.17]]), // 淡水河
    P([[121.02, 23.82], [120.85, 23.80], [120.66, 23.83], [120.48, 23.84], [120.30, 23.86]]), // 濁水溪
    P([[120.74, 23.00], [120.64, 22.80], [120.55, 22.62], [120.47, 22.48]]), // 高屏溪
  ];
  const LAKE = proj(120.92, 23.86); // 日月潭
  const PENGHU = P([[119.57, 23.62], [119.61, 23.56], [119.55, 23.52], [119.51, 23.58], [119.53, 23.66]]);
  // 金門、馬祖在範圍外，放在左上角的小框（座標是框內示意）
  const INSETS = [
    { name: '馬祖', box: [3, 3, 30, 19], county: '連江縣', isles: [[13, 14, 3.2, 2], [20, 11, 2.4, 1.6], [26, 16, 1.5, 1.1], [9, 18, 1.2, 1]], at: [14, 13] },
    { name: '金門', box: [3, 26, 30, 19], county: '金門縣', isles: [[20, 37, 6.5, 3], [11, 38, 2.6, 2], [26, 35, 2.2, 1.8]], at: [20, 36] },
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
    '花蓮縣狗貓躍動園區': [121.58, 23.95], '臺東縣動物收容中心': [121.12, 22.78], '澎湖縣流浪動物收容中心': [119.58, 23.58],
  };
  const COUNTY_POS = {
    臺北市: [121.56, 25.04], 新北市: [121.46, 25.01], 基隆市: [121.73, 25.12], 桃園市: [121.25, 24.95], 新竹市: [120.95, 24.80],
    新竹縣: [121.05, 24.80], 苗栗縣: [120.85, 24.53], 臺中市: [120.68, 24.15], 彰化縣: [120.54, 24.05], 南投縣: [120.80, 23.90],
    雲林縣: [120.48, 23.70], 嘉義市: [120.45, 23.48], 嘉義縣: [120.45, 23.45], 臺南市: [120.22, 23.00], 高雄市: [120.32, 22.70],
    屏東縣: [120.55, 22.60], 宜蘭縣: [121.75, 24.70], 花蓮縣: [121.60, 23.95], 臺東縣: [121.12, 22.78], 澎湖縣: [119.58, 23.58],
    連江縣: [119.95, 26.16], 金門縣: [118.38, 24.44],
  };
  const countyOf = (name, addr) => (addr || name || '').replace(/^台/, '臺').slice(0, 3);
  function posOf(name, addr) {
    const c = countyOf(name, addr);
    const inset = INSETS.find((i) => i.county === c);
    if (inset) return inset.at.slice();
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
  // 平滑雜訊（格點 6px，雙線性內插）
  function noise(x, y) {
    const s = 6, gx = Math.floor(x / s), gy = Math.floor(y / s), fx = x / s - gx, fy = y / s - gy;
    const a = hash(gx, gy), b = hash(gx + 1, gy), c = hash(gx, gy + 1), d = hash(gx + 1, gy + 1);
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  // 色票：每一層 3 階（亮＝左上受光、本色、暗）
  const PAL = {
    deep: '#86c8de', sea: '#8ccbe0', shallow: '#a9dcea', glint: '#d6f0f6', coast: '#2f5d73', sand: '#ecdcab', river: '#5aa9cf',
    low: ['#9bd27c', '#86c06a', '#71aa59'], hill: ['#86c06a', '#7cb662', '#71aa59'], mtn: ['#79b45f', '#6fa859', '#669d53'],
  };
  let baseMap = null;
  function drawBase() {
    const c = document.createElement('canvas'); c.width = MW; c.height = MH;
    const g = c.getContext('2d');
    const land = Array.from({ length: MH }, () => new Uint8Array(MW));
    const ht = Array.from({ length: MH }, () => new Float32Array(MW));
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const px = x + 0.5, py = y + 0.5;
      if (inside(COAST, px, py) || inside(PENGHU, px, py)) land[y][x] = 1;
    }
    INSETS.forEach(({ isles }) => isles.forEach(([cx, cy, rx, ry]) => {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry) <= 1) land[y][x] = 1;
    }));
    const isLand = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && land[y][x] === 1;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (!land[y][x]) continue;
      let h = 0;
      RANGES.forEach((r) => { const d = distToLine(r.pts, x + 0.5, y + 0.5); h = Math.max(h, r.h * Math.exp(-((d / r.w) ** 2))); });
      ht[y][x] = h * (0.72 + 0.36 * noise(x, y));
    }
    const H = (x, y) => (isLand(x, y) ? ht[y][x] : 0);
    const nearLand = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.abs(dx) + Math.abs(dy) <= r && isLand(x + dx, y + dy)) return true; return false; };
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      let col;
      if (!land[y][x]) {
        if (nearLand(x, y, 1)) col = PAL.coast;
        else if (nearLand(x, y, 3)) col = PAL.shallow;
        else if (hash(x, y) < 0.012 && y % 2 === 0) col = PAL.glint;
        else col = noise(x + 50, y + 50) < 0.42 ? PAL.deep : PAL.sea;
      } else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !isLand(x + dx, y + dy))) {
        col = PAL.sand;
      } else {
        const h = ht[y][x];
        const band = h > 0.5 ? PAL.mtn : h > 0.25 ? PAL.hill : PAL.low;
        const s = H(x + 1, y + 1) - H(x - 1, y - 1); // 往右下升高＝面向左上＝受光
        const k = hash(x, y) < 0.07 ? 0 : hash(x, y) > 0.95 ? 2 : h > 0.25 && s < -0.08 ? 2 : 1;
        col = band[k];
      }
      g.fillStyle = col; g.fillRect(x, y, 1, 1);
    }
    // 河流與日月潭
    g.fillStyle = PAL.river;
    RIVERS.forEach((pts) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
        for (let k = 0; k <= n; k++) {
          const x = Math.floor(ax + ((bx - ax) * k) / n), y = Math.floor(ay + ((by - ay) * k) / n);
          if (isLand(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => isLand(x + dx, y + dy) || ht[y][x] === 0)) g.fillRect(x, y, 1, 1);
        }
      }
    });
    g.fillRect(Math.floor(LAKE[0]), Math.floor(LAKE[1]), 2, 2);
    // 小框
    g.fillStyle = PAL.coast;
    INSETS.forEach(({ box: [x, y, w, h] }) => { g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h); });
    return c;
  }

  // 房子圖示 7×6（屋頂、煙囪、門窗），腳底在 y
  const HOUSE = ['...r.c.', '..rrrc.', '.rrrrr.', 'rrrrrrr', '.wwdww.', '.wndnw.'];
  function drawHouse(g, x, y, stale, hot) {
    const roof = stale ? ['#b4aca3', '#9c948c'] : hot ? ['#ffc84a', '#ffb020'] : ['#f0705a', '#e0503c'];
    HOUSE.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === '.') return;
      g.fillStyle = ch === 'r' ? (i + j < 5 ? roof[0] : roof[1]) : ch === 'c' ? '#7a5240' : ch === 'w' ? '#fff8e8' : ch === 'n' ? '#8fc6e8' : '#5a3a2a';
      g.fillRect(x - 3 + i, y - 6 + j, 1, 1);
    }));
    g.fillStyle = 'rgba(30,40,30,.28)';
    for (let i = -2; i <= 3; i++) g.fillRect(x + i, y, 1, 1); // 影子往右
  }

  let shelters = [], groups = [];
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
    // 太近的房子合成一棟，標數字（點了再選）
    groups = [];
    shelters.filter((s) => s.pos).slice().sort((a, b) => b.dogs.length - a.dogs.length).forEach((s) => {
      const gp = groups.find((g) => Math.abs(g.pos[0] - s.pos[0]) < 5 && Math.abs(g.pos[1] - s.pos[1]) < 4);
      if (gp) gp.list.push(s); else groups.push({ pos: s.pos, list: [s] });
    });
  }

  let mapScale = 3, hotName = null;
  function renderMap() {
    if (!baseMap) baseMap = drawBase();
    collect();
    const cv = $('#twmap');
    const avail = Math.min(window.innerWidth - 28, 480);
    mapScale = Math.max(2, Math.floor(avail / MW));
    const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const S = mapScale * dpr;
    cv.width = MW * S; cv.height = MH * S;
    cv.style.width = MW * mapScale + 'px'; cv.style.height = MH * mapScale + 'px';
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    const tmp = document.createElement('canvas'); tmp.width = MW; tmp.height = MH;
    const tg = tmp.getContext('2d');
    tg.drawImage(baseMap, 0, 0);
    groups.slice().sort((a, b) => a.pos[1] - b.pos[1]).forEach((gp) =>
      drawHouse(tg, gp.pos[0], gp.pos[1], gp.list.every((s) => s.stale), gp.list.some((s) => s.name === hotName)));
    g.drawImage(tmp, 0, 0, cv.width, cv.height);
    // 文字（高解析度直接畫，不放大，才不會糊）
    const label = (txt, x, y, size, color, align = 'left', weight = 700) => {
      g.font = `${weight} ${size * dpr}px -apple-system, "PingFang TC", "Microsoft JhengHei UI", sans-serif`;
      g.textAlign = align; g.textBaseline = 'middle';
      g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineJoin = 'round';
      g.strokeText(txt, x * S, y * S); g.fillStyle = color; g.fillText(txt, x * S, y * S);
    };
    INSETS.forEach(({ name, box: [x, y] }) => label(name, x + 2.5, y + 4, 11, PAL.coast));
    label('澎湖', 13, 98, 11, PAL.coast, 'center');
    label('台 灣 海 峽', 26, 148, 11, '#4f97b5', 'center', 500);
    label('太 平 洋', 106, 126, 11, '#4f97b5', 'center', 500);
    // 合併的房子：右上角數字
    groups.filter((gp) => gp.list.length > 1).forEach((gp) => {
      const cx = (gp.pos[0] + 4.5) * S, cyy = (gp.pos[1] - 7) * S, r = 4.3 * mapScale * dpr / 3 * 1.6;
      g.fillStyle = '#3b2f2a'; g.beginPath(); g.arc(cx, cyy, r, 0, Math.PI * 2); g.fill();
      g.font = `700 ${10 * dpr}px -apple-system, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#fff'; g.fillText(String(gp.list.length), cx, cyy + 0.5 * dpr);
    });
    // 清單
    const st = window.WFH.status(), mc = $('#mapCount');
    mc.classList.toggle('loading', st === 'loading');
    if (st !== 'ready') {   // 資料還沒到：只畫地圖，不要說「沒有狗狗」
      mc.textContent = st === 'loading' ? '還在載入收容所資料' : '收容所資料還沒載到';
      $('#shelterList').innerHTML = '';
      return;
    }
    const total = shelters.reduce((n, s) => n + s.dogs.length, 0);
    mc.textContent = `${shelters.length} 個收容所・${total.toLocaleString()} 隻`;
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
    const d = (gp) => Math.hypot(gp.pos[0] + 0.5 - x, gp.pos[1] - 3 - y);
    const near = groups.filter((gp) => d(gp) <= 6).sort((a, b) => d(a) - d(b));
    return near.length ? near[0].list : [];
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
    sfx('enter');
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
    park.top = GROUND - 2; // 柵欄、樹、收容所下面才是草地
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
    park.fx = []; park.press = null; park.toy = null;
    toyBtnReset();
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
    // 腳步對上位移：走路每格身體前進 stride 像素（著地的腳正好往後退這麼多）；跑步兩格一個跨步，約 6 像素一格
    const run = speed > d.speed * 1.6, per = run ? 6 : (d.f && d.f.stride) || 2;
    d.ft += Math.min(v, dist); if (d.ft >= per) { d.ft -= per; d.frame = (d.frame + 1) % 4; d.gx = d.x - (dx / dist) * d.ft; }
    // 走路時畫面上的身體只在換腳的那一格往前，著地的腳就不會在草地上滑
    if (!run && d.gx != null && Math.abs(d.gx - d.x) <= per + 0.5) d.wk = 1; else d.gx = null;
    return false;
  }
  function step(dt) {
    const pr = park.press;
    // 按住不動 0.45 秒 → 摸摸
    if (pr && pr.d && pr.mode === 'press' && performance.now() - pr.t0 > 450) {
      pr.mode = 'pet'; pr.d.state = 'pet'; pr.d.asleep = false; pr.d.ft = 0; pr.d.heartT = 0; buzz(); sfx('pet');
    }
    park.dogs.forEach((d) => {
      d.t -= dt; if (d.bang > 0) d.bang -= dt;
      if (d.state === 'held' && !(park.press && park.press.d === d && park.press.mode === 'drag')) release(d);   // 沒有手指捏著就一定放下來
      if (d.state === 'held') {
        swing(d, dt);
      } else if (d.state === 'toy') {
        if (!park.toy) rest(d);
      } else if (d.state === 'fall') {
        d.vz -= GRAV * dt; d.lift += d.vz * dt;
        d.rot = (d.rot || 0) * Math.exp(-9 * dt);
        if (d.vx) { d.x += d.vx * dt; d.vx *= Math.exp(-2 * dt); if (d.vx > 1) d.dir = 1; else if (d.vx < -1) d.dir = -1; clampIn(d); }
        if (d.lift <= 0) {
          if (!d.bounced && d.vz < -60) { d.bounced = true; d.vz = -d.vz * 0.35; d.lift = 0.01; buzz(); sfx('land'); }
          else { d.lift = 0; d.vz = 0; d.vx = 0; d.rot = 0; d.state = 'happy'; d.t = 1.2; d.frame = 0; puff(d.x, d.y); }
        }
      } else if (d.state === 'pet') {
        d.ft += dt; if (d.ft > 0.12) { d.ft = 0; d.frame = d.frame ? 0 : 1; }
        d.heartT -= dt;
        if (d.heartT <= 0) { d.heartT = 0.32; sfx('pet'); park.fx.push({ k: 'heart', x: d.x + (Math.random() - 0.5) * 8, y: d.y - (d.f.bbox.y1 - d.f.bbox.y0) - 2, t: 0 }); }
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
    toyStep(dt);
    park.fx.forEach((f) => { f.t += dt; });
    park.fx = park.fx.filter((f) => f.t < (f.k === 'heart' ? 0.9 : f.k === 'ring' ? 0.45 : f.k === 'crumb' ? 0.5 : 0.35));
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
  const sfx = (name) => { if (window.WFHSfx) window.WFHSfx.play(name); };
  function buzz() {
    try { const H = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics; if (H) H.impact({ style: 'LIGHT' }); } catch {}
  }
  // ---- 拎起來：抓後頸，身體像鐘擺一樣吊著晃 ----
  const HANG = 26, GRAV = 520;
  function pivotOf(d) {
    if (d.piv) return d.piv;
    const img = d.f.stand, b = d.f.bbox, g = img.getContext('2d');
    const data = g.getImageData(0, 0, img.width, img.height).data, mid = (b.x0 + b.x1) / 2;
    let top = null;
    for (let y = 0; y < img.height && !top; y++) for (let x = img.width - 1; x >= mid; x--) if (data[(y * img.width + x) * 4 + 3]) { top = { x, y }; break; }
    const p = top ? { x: Math.max(mid, top.x - 2), y: top.y + 3 } : { x: b.x1 - 5, y: b.y0 + 3 };
    const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    d.piv = { p, c, L: Math.max(6, Math.hypot(c.x - p.x, c.y - p.y)) };
    return d.piv;
  }
  // 被拎著用正面垂吊的姿勢（hang）：捏點在頭頂正中間後方（後頸），身體自然垂直
  function scruffOf(d) {
    if (d.scruff) return d.scruff;
    const img = d.f.hang, g = img.getContext('2d'), data = g.getImageData(0, 0, img.width, img.height).data;
    let x0 = img.width, x1 = 0, y0 = img.height, y1 = 0, topC = 0;
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (data[(y * img.width + x) * 4 + 3]) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const mx = Math.round((x0 + x1) / 2);
    while (topC < img.height && !data[(topC * img.width + mx) * 4 + 3]) topC++;
    const p = { x: mx + 0.5, y: topC + 1 }, c = { x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2 };
    d.scruff = { p, c, L: Math.max(6, c.y - p.y), x0, x1, y0, y1 };
    return d.scruff;
  }
  function grab(d) {
    const { L } = scruffOf(d), hx = d.x, hy = d.y - HANG;
    // 一拎起來身體先往行進方向甩一下，再自己盪回垂直
    const a0 = 0.35 * (d.dir > 0 ? 1 : -1);
    d.B = { x: hx - L * Math.sin(a0), y: hy + L * Math.cos(a0) }; d.Bp = { ...d.B };
    d.delta = a0; d.omega = 0; d.phi = a0; d.paddle = 0; d.ft = 0;
  }
  function swing(d, dt) {
    const { L } = scruffOf(d), hx = d.x, hy = d.y - HANG, k = Math.min(dt, 1 / 30);
    const damp = Math.exp(-2.2 * k);
    let nx = d.B.x + (d.B.x - d.Bp.x) * damp, ny = d.B.y + (d.B.y - d.Bp.y) * damp + GRAV * k * k;
    d.Bp = d.B;
    let ang = Math.atan2(-(nx - hx), ny - hy);
    ang = Math.max(-1.0, Math.min(1.0, ang));       // 最多甩到約 57°，不會翻過頭
    d.B = { x: hx - Math.sin(ang) * L, y: hy + Math.cos(ang) * L };
    const delta = ang;
    let dd = delta - d.delta; if (dd > Math.PI) dd -= 2 * Math.PI; if (dd < -Math.PI) dd += 2 * Math.PI;
    d.omega = dd / k; d.delta = delta; d.phi = delta;
    d.vx = Math.max(-140, Math.min(140, (d.B.x - d.Bp.x) / k));
    // 像被捏後頸的貓：全身放軟不掙扎；晃的時候前腳跟著輕輕擺，靜下來偶爾瞇眼甩一下尾巴
    d.ft += dt;
    if (Math.abs(d.omega) > 1.6) { if (d.ft > 0.16) { d.ft = 0; d.paddle = d.paddle === 1 ? 0 : 1; } }
    else if (d.ft > 0.7) { d.ft = 0; d.paddle = d.paddle !== 3 && Math.random() < 0.35 ? 3 : 0; }
  }
  function release(d) {
    const { c } = pivotOf(d);
    d.rot = (d.phi || 0) * 0.5;
    d.x = d.B.x;                      // 落在身體正下方
    d.lift = Math.max(2, d.y - DogSprite.FOOT + c.y - d.B.y);
    d.vz = 0; d.state = 'fall';
  }

  // 捏著後頸的手指（拇指＋食指），指尖中間夾著一小撮皮
  const HAND = [
    '..oooo..',
    '.ossssoo',
    'osssssso',
    'osshssso',
    'ossoosso',
    '.os..so.',
    '.oo..oo.',
  ];
  function pinch(g, x, y, img, p) {
    const col = { o: '#6b4630', s: '#f3cfa6', h: '#fbe3c8' };
    let fur = null;
    try { const d = img.getContext('2d').getImageData(Math.floor(p.x), p.y + 1, 1, 1).data; if (d[3]) fur = `rgb(${d[0]},${d[1]},${d[2]})`; } catch {}
    const ox = x - 4, oy = y - 6;
    if (fur) { g.fillStyle = '#4a3326'; g.fillRect(ox + 2, oy + 4, 4, 3); g.fillStyle = fur; g.fillRect(ox + 3, oy + 4, 2, 3); }
    HAND.forEach((row, j) => [...row].forEach((c, i) => { if (col[c]) { g.fillStyle = col[c]; g.fillRect(ox + i, oy + j, 1, 1); } }));
  }


  // ================= 玩具（看一段廣告，丟一個玩具進狗園玩一次） =================
  // 像素圖：o 外框、a 主色、b 亮色、c 暗色
  const TOY_ART = {
    ball:    { rows: ['.ooo.', 'obaao', 'oaaco', 'oacco', '.ooo.'], col: { o: '#5a2a22', a: '#e0505f', b: '#ffd2d2', c: '#b8333f' } },
    bone:    { rows: ['oo.....oo', 'obooooobo', '.oaaaaao.', 'ocoooooco', 'oo.....oo'], col: { o: '#7a5a3a', a: '#fff6e2', b: '#fffdf8', c: '#e8d6b4' } },
    biscuit: { rows: ['.ooo.', 'oacao', 'oaaao', '.ooo.'], col: { o: '#6b4426', a: '#d9a05b', c: '#8a5a2e' } },
  };
  const TOY_INFO = {
    ball: { name: '皮球', desc: '丟出去讓牠們追' },
    bone: { name: '大骨頭', desc: '搶到的慢慢啃' },
    biscuit: { name: '狗餅乾', desc: '大家一起吃' },
  };
  function drawToy(g, kind, x, y, k = 1) {
    const A = TOY_ART[kind], w = A.rows[0].length, h = A.rows.length;
    const ox = Math.round(x - w * k / 2), oy = Math.round(y - h * k / 2);
    A.rows.forEach((row, j) => [...row].forEach((ch, i) => { const c = A.col[ch]; if (c) { g.fillStyle = c; g.fillRect(ox + i * k, oy + j * k, k, k); } }));
  }
  // 嘴巴位置：這張圖最右邊（鼻尖）那一格往下 2 格
  function mouthIn(img) {
    if (img._mouth) return img._mouth;
    const g = img.getContext('2d'), D = g.getImageData(0, 0, img.width, img.height).data;
    let mx = -1, my = 0;
    for (let x = img.width - 1; x >= 0 && mx < 0; x--) for (let y = 0; y < img.height * 0.8; y++) if (D[(y * img.width + x) * 4 + 3]) { mx = x; my = y; }
    img._mouth = { x: Math.max(0, mx - 1), y: my + 2 };
    return img._mouth;
  }
  const home = () => ({ x: park.W / 2, y: park.H - 12 });
  const free = (d) => d.state !== 'held' && d.state !== 'fall' && d.state !== 'pet';
  const near = (x, y, n, pool = park.dogs) => pool.filter(free).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, n);
  function toyJob(d, job, t = 30) { d.state = 'toy'; d.job = job; d.t = t; d.frame = 0; d.ft = 0; d.asleep = false; d.wagT = 0; }
  function inGrass(x, y) { return { x: Math.min(Math.max(x, 10), park.W - 10), y: Math.min(Math.max(y, park.top + 14), park.H - 8) }; }
  function dropItem(kind, x, y, z = 70) { return { kind, x, y, z, vz: 0, vx: 0, vy: 0, carrier: null, gone: false, tgt: null }; }

  function startToy(kind) {
    if (!park || park.mode === 'list' || !park.dogs || !park.dogs.length) return;
    endToy(true);
    const c = home();
    const T = park.toy = { kind, items: [], t: 0, max: kind === 'ball' ? 45 : 30, throws: 0, ready: 0 };
    if (kind === 'ball') { const it = dropItem('ball', c.x, c.y, 0); T.items.push(it); throwBall(it, null); }
    else if (kind === 'bone') { const p = inGrass(park.W / 2 + (Math.random() - 0.5) * 30, (park.top + park.H) / 2); T.items.push(dropItem(kind, p.x, p.y)); sfx('throw'); }
    else {
      const n = Math.min(8, Math.max(4, park.dogs.length));
      for (let i = 0; i < n; i++) { const p = inGrass(16 + Math.random() * (park.W - 32), park.top + 18 + Math.random() * (park.H - park.top - 30)); const it = dropItem('biscuit', p.x, p.y, 60 + i * 14); T.items.push(it); }
      sfx('throw');
    }
    $('#toyBtn').disabled = true; $('#toyBtn').textContent = '玩耍中…';
    if (kind === 'ball' && !localStorage.getItem('wfh-ballTip')) { try { localStorage.setItem('wfh-ballTip', '1'); } catch {} setTimeout(() => window.WFH.helpers.toast('球撿回來後，點草地就能把球丟過去'), 600); }
    buzz();
  }
  function endToy(quiet) {
    if (!park || !park.toy) return;
    park.toy.items.forEach((it) => { if (!it.gone && !quiet) puff(it.x, it.y); });
    park.dogs.forEach((d) => { if (d.state === 'toy') { if (quiet) rest(d); else { d.state = 'happy'; d.t = 1 + Math.random(); d.frame = 0; } } d.carry = null; });
    park.toy = null;
    toyBtnReset();
  }
  function toyBtnReset() { const b = $('#toyBtn'); if (b) { b.disabled = false; b.textContent = '給玩具'; } }
  // 從某隻狗嘴裡（或草地下方）丟出去，落點 tx,ty（沒給就隨機）
  function throwBall(it, at) {
    const T = park.toy, from = it.carrier ? it.carrier.mouthAt || { x: it.x, y: it.y } : { x: it.x, y: it.y };
    if (it.carrier) { it.carrier.carry = null; it.carrier = null; }
    const to = inGrass(at ? at.x : 16 + Math.random() * (park.W - 32), at ? at.y : park.top + 16 + Math.random() * (park.H - park.top - 50));
    const F = 0.85;
    it.x = from.x; it.y = from.y; it.z = 6; it.vx = (to.x - from.x) / F; it.vy = (to.y - from.y) / F; it.vz = 300 * F / 2;
    T.ready = 0; T.throws++; sfx('throw');
    near(to.x, to.y, 4).forEach((d) => toyJob(d, 'chase', 12));
  }
  function physItem(it, dt) {
    if (it.carrier || it.gone) return;
    if (it.z > 0 || it.vz) {
      it.vz -= 300 * dt; it.z += it.vz * dt; it.x += it.vx * dt; it.y += it.vy * dt;
      if (it.z <= 0) {
        it.z = 0;
        if (Math.abs(it.vz) > 40) { it.vz = -it.vz * 0.42; it.vx *= 0.6; it.vy *= 0.6; if (it.kind !== 'biscuit') puff(it.x, it.y); }
        else { it.vz = 0; it.vx *= 0.5; it.vy *= 0.5; }
      }
    } else if (Math.hypot(it.vx, it.vy) > 1) {   // 在草地上滾
      it.x += it.vx * dt; it.y += it.vy * dt; const f = Math.exp(-3 * dt); it.vx *= f; it.vy *= f;
    } else { it.vx = it.vy = 0; }
    const p = inGrass(it.x, it.y); it.x = p.x; it.y = p.y;
  }
  const landed = (it) => !it.gone && !it.carrier && it.z < 3;
  function grabbed(d, it) { it.carrier = d; d.carry = it.kind; it.vx = it.vy = it.vz = 0; it.z = 0; buzz(); sfx('catch'); }
  function crumbs(x, y) { for (let i = 0; i < 4; i++) park.fx.push({ k: 'crumb', x: x + (Math.random() - 0.5) * 6, y: y - 2, vx: (Math.random() - 0.5) * 20, t: 0 }); }

  function toyStep(dt) {
    const T = park.toy; if (!T) return;
    T.t += dt;
    T.items.forEach((it) => physItem(it, dt));
    const toyDogs = park.dogs.filter((d) => d.state === 'toy');
    // 被拎走的狗：嘴裡的東西掉下來
    T.items.forEach((it) => { if (it.carrier && it.carrier.state !== 'toy') { const m = it.carrier.mouthAt || it; it.x = m.x; it.y = it.carrier.y; it.z = 4; it.vz = 0; it.carrier.carry = null; it.carrier = null; } });
    if (T.kind === 'ball') {
      const it = T.items[0];
      toyDogs.forEach((d) => {
        if (d.job === 'chase') {
          if (it.carrier) { rest(d); d.wagT = 1.2; return; }
          d.tx = it.x; d.ty = it.y; walkTo(d, dt, d.speed * 3.2);
          if (landed(it) && Math.hypot(d.x - it.x, d.y - it.y) < 6) { grabbed(d, it); d.job = 'carry'; const h = home(); d.tx = h.x + (Math.random() - 0.5) * 16; d.ty = h.y - 4; }
        } else if (d.job === 'carry') {
          if (walkTo(d, dt, d.speed * 2.4)) { d.job = 'wait'; d.pose = 'sit'; T.ready = 0.01; }
        } else if (d.job === 'wait') {
          d.ft += dt; if (d.ft > 0.2) { d.ft = 0; d.frame = d.frame ? 0 : 1; }
        }
      });
      if (T.ready > 0) {
        T.ready += dt;
        if (T.throws >= 5) { if (T.ready > 1.2) endToy(); }
        else if (T.ready > 3.5) throwBall(it, null);       // 沒有點草地就自己再丟一次
      }
      if (!it.carrier && landed(it) && !toyDogs.some((d) => d.job === 'chase') && T.t > 2) near(it.x, it.y, 2).forEach((d) => toyJob(d, 'chase', 12));
    } else if (T.kind === 'bone') {
      const it = T.items[0];
      if (landed(it) && !T.started) { T.started = true; near(it.x, it.y, 4).forEach((d) => toyJob(d, 'chase', 15)); }
      toyDogs.forEach((d) => {
        if (d.job === 'chase') {
          if (it.carrier) { d.job = 'watch'; d.tx = it.carrier.x + (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 8); d.ty = it.carrier.y + (Math.random() - 0.5) * 10; return; }
          d.tx = it.x; d.ty = it.y; walkTo(d, dt, d.speed * 3);
          if (landed(it) && Math.hypot(d.x - it.x, d.y - it.y) < 6) {
            grabbed(d, it); d.job = 'carry'; const p = inGrass(d.x + (Math.random() < 0.5 ? -1 : 1) * 30, d.y + (Math.random() - 0.5) * 20); d.tx = p.x; d.ty = p.y;
          }
        } else if (d.job === 'carry') {
          if (walkTo(d, dt, d.speed * 2)) { d.job = 'chew'; d.pose = 'lie'; d.chew = 12; }
        } else if (d.job === 'chew') {
          d.chew -= dt; d.ft += dt; if (d.ft > 0.25) { d.ft = 0; d.frame = d.frame ? 0 : 1; if (Math.random() < 0.35 && d.mouthAt) crumbs(d.mouthAt.x, d.mouthAt.y); }
          if (d.chew <= 0) { it.gone = true; puff(d.x, d.y); sfx('happy'); d.carry = null; d.state = 'smile'; d.t = 2; d.frame = 0; toyDogs.forEach((o) => { if (o !== d && o.state === 'toy') { o.state = 'happy'; o.t = 1; } }); park.toy = null; toyBtnReset(); }
        } else if (d.job === 'watch') {
          if (walkTo(d, dt, d.speed * 1.5)) { d.pose = 'sit'; d.ft += dt; if (d.ft > 0.3) { d.ft = 0; d.frame = d.frame ? 0 : 1; } if (it.carrier) d.dir = it.carrier.x > d.x ? 1 : -1; }
        }
      });
    } else {   // 餅乾
      const left = T.items.filter((it) => !it.gone);
      if (!left.length) { park.dogs.forEach((d) => { if (d.state === 'toy') { d.state = 'smile'; d.t = 1.6; d.frame = 0; } }); park.toy = null; toyBtnReset(); return; }
      park.dogs.filter(free).forEach((d) => {
        if (d.state === 'toy' && d.job === 'eat') {
          d.ft += dt; if (d.ft > 0.15) { d.ft = 0; d.frame = d.frame ? 0 : 1; }
          if ((d.eatT -= dt) <= 0) { d.job = 'chase'; d.tgt = null; }
          return;
        }
        if (d.state === 'toy' && d.tgt && !d.tgt.gone) {
          const it = d.tgt; d.tx = it.x; d.ty = it.y; walkTo(d, dt, d.speed * 2.8);
          if (landed(it) && Math.hypot(d.x - it.x, d.y - it.y) < 5) {
            it.gone = true; crumbs(it.x, it.y); park.fx.push({ k: 'heart', x: d.x, y: d.y - (d.f.bbox.y1 - d.f.bbox.y0) - 2, t: 0 });
            d.job = 'eat'; d.eatT = 0.8; d.tgt = null; buzz(); sfx('crunch');
          }
          return;
        }
        const avail = left.filter((it) => it.z < 30 && !park.dogs.some((o) => o.tgt === it));
        if (!avail.length) { if (d.state === 'toy') { d.state = 'happy'; d.t = 1; } return; }
        if (d.state !== 'toy' && Math.random() > dt * 3) return;   // 大家陸續發現
        const it = avail.sort((p, q) => Math.hypot(p.x - d.x, p.y - d.y) - Math.hypot(q.x - d.x, q.y - d.y))[0];
        toyJob(d, 'chase', 20); d.tgt = it; d.bang = 0.8;
      });
    }
    if (park.toy && T.t > T.max) endToy();
  }
  function paintToys(g, front) {
    const T = park.toy; if (!T) return;
    T.items.forEach((it) => {
      if (it.gone || it.carrier) return;
      if (!front) { g.fillStyle = '#6fae55'; const w = it.kind === 'biscuit' || it.kind === 'ball' ? 4 : 8; g.fillRect(Math.round(it.x - w / 2) + 1, Math.round(it.y) + 1, w, 1); }
      if (front === it.z > 2) drawToy(g, it.kind, it.x, it.y - it.z - 3, it.kind === 'bone' ? 1 : 2);
    });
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
      case 'held': return d.paddle === 1 ? f.hang1 : d.paddle === 3 ? f.hang2 : f.hang;
      case 'toy':
        if (d.job === 'chase' || d.job === 'carry') return d.frame % 2 ? f.run2 : f.run1;
        if (d.job === 'chew') return w ? f.lieWag : f.lie;
        if (d.job === 'wait' || (d.job === 'watch' && d.pose === 'sit')) return w ? f.sitWag : f.sit;
        if (d.job === 'eat') return w ? f.wag : f.stand;
        return [f.step1, f.step2, f.step3, f.step4][d.frame % 4];
      case 'run': case 'come': return d.frame % 2 ? f.run2 : f.run1;
      case 'smile': return w ? f.smileHappy : f.smile;
      case 'wave': return w ? f.wave2 : f.wave1;
      default: return [f.step1, f.step2, f.step3, f.step4][d.frame % 4];
    }
  }
  function paintPark() {
    const cv = $('#parkCanvas'), g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(park.bg, 0, 0);
    paintToys(g, false);
    const sorted = park.dogs.slice().sort((a, b) => (a.state === 'held') - (b.state === 'held') || a.y - b.y);   // 拎著的狗永遠畫在最上面
    sorted.forEach((d) => {
      const img = spriteOf(d), b = img.bb || d.f.bbox, a0 = d.f.bbox;
      const cx = (a0.x0 + a0.x1) / 2;
      const drawX = d.wk ? d.gx : d.x; d.wk = 0;
      const ox = Math.round(drawX - cx), oy = Math.round(d.y - d.lift - DogSprite.FOOT);
      // 地面影子（往右偏 2px；抱起來時變小）
      const held = d.state === 'held' && d.B;
      const lift = held ? HANG : d.lift, sx0 = held ? d.B.x : d.x;
      const sw = Math.max(4, Math.round((b.x1 - b.x0) * 0.7 * (1 - Math.min(lift, 24) / 34))), sy = Math.round(d.y) + 1;
      g.fillStyle = '#6fae55';
      g.fillRect(Math.round(sx0 - sw / 2) + 2, sy, sw, 1); g.fillRect(Math.round(sx0 - sw / 2) + 3, sy + 1, sw - 2, 1);
      if (held) {   // 手指捏著後頸，身體正面垂下、繞捏點晃
        const s = scruffOf(d), hx = Math.round(d.x), hy = Math.round(d.y - HANG);
        g.save(); g.translate(hx, hy); g.rotate(d.phi);
        g.drawImage(img, -Math.round(s.p.x), -s.p.y); g.restore();
        pinch(g, hx, hy, img, s.p);
        d.box = { x: Math.round(d.B.x) - 8, y: hy - 6, w: 16, h: 32 };
        return;
      }
      if (d.state === 'fall' && Math.abs(d.rot || 0) > 0.02) {   // 落下時把身體轉正
        const { c } = pivotOf(d), px = ox + (d.dir > 0 ? c.x : DogSprite.W - c.x), py = oy + c.y;
        g.save(); g.translate(px, py); g.rotate(d.rot); g.translate(-px, -py);
        if (d.dir > 0) g.drawImage(img, ox, oy); else { g.translate(ox + DogSprite.W, oy); g.scale(-1, 1); g.drawImage(img, 0, 0); }
        g.restore();
        d.box = { x: ox + b.x0, y: oy + b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 };
        return;
      }
      d.box = d.dir > 0 ? { x: ox + b.x0, y: oy + b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 }
        : { x: ox + (DogSprite.W - 1 - b.x1), y: oy + b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 };
      if (d.dir > 0) g.drawImage(img, ox, oy);
      else { g.save(); g.translate(ox + DogSprite.W, oy); g.scale(-1, 1); g.drawImage(img, 0, 0); g.restore(); }
      { const m = mouthIn(img); d.mouthAt = { x: d.dir > 0 ? ox + m.x + 0.5 : ox + DogSprite.W - m.x - 0.5, y: oy + m.y }; }
      if (d.carry) drawToy(g, d.carry, d.mouthAt.x + d.dir * (d.carry === 'ball' ? 2 : 0), d.mouthAt.y, d.carry === 'bone' ? 1 : 2);
      if (window.WFH.isFav(d.a.animal_id)) {
        const hx = d.box.x + Math.round(d.box.w / 2) - 2, hy = d.box.y - 6;
        pat(g, HEART, hx, hy, '#e0505f');
      }
      if (d.bang > 0) {  // 被叫到時頭上冒「!」
        const bx = d.box.x + Math.round(d.box.w / 2) - 2, by = d.box.y - 11;
        pat(g, BANG, bx, by, '#3b2f2a', '#fffdf8');
      }
    });
    paintToys(g, true);
    park.fx.forEach((f) => {
      if (f.k === 'heart') {
        const y = Math.round(f.y - f.t * 14), x = Math.round(f.x + Math.sin(f.t * 9) * 1.5) - 2;
        if (f.t < 0.75 || Math.floor(f.t * 20) % 2) pat(g, HEART, x, y, '#e0505f');
      } else if (f.k === 'ring') {
        const r = 2 + f.t * 14, n = 16;
        g.fillStyle = '#fffdf8';
        for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; g.fillRect(Math.round(f.x + Math.cos(t) * r), Math.round(f.y + Math.sin(t) * r * 0.5), 1, 1); }
      } else if (f.k === 'crumb') {
        g.fillStyle = '#c08a4a'; g.fillRect(Math.round(f.x + f.vx * f.t), Math.round(f.y - 6 * f.t + 30 * f.t * f.t), 1, 1);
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

  // 收容所背景：兩種場景（A 溫馨小屋、C 森林木屋），用收容所名字決定用哪一種和細節（顏色、左右、步道彎法、樹、池塘…），
  // 同一間收容所每次進去都長一樣，不同收容所稍微不同。下方都是草地。
  const GROUND = 54;   // 草地從這裡開始（柵欄底）
  const strHash = (str) => { let h = 2166136261; for (const ch of String(str || '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const seeded = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function drawPark(W, H, name) {
    const seed = strHash(name), R = seeded(seed);
    // 顏色另外用一串亂數，跟螢幕寬度無關：同一間收容所在不同尺寸的手機上顏色都一樣
    const RC = seeded(seed ^ 0x5bd1e995);
    const pick = (arr) => arr[Math.floor(RC() * arr.length)];
    const so = seed % 997;   // 草地紋理也跟著收容所不同
    const hs = (x, y) => hash(x + so, y + so * 3);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
    const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const disc = (cx, cy, r, col) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) px(cx + x, cy + y, col); };
    const oval = (cx, cy, rx, ry, col) => { for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) px(cx + x, cy + y, col); };
    const INK = '#4a3a32';
    const left = R() < 0.5;                       // 房子在左邊還是右邊
    const forest = R() < 0.5;                     // A 溫馨小屋 或 C 森林木屋
    const grass = (y0, cols, stripe) => { for (let y = y0; y < H; y++) for (let x = 0; x < W; x++) { const band = noise((x + so) / stripe * 1.5, (y + so) / stripe * 2) > 0.5; /* 不規則的深淺草叢塊，不用直條紋（看起來像破圖） */ const r = hs(x, y); px(x, y, r < 0.03 ? cols[2] : r < 0.045 ? cols[3] : band ? cols[0] : cols[1]); } };
    const tufts = (y0, col, skip) => { for (let i = 0; i < W * H / 520; i++) { const x = Math.floor(hs(i, 7) * W), y = y0 + Math.floor(hs(i, 13) * (H - y0 - 2)); if (skip(x, y)) continue; px(x, y, col); px(x + 2, y, col); px(x + 1, y - 1, col); } };
    const flowers = (y0, skip, palette) => { for (let i = 0; i < W * H / 2600; i++) { const x0 = Math.floor(hs(i, 29) * W), y0b = y0 + Math.floor(hs(i, 31) * (H - y0 - 4)); if (skip(x0, y0b)) continue; const col = palette[i % palette.length]; for (let k = 0; k < 3; k++) { const x = x0 + Math.round((hs(i, 40 + k) - 0.5) * 8), y = y0b + Math.round((hs(i, 50 + k) - 0.5) * 5); px(x, y + 1, '#5fa149'); px(x, y, col); px(x - 1, y, col); px(x + 1, y, col); px(x, y - 1, col); px(x, y, '#f0a020'); } } };
    const FLOWERS = pick([['#ffffff', '#ffd84a', '#ff9fb0'], ['#ffffff', '#c9b6ff', '#ffd84a'], ['#ff9fb0', '#ffffff', '#ffb36b'], ['#ffd84a', '#ffffff', '#9fd3ff']]);
    const cloud = (cx, cy) => { [[0, 0, 4], [5, -2, 5], [11, 0, 4], [6, 1, 4]].forEach(([dx, dy, r]) => disc(cx + dx, cy + dy, r, '#ffffff')); rect(cx - 3, cy + 3, 18, 2, '#eef7fb'); };
    // 腳掌招牌
    const paw = (x, y, col) => { disc(x, y, 4, INK); disc(x, y, 3, '#fff7ec'); [[0, 1], [-1, 1], [1, 1], [0, 2], [-2, -1], [0, -2], [2, -1]].forEach(([dx, dy]) => px(x + dx, y + dy, col)); };

    if (!forest) {
      // ===== A 溫馨小屋 =====
      const sky = ['#bfe3f1', '#c8e8f3', '#d3edf4', '#def1f2', '#e8f3ec'];
      for (let y = 0; y < 40; y++) rect(0, y, W, 1, sky[Math.min(sky.length - 1, Math.floor(y / 8))]);
      for (let k = 0; k < 3; k++) cloud(Math.round(R() * (W - 16)), 4 + Math.round(R() * 12));
      const ph = R() * 6;
      for (let x = 0; x < W; x++) {
        const h1 = 11 + Math.round(4 * Math.sin(x / 17 + ph) + 2 * Math.sin(x / 7.1));
        rect(x, 40 - h1, 1, h1, '#b9dcb0');
        const h2 = 6 + Math.round(3 * Math.sin(x / 11 + 2 + ph) + 2 * Math.sin(x / 4.7));
        rect(x, 42 - h2, 1, h2 + 2, '#a3cf96');
      }
      grass(40, ['#8fd070', '#89ca69', '#7fc061', '#a8de88'], 16 + Math.floor(R() * 8));
      const bw = 56 + Math.floor(R() * 10), bx = left ? 5 : W - 5 - bw, wallTop = 28, base = GROUND - 2;
      const doorX = bx + Math.floor(bw / 2) + (R() < 0.5 ? -8 : 8);
      // 步道
      const amp = 12 + R() * 14, pph = R() * 6, drift = (left ? 1 : -1) * (0.05 + R() * 0.12);
      const pathX = (y) => doorX + Math.round(Math.sin((y - GROUND) / (30 + amp) + pph) * amp - Math.sin(pph) * amp + (y - GROUND) * drift);
      const PATH = pick([['#ecdcb4', '#d9c08f', '#d6bf92'], ['#e6dccb', '#cbbda4', '#d8ccb6'], ['#f0d6b0', '#d9b48a', '#e0c29a']]);
      for (let y = GROUND - 2; y < H; y++) {
        const cx = pathX(y), w = 7 + Math.min(4, Math.floor((y - GROUND) / 30));
        for (let x = cx - w; x <= cx + w; x++) px(x, y, x === cx - w || x === cx + w ? PATH[1] : hs(x, y + 999) < 0.06 ? PATH[2] : PATH[0]);
        if (hs(cx, y) < 0.08) px(cx + Math.round((hs(y, cx) - 0.5) * w), y, '#c9ad7b');
      }
      // 樹（房子另一側）
      const tree = (tx, ty, r) => {
        rect(tx - 1, ty, 3, GROUND - ty - 4, '#7a4b31'); rect(tx + 1, ty, 1, GROUND - ty - 4, '#5e3a25');
        disc(tx, ty - r + 2, r + 1, '#2f6b3a'); disc(tx, ty - r + 2, r, '#4f9a48');
        disc(tx - 2, ty - r, r - 2, '#62ad52'); disc(tx - 3, ty - r - 1, Math.max(1, r - 5), '#7cc463');
      };
      const gap = 32 + Math.floor(R() * 14);
      const tFrom = left ? bx + bw + 14 : 10, tTo = left ? W - 6 : bx - 12;
      for (let x = tFrom + Math.floor(R() * 10); x < tTo; x += gap) tree(x, 30 + Math.floor(R() * 4), 7 + Math.floor(R() * 4));
      // 房子
      const WALL = pick(['#fbf0dc', '#fde9e4', '#f1f5e6', '#fff6d8']);
      const ROOF = pick([['#e8694c', '#d9573f'], ['#6a9fcf', '#5a8fc0'], ['#7aa860', '#6a9850'], ['#c27a4a', '#a8683c'], ['#e88aa0', '#d4768c']]);
      const AWN = pick(['#ec8456', '#5b8fd6', '#7fc59a', '#e88aa0', '#f2b84b']);
      rect(bx, wallTop, bw, base - wallTop, WALL);
      for (let y = wallTop + 3; y < base; y += 4) rect(bx + 1, y, bw - 2, 1, 'rgba(160,120,70,.10)');
      rect(bx, base - 4, bw, 4, '#c98e5a'); rect(bx, base - 4, bw, 1, '#a8703f');
      rect(bx, wallTop, 1, base - wallTop, INK); rect(bx + bw - 1, wallTop, 1, base - wallTop, INK); rect(bx, base - 1, bw, 1, INK);
      for (let i = 0; i < 12; i++) { const x0 = bx - 4 + i, w = bw + 8 - 2 * i; rect(x0, wallTop - 1 - i, w, 1, ROOF[i % 3 === 2 ? 1 : 0]); px(x0, wallTop - 1 - i, INK); px(x0 + w - 1, wallTop - 1 - i, INK); }
      rect(bx - 4, wallTop, bw + 8, 1, INK); rect(bx + 8, wallTop - 12, bw - 16, 1, INK);
      rect(bx - 3, wallTop + 1, bw + 6, 1, 'rgba(120,80,40,.15)');
      if (R() < 0.7) { const cx = left ? bx + bw - 14 : bx + 9; rect(cx, wallTop - 14, 5, 6, '#c98e5a'); rect(cx, wallTop - 14, 5, 1, INK); }
      const dx = doorX - 5;
      rect(dx, base - 15, 11, 14, '#9a6440'); rect(dx + 1, base - 14, 9, 13, '#b97a4e'); rect(dx + 5, base - 14, 1, 13, '#9a6440'); px(dx + 7, base - 8, '#f7cf6a');
      for (let i = 0; i < 15; i++) rect(dx - 2 + i, base - 19, 1, 3, i % 4 < 2 ? AWN : '#fff7ec');
      paw(doorX, wallTop + 3, AWN);
      const wins = [bx + 5, bx + bw - 15].filter((wx) => Math.abs(wx + 5 - doorX) > 12);
      if (bw > 60 && Math.abs(bx + bw / 2 - doorX) > 4) wins.push(Math.round(doorX < bx + bw / 2 ? doorX + 10 : doorX - 20));
      wins.forEach((wx) => {
        const wy = base - 16;
        rect(wx, wy, 10, 8, INK); rect(wx + 1, wy + 1, 8, 6, '#9fd3e6'); rect(wx + 1, wy + 1, 3, 2, '#d8f0f8');
        rect(wx + 5, wy + 1, 1, 6, WALL); rect(wx + 1, wy + 4, 8, 1, WALL);
        rect(wx - 1, wy + 8, 12, 3, '#c98e5a'); rect(wx - 1, wy + 8, 12, 1, '#a8703f');
        for (let i = 0; i < 5; i++) { px(wx + 1 + i * 2, wy + 7, FLOWERS[i % 3]); px(wx + i * 2, wy + 8, '#5fa149'); }
      });
      // 白柵欄
      const fenceY = GROUND - 12, FENCE = pick([['#fffaf1', '#e6dccd', '#f3eadb'], ['#f4e3c8', '#d9c3a0', '#e9d5b3']]);
      for (let x = 0; x < W; x += 5) { if (x + 3 > bx - 1 && x < bx + bw + 1) continue; rect(x, fenceY + 1, 3, 11, FENCE[0]); px(x + 1, fenceY, FENCE[0]); rect(x + 2, fenceY + 1, 1, 11, FENCE[1]); }
      [fenceY + 3, fenceY + 8].forEach((y) => { if (bx > 1) rect(0, y, bx - 1, 2, FENCE[2]); rect(bx + bw + 1, y, Math.max(0, W - bx - bw - 1), 2, FENCE[2]); });
      // 樹叢
      const bFrom = left ? bx + bw + 6 : 2, bTo = left ? W : bx - 6;
      for (let x = bFrom; x < bTo; x += 20 + Math.floor(R() * 8)) {
        const r = 4 + Math.floor(R() * 2), cx = x + Math.floor(R() * 6);
        oval(cx + 1, GROUND + 1, r + 2, 2, '#7dbd5f');
        disc(cx, GROUND - 3, r + 1, '#3f8240'); disc(cx, GROUND - 3, r, '#5aa64c'); disc(cx - 1, GROUND - 4, r - 2, '#78c063');
        if (R() < 0.6) { px(cx + 1, GROUND - 5, FLOWERS[0]); px(cx - 2, GROUND - 2, FLOWERS[1]); }
      }
      // 小狗屋＋水碗（房子另一側；有些收容所沒有）
      if (R() < 0.8) {
        const kx = left ? W - 30 - Math.floor(R() * 20) : 14 + Math.floor(R() * 20), ky = GROUND + 4 + Math.floor(R() * 8);
        const KR = pick(['#5b8fd6', '#e8694c', '#7fc59a', '#f2b84b']);
        rect(kx, ky + 6, 20, 12, '#e7b77a'); rect(kx, ky + 6, 20, 1, INK); rect(kx, ky + 6, 1, 12, INK); rect(kx + 19, ky + 6, 1, 12, INK); rect(kx, ky + 17, 20, 1, INK);
        for (let i = 0; i < 8; i++) { rect(kx - 2 + i, ky + 6 - i, 24 - 2 * i, 1, i === 7 ? INK : KR); px(kx - 2 + i, ky + 6 - i, INK); px(kx + 21 - i, ky + 6 - i, INK); }
        disc(kx + 10, ky + 13, 4, '#5a3b2a'); rect(kx + 6, ky + 13, 9, 4, '#5a3b2a'); rect(kx + 1, ky + 18, 20, 1, '#79b95c');
        const wx = left ? kx - 10 : kx + 23, wy = ky + 15;
        rect(wx, wy, 7, 3, '#5b8fd6'); rect(wx + 1, wy, 5, 1, '#9fd3e6'); rect(wx, wy + 3, 7, 1, '#3f6fb0'); rect(wx + 1, wy + 4, 6, 1, '#79b95c');
      }
      const off = (x, y) => Math.abs(x - pathX(y)) < 12;
      tufts(GROUND + 6, '#5fa149', off); flowers(GROUND + 10, off, FLOWERS);
    } else {
      // ===== C 森林木屋 =====
      const sky = ['#bfe0ea', '#cde8ec', '#dcefe9'];
      for (let y = 0; y < 40; y++) rect(0, y, W, 1, sky[Math.min(2, Math.floor(y / 13))]);
      if (R() < 0.7) cloud(Math.round(R() * (W - 16)), 4 + Math.round(R() * 6));
      const pine = (x, base, h, dark) => { rect(x, base - 4, 2, 4, '#6b4128'); for (let i = 0; i < h; i++) { const w = Math.round((i / h) * h * 0.42) + 1; rect(x + 1 - w, base - 4 - h + i, w * 2, 1, (i % 4 === 0) ? (dark ? '#2b5d3a' : '#3f7d4a') : (dark ? '#356d43' : '#4c9556')); } };
      const dense = 9 + Math.floor(R() * 6);
      for (let x = -4; x < W; x += dense) pine(x + Math.floor(R() * 6), 44, 18 + Math.floor(R() * 14), true);
      for (let x = 2; x < W; x += dense + 6) pine(x + Math.floor(R() * 8), 50, 16 + Math.floor(R() * 10), false);
      grass(46, ['#8fcd6c', '#88c665', '#79b95a', '#a9da86'], 18 + Math.floor(R() * 6));
      // 木屋
      const hw = 52 + Math.floor(R() * 10), hx = left ? 6 : W - 6 - hw, top = 26, base = GROUND - 2;
      const LOG = pick([['#b77a48', '#8d5a33', '#d39a62'], ['#c48a56', '#9a6640', '#deaa74'], ['#a86c40', '#7e4f2c', '#c78d5c']]);
      const ROOF = pick([['#6e8f4a', '#5f8040'], ['#b4553f', '#9e4734'], ['#4f6f8f', '#43607d'], ['#8a6a4a', '#765a3e']]);
      for (let y = top; y < base; y += 3) { rect(hx, y, hw, 3, LOG[0]); rect(hx, y + 2, hw, 1, LOG[1]); px(hx, y + 1, LOG[2]); px(hx + hw - 1, y + 1, LOG[2]); }
      for (let i = 0; i < 13; i++) rect(hx - 4 + i, top - 1 - i, hw + 8 - 2 * i, 1, ROOF[i % 2]);
      rect(hx - 4, top - 1, hw + 8, 1, INK);
      const doorX = hx + Math.floor(hw / 2) + (R() < 0.5 ? -6 : 6);
      rect(doorX - 6, base - 15, 12, 15, INK); rect(doorX - 5, base - 14, 10, 14, '#7a4b31'); px(doorX + 3, base - 7, '#f7cf6a');
      [hx + 5, hx + hw - 15].filter((wx) => Math.abs(wx + 5 - doorX) > 12).forEach((wx) => { rect(wx, base - 15, 10, 9, INK); rect(wx + 1, base - 14, 8, 7, '#fff0b8'); rect(wx + 5, base - 14, 1, 7, INK); rect(wx + 1, base - 11, 8, 1, INK); });
      paw(doorX, top + 2, pick(['#ec8456', '#e88aa0', '#5b8fd6']));
      if (R() < 0.6) { const lx = left ? hx + hw + 3 : hx - 9; for (let k = 0; k < 3; k++) { rect(lx, base - 3 - k * 3, 7, 3, LOG[k % 2 ? 1 : 0]); px(lx + 6, base - 2 - k * 3, LOG[2]); } }   // 柴堆
      // 原木欄杆
      const fy = GROUND - 10;
      const fFrom = left ? hx + hw + 2 : 0, fTo = left ? W : hx - 2;
      for (let x = fFrom + 2; x < fTo; x += 14) { rect(x, fy, 3, 10, '#9a6440'); rect(x, fy, 3, 1, '#c98e5a'); }
      rect(fFrom, fy + 2, fTo - fFrom, 2, LOG[0]); rect(fFrom, fy + 6, fTo - fFrom, 2, LOG[0]);
      // 池塘（大小、位置每間不同）
      const prx = 22 + Math.floor(R() * 12), pry = 9 + Math.floor(R() * 5);
      const pcx = left ? Math.round(W * (0.62 + R() * 0.16)) : Math.round(W * (0.22 + R() * 0.16)), pcy = GROUND + 60 + Math.floor(R() * (H - GROUND - 120));
      oval(pcx, pcy, prx + 2, pry + 2, '#c8b38c'); oval(pcx, pcy, prx, pry, '#6fb6d8'); oval(pcx - 4, pcy - 2, prx - 8, Math.max(2, pry - 5), '#8ccbe6');
      rect(pcx - 12, pcy - 3, 6, 1, '#e6f6fb'); rect(pcx + 6, pcy + 2, 5, 1, '#e6f6fb');
      if (R() < 0.7) { oval(pcx + Math.round(prx / 2), pcy + 3, 4, 2, '#5da84c'); px(pcx + Math.round(prx / 2), pcy + 2, '#ff9fb0'); }
      [[-prx - 2, -pry + 1], [prx - 2, pry - 1], [-prx + 4, pry + 1]].forEach(([dx, dy]) => { oval(pcx + dx, pcy + dy, 3, 2, '#9a9a8c'); px(pcx + dx - 1, pcy + dy - 1, '#c4c4b6'); });
      // 踏腳石：從門口往下
      const amp = 6 + R() * 8, sph = R() * 6, sdr = (left ? 1 : -1) * (R() * 1.2);
      const stoneX = (i) => doorX + Math.round(Math.sin(i / 2 + sph) * amp - Math.sin(sph) * amp + i * sdr);
      for (let i = 0; i * 16 + GROUND + 8 < H; i++) { const y = GROUND + 8 + i * 16, x = stoneX(i); if (Math.abs(x - pcx) < prx + 6 && Math.abs(y - pcy) < pry + 6) continue; oval(x, y, 5, 3, '#cfc6b4'); oval(x - 1, y - 1, 3, 1, '#e7e0d0'); }
      const off = (x, y) => Math.abs(x - stoneX(Math.round((y - GROUND - 8) / 16))) < 8 || ((x - pcx) ** 2) / ((prx + 4) ** 2) + ((y - pcy) ** 2) / ((pry + 4) ** 2) < 1;
      tufts(GROUND + 6, '#5d9f45', off); flowers(GROUND + 10, off, FLOWERS);
    }
    return c;
  }

  // 狗園／圖鑑切換
  const LIST_PAGE = 60;
  function setMode(mode) {
    park.mode = mode;
    try { localStorage.setItem('wfh-parkMode', mode); } catch {}
    document.querySelectorAll('#parkSeg button').forEach((b) => { b.classList.toggle('on', b.dataset.mode === mode); b.setAttribute('aria-selected', b.dataset.mode === mode ? 'true' : 'false'); });
    const isList = mode === 'list';
    $('#parkCanvas').hidden = isList; $('#parkList').hidden = !isList;
    // 第一次進狗園：說明卡；之後只在上方淡入一行「點狗狗看資料」，3 秒後消失
    const hint = $('#parkHint'), tips = $('#parkTips');
    clearTimeout(park.hintT); hint.hidden = true; hint.classList.remove('fade'); tips.hidden = true;
    if (!isList) {
      if (!localStorage.getItem('wfh-parkTips')) tips.hidden = false;
      else {
        // 計時器回來時可能已經離開這間收容所（park 變成 null 或換了一間），所以記住是哪一次
        const me = park;
        hint.hidden = false;
        me.hintT = setTimeout(() => { hint.classList.add('fade'); const t = setTimeout(() => { hint.hidden = true; }, 700); if (park === me) me.hintT = t; }, 3000);
      }
    }
    $('#toyBtn').hidden = isList; $('#toyTray').hidden = true;
    if (isList) endToy(true);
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
    endToy(true); $('#toyTray').hidden = true;
    cancelAnimationFrame(raf);
    if (park) clearTimeout(park.hintT);
    sfx('back');
    $('#park').hidden = true;
    document.body.style.overflow = '';
    park = null;
    renderMap();
  }

  // 點草地：附近的狗跑過來
  function callDogs(x, y) {
    park.fx.push({ k: 'ring', x, y, t: 0 }); sfx('whistle');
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
    $('#parkTipsOk').addEventListener('click', () => { $('#parkTips').hidden = true; try { localStorage.setItem('wfh-parkTips', '1'); } catch {} });
    $('#nearCard').addEventListener('click', (e) => {
      const b = e.target.closest('[data-near]'); if (!b) return;
      if (b.dataset.near === 'find') findNear();
      else { let s = null; try { s = JSON.parse(localStorage.getItem('wfh-near')); } catch {} if (s) openByName(s.name); }
    });
    // 玩具盒
    const tray = $('#toyTray'), grid = $('#toyGrid');
    grid.innerHTML = Object.keys(TOY_INFO).map((k) => `<button class="toy" data-toy="${k}"><canvas width="66" height="36" class="px"></canvas><b>${TOY_INFO[k].name}</b><span>${TOY_INFO[k].desc}</span></button>`).join('');
    grid.querySelectorAll('canvas').forEach((c) => { const k = c.parentElement.dataset.toy, g = c.getContext('2d'); drawToy(g, k, 33, 18, k === 'bone' ? 5 : 6); });
    const ads = () => window.WFHAds;
    $('#toyBtn').addEventListener('click', () => {
      if (!park || park.toy) return;
      $('#toyNote').textContent = ads() && ads().native ? '看一段短廣告，就能丟一個玩具進去，讓牠們玩一次。' : '選一個玩具丟進去，讓牠們玩一次。';
      tray.hidden = !tray.hidden;
    });
    $('#toyClose').addEventListener('click', () => { tray.hidden = true; });
    grid.addEventListener('click', async (e) => {
      const b = e.target.closest('.toy'); if (!b || tray.dataset.busy) return;
      tray.dataset.busy = '1'; b.classList.add('wait');
      const r = ads() ? await ads().reward() : 'free';
      delete tray.dataset.busy; b.classList.remove('wait');
      const toast = window.WFH.helpers.toast;
      if (r === 'ok' || r === 'free' || r === 'noad') { tray.hidden = true; startToy(b.dataset.toy); }   // 沒有廣告可看時照樣給玩具
      else if (r === 'cancel') toast('要把廣告看完，才拿得到玩具喔');
      else toast('現在沒有廣告可以看，等一下再試試');
    });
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
        pr.mode = 'drag'; pr.d.state = 'held'; pr.d.bounced = false; pr.d.asleep = false; cv.style.cursor = 'grabbing'; buzz(); sfx('lift');
        pr.d.x = p.x; pr.d.y = p.y + HANG; clampIn(pr.d); grab(pr.d);
      }
      if (pr.mode === 'drag') {
        const d = pr.d;
        d.x = p.x; d.y = p.y + HANG; clampIn(d);   // 手指捏著後頸，方向不變，身體跟著晃
      }
      if (!pr.d && moved > 10) pr.mode = 'none';
    });
    const onUp = (e, cancelled) => {
      const pr = park && park.press;
      if (!pr || pr.id !== e.pointerId) return;
      park.press = null; cv.style.cursor = '';
      const d = pr.d;
      if (d && pr.mode === 'drag') release(d);
      else if (d && pr.mode === 'pet') { d.state = 'idle'; d.t = 2 + Math.random() * 2; d.wagT = 1.5; }
      else if (d && pr.mode === 'press' && !cancelled) window.WFH.openDetail(d.a);
      else if (!d && pr.mode === 'press' && !cancelled) {
        const T = park.toy;
        if (T && T.kind === 'ball' && T.ready > 0 && T.throws < 5) throwBall(T.items[0], { x: pr.x, y: pr.y });   // 點草地＝把球丟到那裡
        else callDogs(pr.x, pr.y);
      }
    };
    cv.addEventListener('pointerup', (e) => onUp(e, false));
    cv.addEventListener('pointercancel', (e) => onUp(e, true));
    cv.addEventListener('lostpointercapture', (e) => onUp(e, true));
    window.addEventListener('resize', () => {
      if (park) { layoutPark(); if (park.mode === 'list') return; park.dogs.forEach((d) => { const B = bounds(d); d.x = Math.min(Math.max(d.x, B.minX), B.maxX); d.y = Math.min(Math.max(d.y, B.minY), B.maxY); }); }
      else if (!$('#mapView').hidden) renderMap();
    });
  }

  // 引導進狗園：從狗狗比較多、資料有在更新的收容所裡隨機挑一間
  function ensureShelters() { if (!shelters.length && window.WFH && window.WFH.all().length) collect(); }
  function openSome() {
    const st = window.WFH.status();
    if (st !== 'ready') { window.WFH.helpers.toast(st === 'loading' ? '收容所資料還在載入，等一下再試' : '收容所資料還沒載到，先按「再試一次」'); return; }
    ensureShelters();
    const ok = shelters.filter((s) => !s.stale).sort((a, b) => b.dogs.length - a.dogs.length).slice(0, 12);
    const pool = ok.length ? ok : shelters;
    if (pool.length) openPark(pool[Math.floor(Math.random() * pool.length)]);
  }
  function openByName(name) { ensureShelters(); const s = shelters.find((x) => x.name === name); if (s) openPark(s); }
  const hasShelter = (name) => { ensureShelters(); return shelters.some((x) => x.name === name); };
  // ================= 首頁：離你最近的收容所 =================
  // 只有按下按鈕才問位置；位置只在手機上算距離，不上傳、不存（只記住算出來的收容所名稱）
  const llOf = (s) => SHELTER_POS[s.name] || COUNTY_POS[s.county];
  function km([lng1, lat1], [lng2, lat2]) {
    const R = 6371, r = Math.PI / 180, dl = (lat2 - lat1) * r, dg = (lng2 - lng1) * r;
    const a = Math.sin(dl / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dg / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  let nearMsg = '';
  function renderNear() {
    const box = $('#nearCard'); if (!box) return;
    if (window.WFH.status() !== 'ready') { box.innerHTML = ''; return; }   // 資料還沒到，先不顯示
    ensureShelters();
    let saved = null; try { saved = JSON.parse(localStorage.getItem('wfh-near') || 'null'); } catch {}
    const s = saved && shelters.find((x) => x.name === saved.name);
    const esc = window.WFH.helpers.esc;
    if (s) {
      box.innerHTML = `<span>${saved.far ? '你好像不在台灣，先帶你看狗狗最多的收容所' : '你附近的收容所' + (saved.km != null ? `・約 ${saved.km < 1 ? '1' : Math.round(saved.km)} 公里` : '')}</span>
        <b>${esc(s.name)}</b><em>${s.dogs.length} 隻在這裡等家</em>
        <div class="near-btns"><button class="near-go" data-near="go">進去看牠們 ›</button><button class="near-re" data-near="find">重新找</button></div>`;
    } else {
      box.innerHTML = `<span>你附近的收容所</span><b>用你的位置找最近的收容所</b>
        <em>${nearMsg || '位置只在手機上計算，不會上傳。'}</em>
        <div class="near-btns"><button class="near-go" data-near="find">找離我最近的 ›</button></div>`;
    }
  }
  function getPos() {
    const G = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation;
    const opt = { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 };
    if (G) return G.getCurrentPosition(opt).then((p) => p.coords);
    return new Promise((ok, no) => { if (!navigator.geolocation) return no(new Error('none')); navigator.geolocation.getCurrentPosition((p) => ok(p.coords), no, opt); });
  }
  // 定位被拒時，各平台打開的地方不一樣（Android 不能寫「iPhone 設定」）
  const PLATFORM = window.Capacitor && window.Capacitor.getPlatform ? window.Capacitor.getPlatform() : 'web';
  const LOC_HELP = {
    ios: '可以到 iPhone 的「設定」›「等一個家」›「位置」打開',
    android: '可以到手機的「設定」›「應用程式」›「等一個家」›「權限」›「位置」打開',
    web: '可以在瀏覽器的網站設定裡允許這個網頁使用位置',
  }[PLATFORM] || '可以到手機的設定裡，允許「等一個家」使用位置';
  let finding = false;
  async function findNear() {
    if (finding) return;   // 連點只找一次
    finding = true;
    const box = $('#nearCard');
    box.querySelector('em').textContent = '正在找你的位置…';
    box.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      const c = await getPos(), me = [c.longitude, c.latitude];
      ensureShelters();
      const list = shelters.filter((s) => llOf(s)).map((s) => ({ s, d: km(me, llOf(s)) })).sort((a, b) => a.d - b.d);
      const best = list.find((x) => !x.s.stale) || list[0];
      if (!best) throw new Error('no shelters');
      const far = best.d > 300;   // 不在台灣（例如在國外）
      const pick = far ? shelters.filter((s) => !s.stale).sort((a, b) => b.dogs.length - a.dogs.length)[0] || best.s : best.s;
      try { localStorage.setItem('wfh-near', JSON.stringify({ name: pick.name, km: far ? null : Math.round(best.d * 10) / 10, far })); } catch {}
      nearMsg = '';
    } catch (e) {
      const denied = e && (e.code === 1 || /denied|permission|not authorized/i.test(String(e.message || e)));
      nearMsg = denied ? `沒有拿到位置。${LOC_HELP}，或直接點地圖上的小房子。`
        : `現在定位不到你的位置。等一下再試一次；一直不行的話，${LOC_HELP}。也可以直接點地圖上的小房子。`;
      try { localStorage.removeItem('wfh-near'); } catch {}
    }
    finding = false;
    renderNear();
  }

  window.WFHMap = { render: renderMap, bind, isParkOpen: () => !!park, openSome, openByName, hasShelter, renderNear };
})();
