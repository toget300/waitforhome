// 等一個家：像素狗狗產生器（規格見 畫風規格.md）
// 邏輯畫布 36×32，面向右，腳底在 y=29，光源左上。
(function (global) {
  'use strict';
  const W = 36, H = 32, FOOT = 29, CX = 18;

  // ---- 亂數：同一隻狗每次一樣 ----
  function rng(seed) {
    let s = (Math.abs(Number(seed) || 1) * 2654435761) >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }

  // ---- 毛色（亮、本色、暗、外框）：暗階偏紫、亮階偏暖 ----
  const COAT = {
    黑: { h: '#4d4658', b: '#2f2a38', s: '#211c2b', o: '#100c16' },
    黃: { h: '#f2c97a', b: '#d9a052', s: '#ab7046', o: '#4e2c22' },
    白: { h: '#ffffff', b: '#f1ece3', s: '#cdc3d2', o: '#5f5468' },
    棕: { h: '#c4824e', b: '#9c6038', s: '#6d3f31', o: '#331c1c' },
    咖啡: { h: '#9c6a46', b: '#7a4b31', s: '#55322c', o: '#2a1718' },
    米: { h: '#f8ecd2', b: '#e5d1a8', s: '#b9a48f', o: '#5e4e45' },
    灰: { h: '#b4b2be', b: '#8d8b98', s: '#66637a', o: '#2f2c3b' },
    虎斑: { h: '#c99258', b: '#a8743f', s: '#7a5038', o: '#2e1c1a' },
    黑虎斑: { h: '#80603f', b: '#62472f', s: '#45312a', o: '#1b1216' },
    黃虎斑: { h: '#ebb46c', b: '#cf9550', s: '#a06a40', o: '#3e2620' },
  };
  const STRIPE = { 虎斑: '#3a2723', 黑虎斑: '#1f1519', 黃虎斑: '#6e4630' };
  const EYE = '#120e14', NOSE = '#1a1418', GLINT = '#ffffff', INNER = '#d98a8f', TONGUE = '#e2707f';
  const SHADOW = '#e4d9c8';

  // ---- 身形模板（中型的比例；小型、大型依體重等比例縮放） ----
  // body: [cx, cy, rx, ry]  head: [cx, cy, rx, ry]
  const SHAPES = {
    adult: { k: 1, body: [15, 20, 8, 4.2], head: [25, 13.6, 4.1, 3.7], snout: 3, legTop: 22, back: 9, front: 20 },
    puppy: { k: 1.1, body: [14.5, 23.6, 6.2, 3.6], head: [22.5, 17.2, 5.2, 4.7], snout: 2, legTop: 25, back: 10, front: 18, puppy: true },
    long: { k: 1.05, body: [14.5, 24, 10, 3.2], head: [25.5, 18.6, 3.9, 3.4], snout: 3, legTop: 26, back: 7, front: 20 },
  };
  // 體重分級（參考臺北市收容動物補助分級：9 公斤、23 公斤）
  // 體重 ∝ 身長³，所以邊長比例取各級代表體重的立方根：約 6 kg : 16 kg : 30 kg → 0.72 : 1 : 1.22
  const SIZES = {
    SMALL: { k: 0.72, label: '小型', kg: '約 9 公斤以下', refKg: 6 },
    MEDIUM: { k: 1, label: '中型', kg: '約 9～23 公斤', refKg: 16 },
    BIG: { k: 1.22, label: '大型', kg: '約 23 公斤以上', refKg: 30 },
  };
  function geom(shapeName, sizeName) {
    const S = SHAPES[shapeName] || SHAPES.adult;
    const k = (SIZES[sizeName] || SIZES.MEDIUM).k * S.k;
    const sx = (x) => CX + (x - CX) * k, sy = (y) => FOOT - (FOOT - y) * k;
    const [bx, by, brx, bry] = S.body, [hx, hy, hrx, hry] = S.head;
    const earSize = (S.puppy ? k - 0.25 : k) < 0.85 ? 'small' : (S.puppy ? k - 0.25 : k) < 1.15 ? 'mid' : 'big';
    return {
      body: [sx(bx), sy(by), brx * k, bry * k], head: [sx(hx), sy(hy), hrx * k, hry * k],
      snout: Math.max(1, Math.round(S.snout * k)), snoutH: k < 0.85 || S.puppy ? 2 : 3,
      legTop: Math.round(sy(S.legTop)), legW: k > 1.15 ? 3 : 2,
      back: Math.round(sx(S.back)), front: Math.round(sx(S.front)), ear: earSize, puppy: !!S.puppy, k,
    };
  }

  // ---- 耳朵與尾巴的像素章（面向右；'#'=毛、'i'=耳內、'o'=深色邊） ----
  const EARS = {
    erect: {
      small: ['#..', '##.', '#i#', '###'],
      mid: ['#..', '##.', '#i#', '#i#', '###'],
      big: ['#...', '##..', '#i#.', '#ii#', '####'],
    },
    semi: {
      small: ['###', '#i#', '##.'],
      mid: ['.##.', '####', '#i#.', '##..'],
      big: ['.###.', '#####', '#ii#.', '###..'],
    },
    floppy: {
      small: ['.oo.', 'o##o', 'o##o', 'o##o', '.oo.'],
      mid: ['.oo.', 'o##o', 'o##o', 'o##o', 'o##o', '.oo.'],
      big: ['.ooo.', 'o###o', 'o###o', 'o###o', 'o###o', 'o###o', '.ooo.'],
    },
    fluffy: {
      small: ['.oo.', 'o##o', 'o###o', 'o###o', 'o##o', '.oo.'],
      mid: ['.ooo.', 'o###o', 'o####o', 'o####o', 'o####o', 'o###o', '.ooo.'],
      big: ['.ooo.', 'o###o', 'o####o', 'o####o', 'o####o', 'o####o', 'o###o', '.ooo.'],
    },
  };
  // 尾巴章：錨點在章的右下角，貼在背部後上方
  const TAILS = {
    curl: ['.##.', '#..#', '#.##', '.##.'],
    up: ['#...', '##..', '.##.', '..##'],
    down: ['..##', '.##.', '.#..', '.#..', '#...'],
    none: ['##'],
  };

  // ---- 依資料決定外觀 ----
  const has = (s, list) => list.some((k) => s.includes(k));
  function traitsFor(a) {
    const v = String(a.animal_Variety || '').trim();
    const r = rng(a.animal_id);
    const r1 = r(), r2 = r();
    let shape = a.animal_age === 'CHILD' ? 'puppy' : 'adult';
    if (has(v, ['臘腸', '柯基']) && shape !== 'puppy') shape = 'long';
    const size = SIZES[a.animal_bodytype] ? a.animal_bodytype : 'MEDIUM';

    let ear = r1 < 0.7 ? 'erect' : 'semi';
    if (has(v, ['柴犬', '台灣犬', '哈士奇', '狼犬', '牧羊犬(德', '柯基', '吉娃娃', '約克夏', '博美', '狐狸', '法國鬥牛', '高山犬'])) ear = 'erect';
    if (has(v, ['比特', '惡霸', '杜告', '喜樂蒂', '傑克', '雪納瑞', '惠比特', '獒'])) ear = 'semi';
    if (has(v, ['米格魯', '臘腸', '拉不拉多', '黃金', '巴哥', '鬥牛犬(英國)', '西藏獒'])) ear = 'floppy';
    const fluffy = has(v, ['貴賓', '瑪爾濟斯', '比熊', '博美', '約克夏', '長毛']);
    if (has(v, ['貴賓', '瑪爾濟斯', '比熊', '約克夏', '長毛'])) ear = 'fluffy';

    let tail = r2 < 0.6 ? 'curl' : 'up';
    if (has(v, ['柴犬', '台灣犬', '哈士奇', '博美', '狐狸', '巴哥', '高山犬'])) tail = 'curl';
    if (has(v, ['米格魯', '傑克', '雪納瑞', '吉娃娃', '約克夏'])) tail = 'up';
    if (has(v, ['臘腸', '拉不拉多', '黃金', '狼犬', '比特', '惡霸', '獒', '杜告', '惠比特', '喜樂蒂', '貴賓', '瑪爾濟斯', '比熊'])) tail = 'down';
    if (has(v, ['柯基', '法國鬥牛', '鬥牛犬(英國)'])) tail = 'none';

    const shortSnout = has(v, ['法國鬥牛', '巴哥', '鬥牛犬(英國)']);
    return { shape, size, ear, tail, fluffy, shortSnout, ...parseColour(a.animal_colour), seed: a.animal_id };
  }

  // 毛色字串 → 花紋
  function parseColour(raw) {
    let s = String(raw || '').replace(/色/g, '').trim();
    if (!s) return { pattern: 'solid', main: '黃', second: null, note: '無毛色資料' };
    if (s.includes('三花')) return { pattern: 'tricolor', main: '白', second: '黑', third: '棕' };
    if (s.includes('花')) return { pattern: 'patches', main: '白', second: s.includes('棕') ? '棕' : '黑' };
    if (s.includes('虎斑')) {
      const main = s.includes('黑虎斑') ? '黑虎斑' : s.includes('黃虎斑') ? '黃虎斑' : '虎斑';
      return { pattern: 'brindle', main, second: s.replace(/黑虎斑|黃虎斑|虎斑/, '').includes('白') ? '白' : null };
    }
    const toks = [];
    s = s.replace(/咖啡/g, 'C');
    for (const ch of s) {
      const name = ch === 'C' ? '咖啡' : ch;
      if (COAT[name] && !toks.includes(name)) toks.push(name);
    }
    if (!toks.length) return { pattern: 'solid', main: '黃', second: null, note: '毛色無法辨識' };
    if (toks.length === 1) return { pattern: 'solid', main: toks[0], second: null };
    if (toks.includes('白')) return { pattern: 'whiteMarks', main: toks.find((t) => t !== '白'), second: '白' };
    return { pattern: 'points', main: toks[0], second: toks[1] };
  }

  // ---- 走路步伐 ----
  // 腿短的狗一格跨 1 像素，其他 2 像素。著地的腳每一格往後退 amp，身體就要往前走 amp 才不會滑。
  const strideOf = (B) => (FOOT - B.legTop >= 5 ? 2 : 1);
  // ph 1～4：1 = A 組在前、B 組在後（兩組都著地）；2 = A 著地在中間、B 抬起往前擺；3 = A 在後、B 在前；4 = B 著地、A 抬起往前擺
  function walkLegs(ph, amp) {
    switch (ph) {
      case 1: return { A: [amp, 0], B: [-amp, 0] };
      case 2: return { A: [0, 0], B: [0, 1] };
      case 3: return { A: [-amp, 0], B: [amp, 0] };
      case 4: return { A: [0, 1], B: [0, 0] };
      default: return { A: [0, 0], B: [0, 0] };
    }
  }

  // ---- 畫圖 ----
  function build(t) {
    const B = geom(t.shape, t.size);
    const R = rng(t.seed);
    // 每格：{part, far}
    const grid = Array.from({ length: H }, () => Array(W).fill(null));
    const set = (x, y, part, far = false, force = false) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      if (!grid[y][x] || force) grid[y][x] = { part, far };
    };
    const ellipse = (cx, cy, rx, ry, part, far, force) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) set(x, y, part, far, force);
      }
    };
    const stamp = (rows, ox, oy, part, far, force, mirror) => {
      rows.forEach((row, j) => [...row].forEach((c, i) => {
        if (c === '.') return;
        const x = ox + (mirror ? row.length - 1 - i : i);
        set(x, oy + j, c === 'i' ? 'inner' : c === 'o' ? 'earEdge' : part, far, force);
      }));
    };
    const [bx, by, brx, bry] = B.body;
    const earSize = B.ear;

    // 姿勢：stand（站／走）、run（衝）、sit（坐）、lie（趴）；face: side（側臉）、front（看鏡頭）
    const pose = t.pose || 'stand';
    const front = t.face === 'front' || pose === 'hang';
    const ph = t.phase || 0;
    let [hx, hy, hrx, hry] = B.head;
    let legTop = B.legTop;
    // 腳：x0 起點、far 遠側、bottomDx 腳底往前（+）或往後（−）、lift 腳底離地
    const legs = (x0, far, bottomDx = 0, lift = 0, top = legTop) => {
      const bottom = FOOT - lift;
      for (let y = top; y <= bottom; y++) {
        const dx = Math.round(bottomDx * (y - top) / Math.max(1, bottom - top));
        for (let i = 0; i < B.legW; i++) set(x0 + i + dx, y, 'leg', far, !far);
      }
      set(x0 + B.legW + bottomDx, bottom, 'leg', far, !far); // 腳掌往前一格
    };
    const capsule = (x0, y0, x1, y1, r0, r1, part) => {
      for (let k = 0; k <= 10; k++) { const tt = k / 10; const r = r0 * (1 - tt) + r1 * tt; ellipse(x0 + (x1 - x0) * tt, y0 + (y1 - y0) * tt, r, r, part); }
    };
    const groundTail = (xEnd) => {   // 坐、趴時尾巴平放在地上
      if (t.tail === 'none') return;
      if (t.tail === 'curl') return 'curl';
      const len = Math.max(3, Math.round(4 * B.k)), y = FOOT - (t.wag ? 1 : 0);
      for (let i = 0; i < len; i++) { set(xEnd - i, y, 'tail'); if (B.k >= 1 && i < len - 1) set(xEnd - i, y - 1, 'tail'); }
      return 'flat';
    };
    let tailDone = false;
    let chestX = bx + brx * 0.55;

    let hang = null;
    if (pose === 'hang') {
      // 被拎後頸：正臉、頭在上，身體直直垂下，前腳垂在兩側、後腳和尾巴往下吊
      const C0 = 18, e = EARS[t.ear][earSize].length;
      const rx = hrx * 1.12, ry = hry * 1.12;
      hx = C0 + hrx * 0.2; hy = ry + Math.max(e - 2, 0) + 1.5;
      // 像貓被捏後頸：全身放軟縮成一團——前腳軟軟收在胸前、後腳往上縮（膝蓋往兩側）、尾巴從兩腿間捲上來
      const vrx = Math.max(2.5, bry * 0.95), lw = B.legW;
      let vry = Math.max(3, brx * 0.62);
      const headBot = hy + ry;
      while (headBot + 2 * vry + 3 > H - 2 && vry > 3) vry -= 0.5;
      const cy = headBot + vry - 1.5, bot = Math.round(cy + vry);
      ellipse(C0, cy - vry * 0.3, vrx * 0.82, vry * 0.7, 'body');   // 肩膀被拎起來收窄
      ellipse(C0, cy + vry * 0.2, vrx, vry * 0.82, 'body');          // 屁股圓圓垂著
      const sway = ph === 1 ? 1 : 0;
      const mark = (x, y, low, paw) => { x = Math.round(x); y = Math.round(y); if (y >= 0 && y < H && x >= 0 && x < W && grid[y][x]) { grid[y][x].low = low; grid[y][x].paw = paw; } };
      const line = (x, y) => { x = Math.round(x); y = Math.round(y); if (y >= 0 && y < H && x >= 0 && x < W) grid[y][x] = { part: 'line' }; };
      // 後腳：從屁股兩側往外縮起來（大腿外撇、腳掌朝下），在身體外面
      [-1, 1].forEach((sd) => {
        const xk = sd < 0 ? Math.floor(C0 - vrx) - 1 : Math.ceil(C0 + vrx);
        const yk = bot - 2;
        for (let i = 0; i < lw; i++) set(xk + sd * i, yk, 'leg', false, true);
        for (let k = 1; k <= 2; k++) for (let i = 0; i < lw; i++) { set(xk + sd * i - sd, yk + k, 'leg', false, true); mark(xk + sd * i - sd, yk + k, k === 2, k === 2); }
      });
      // 尾巴：從兩腿中間垂下再往旁邊捲起來
      if (t.tail !== 'none') {
        const tx = Math.round(C0) - (t.wag ? 0 : 1);
        set(tx, bot + 1, 'tail', false, true); set(tx, bot + 2, 'tail', false, true);
        set(tx + (t.wag ? 1 : -1), bot + 3, 'tail', false, true); set(tx + (t.wag ? 2 : -2), bot + 2, 'tail', false, true);
      }
      // 前腳：軟軟地垂在胸前、兩腳靠在一起（畫在身體上，用細線分開）
      const fy = Math.round(cy - vry * 0.55), fn = Math.max(3, Math.round(3 * B.k));
      [-1, 1].forEach((sd) => {
        const x0 = sd < 0 ? Math.round(C0) - lw - 1 + (sd < 0 ? sway : 0) : Math.round(C0) + 1 - (sd > 0 ? 0 : 0) + sway;
        for (let k = 0; k <= fn; k++) for (let i = 0; i < lw; i++) { set(x0 + i, fy + k, 'leg', false, true); mark(x0 + i, fy + k, k >= fn - 1, k === fn); }
        for (let k = 1; k <= fn; k++) line(sd < 0 ? x0 - 1 : x0 + lw, fy + k);   // 外側線
        for (let i = 0; i < lw; i++) line(x0 + i, fy + fn + 1);                   // 腳掌下緣
      });
      for (let k = 1; k <= fn; k++) line(Math.round(C0) + sway - (0), fy + k);   // 兩腳中間的縫
      tailDone = true;
      chestX = C0;
      hang = { cy, vrx, vry, top: headBot - 1 };
    } else if (pose === 'sit') {
      const up = Math.round(bry * 0.65);
      hy -= up; hx -= 1;
      const hipX = bx - brx * 0.4, hipY = FOOT - bry * 1.05;
      const chX = bx + brx * 0.4, chY = by - bry * 0.45;
      chestX = chX;
      legTop = Math.round(chY + bry * 0.6);
      legs(B.front - 3, true);                                    // 遠側前腳
      ellipse(hipX, hipY, bry * 1.3, bry * 1.1, 'body');           // 屁股＋大腿
      capsule(hipX, hipY - bry * 0.2, chX, chY, bry * 1.0, bry * 1.0, 'body');
      ellipse(chX, chY, brx * 0.45, bry * 1.05, 'body');
      for (let i = 0; i <= B.legW; i++) { set(Math.round(hipX + bry * 0.9) + i, FOOT, 'leg', false, true); set(Math.round(hipX + bry * 0.9) + i, FOOT - 1, 'leg', false, true); } // 後腳掌
      legs(B.front - 1 + (t.wave ? -1 : 0), t.wave ? true : false);
      if (groundTail(Math.round(hipX - bry * 1.3)) === 'flat') tailDone = true;
    } else if (pose === 'lie') {
      const ly = FOOT - bry * 0.95;
      hy = FOOT - hry - bry * 0.45; hx += 1;
      chestX = bx + brx * 0.6;
      // 前腳往前平放（遠側高一格）
      const pawEnd = Math.round(hx + hrx * (front ? 0.4 : 0.9));
      for (let x = Math.round(bx + brx * 0.3); x <= pawEnd - 1; x++) set(x, FOOT - 1, 'leg', true);
      ellipse(bx, ly, brx * 1.02, bry * 0.95, 'body');
      ellipse(bx - brx * 0.5, FOOT - bry * 0.85, bry * 1.05, bry * 0.85, 'body');   // 後腿
      for (let x = Math.round(bx + brx * 0.4); x <= pawEnd; x++) { set(x, FOOT, 'leg', false, true); if (B.k >= 1.1) set(x, FOOT - 1, 'leg', false, true); }
      if (groundTail(Math.round(bx - brx * 1.0)) === 'flat') tailDone = true;
    } else {
      // 站、走、衝
      const run = pose === 'run';
      const W4 = walkLegs(ph, strideOf(B));
      const far1 = run ? (ph === 1 ? [-3, 1] : [1, 1]) : W4.B;
      const far2 = run ? (ph === 1 ? [3, 1] : [-1, 1]) : W4.A;
      legs(B.back + 2, true, far1[0], far1[1]);
      legs(B.front - 2, true, far2[0], far2[1]);
      ellipse(bx, by, brx, bry, 'body');
    }

    // 耳朵（遠側，側臉時）
    const earRows = EARS[t.ear][earSize];
    const earX = Math.round(hx - hrx * 0.55), earY = Math.round(hy - hry) - (t.ear === 'erect' || t.ear === 'semi' ? earRows.length - 2 : 0);
    if (!front && (t.ear === 'erect' || t.ear === 'semi')) stamp(earRows, earX + 2, earY, 'ear', true);

    // 脖子：從胸前上方到頭的膠囊
    const nx0 = hang ? 17.5 : chestX, ny0 = hang ? hang.top + 1 : (pose === 'stand' || pose === 'run' ? by - bry * 0.35 : pose === 'sit' ? by - bry * 0.9 : FOOT - bry * 1.3), nx1 = hang ? 17.5 : hx - 0.5, ny1 = hy + 0.5;
    capsule(nx0, ny0, nx1, ny1, bry * 0.85, hry * 0.7, 'neck');

    let face;
    if (!front) {
      ellipse(hx, hy, hrx, hry, 'head', false, true);
      const sLen = t.shortSnout ? 1 : B.snout, sH = B.snoutH;
      const sx0 = Math.round(hx + hrx - 1.5), sTop = Math.round(hy - 0.3);
      for (let y = sTop; y < sTop + sH; y++) for (let x = sx0; x <= sx0 + sLen; x++) set(x, y, 'snout', false, true);
      const tipX = sx0 + sLen;
      const ex = Math.min(Math.round(hx + hrx * 0.2), tipX - 3), ey = Math.round(hy - hry * 0.35);
      face = { ex, ey, tipX, sTop, sH, hx, hy, hrx, hry, bx, by, brx, bry };
    } else {
      // 正臉：左右對稱，中線在 c 的左邊
      const c = Math.round(hx - hrx * 0.2), rx = hrx * 1.12, ry = hry * 1.12;
      ellipse(c, hy, rx, ry, 'head', false, true);
      ellipse(c, hy + ry * 0.5, Math.max(1.6, rx * 0.5), Math.max(1.2, ry * 0.42), 'snout', false, true);
      const d = Math.max(1, Math.round(rx * 0.35));
      face = { front: true, c, d, ex: c + d, ey: Math.round(hy - ry * 0.3), ny: Math.round(hy + ry * 0.15), tipX: c + d + 3, sTop: Math.round(hy), sH: 2, hx: c, hy, hrx: rx, hry: ry, bx, by, brx, bry };
      if (hang) Object.assign(face, { hang: true, bx: 18, by: hang.cy, brx: hang.vrx, bry: hang.vry });
    }
    // 招手：近側前腳舉到臉旁邊（畫在頭之後才看得到）
    if (pose === 'sit' && t.wave) {
      const sx = B.front - 1, sy = legTop + 1;
      const tx = Math.round(face.hx + face.hrx + (t.wave === 2 ? 1 : 0)), ty = Math.round(face.hy + face.hry * 0.2) - (t.wave === 2 ? 2 : 0);
      for (let k = 0; k <= 10; k++) { const tt = k / 10; for (let i = 0; i < B.legW; i++) set(Math.round(sx + (tx - sx) * tt) + i, Math.round(sy + (ty - sy) * tt), 'leg', false, true); }
      for (let i = 0; i <= B.legW; i++) { set(tx + i - 1, ty - 1, 'leg', false, true); set(tx + i - 1, ty, 'leg', false, true); }
    }
    // 近側腳
    if (pose === 'stand' || pose === 'run') {
      const run = pose === 'run';
      const W4 = walkLegs(ph, strideOf(B));
      const n1 = run ? (ph === 1 ? [-4, 0] : [2, 1]) : W4.A;
      const n2 = run ? (ph === 1 ? [4, 0] : [-2, 1]) : W4.B;
      legs(B.back, false, n1[0], n1[1]);
      legs(B.front, false, n2[0], n2[1]);
    }

    // 尾巴
    if (!tailDone) {
      const tailRows = TAILS[t.tail];
      const tbx = pose === 'sit' ? bx - brx * 0.4 - bry * 0.9 : bx - brx + 1, tby = pose === 'sit' ? FOOT - bry * 2 : pose === 'lie' ? FOOT - bry * 1.6 : by - bry + 1;
      const tax = Math.round(tbx), tay = Math.round(tby);
      const back = pose === 'run' ? 1 : 0;   // 衝的時候尾巴往後
      stamp(tailRows, tax - tailRows[0].length + 1 + (t.wag ? 1 : 0) - back, tay - tailRows.length + 1 - (t.wag ? 1 : 0) + back, 'tail', false);
    }

    // 耳朵（近側）
    if (!front) {
      if (t.ear === 'erect' || t.ear === 'semi') stamp(earRows, earX, earY, 'ear', false, true);
      else stamp(earRows, earX - 1, Math.round(hy - hry), 'ear', false, true);
    } else {
      const w = earRows[0].length, top = Math.round(hy - face.hry);
      if (t.ear === 'erect' || t.ear === 'semi') {
        const off = Math.round(face.hrx * 0.25);
        stamp(earRows, face.c + off, top - earRows.length + 2, 'ear', false, true);
        stamp(earRows, face.c - off - w, top - earRows.length + 2, 'ear', false, true, true);
      } else {
        const off = Math.round(face.hrx) - 1;
        stamp(earRows, face.c + off, top + 1, 'ear', false, true);
        stamp(earRows, face.c - off - w, top + 1, 'ear', false, true, true);
      }
    }

    // 蓬毛：頭頂毛球＋輪廓加捲毛
    if (t.fluffy) {
      ellipse(face.front ? face.c : hx - 0.5, hy - (face.front ? face.hry : hry) + 0.3, 2.6 * B.k, 1.8 * B.k, 'head', false, false);
      const add = [];
      for (let y = 1; y < FOOT - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (grid[y][x]) continue;
        const n = [grid[y - 1][x], grid[y + 1][x], grid[y][x - 1], grid[y][x + 1]].find((c) => c && c.part !== 'snout' && c.part !== 'leg');
        if (n && R() < 0.38) add.push([x, y, n.part]);
      }
      add.forEach(([x, y, p]) => set(x, y, p));
    }

    return { grid, face, B };
  }

  // 每格的毛色角色：'A' 主色、'B' 第二色、'C' 第三色、'S' 條紋
  function roleAt(t, x, y, cell, f, R, patches) {
    const p = cell.part;
    const muzzle = p === 'snout' || (p === 'head' && x >= f.ex && y > f.ey + 1);
    let chest = (p === 'neck' || p === 'body') && x >= f.bx + f.brx * 0.45 && y >= f.hy + f.hry * 0.5;
    let belly = p === 'body' && y >= f.by + f.bry * 0.45 && x > f.bx - f.brx * 0.3;
    let paw = p === 'leg' && y >= FOOT - 1;
    let lowLeg = p === 'leg' && y >= FOOT - 3;
    if (f.hang) {   // 被拎著（正面）：胸口、肚子在中線，腳掌在每隻腳最下面
      chest = (p === 'neck' || p === 'body') && Math.abs(x + 0.5 - f.bx) <= 1.6 && y < f.by;
      belly = p === 'body' && Math.abs(x + 0.5 - f.bx) <= 2.2 && y >= f.by;
      paw = p === 'leg' && !!cell.paw; lowLeg = p === 'leg' && !!cell.low;
    }
    const brow = p === 'head' && (x === f.ex || x === f.ex + 1) && y === f.ey - 1;
    switch (t.pattern) {
      case 'whiteMarks':
        if (muzzle && y >= f.sTop + 1 || chest || paw || belly || (p === 'tail' && cell.tip)) return 'B';
        return 'A';
      case 'points':
        if (brow || muzzle || (chest && y >= f.hy + f.hry) || lowLeg) return 'B';
        return 'A';
      case 'brindle': {
        if (t.second === '白' && (chest || paw || (muzzle && y > f.sTop))) return 'B';
        if (p !== 'snout' && !muzzle && p !== 'inner' && p !== 'earEdge' && (x + Math.floor(y / 2)) % 3 === 0 && R() > 0.25) return 'S';
        return 'A';
      }
      case 'patches':
      case 'tricolor': {
        for (const pt of patches) {
          const dx = x - pt.x, dy = y - pt.y;
          if (dx * dx + dy * dy <= pt.r * pt.r) return pt.role;
        }
        if (p === 'ear' || p === 'earEdge') return 'B';
        return 'A';
      }
      default:
        return 'A';
    }
  }

  function paint(t) {
    const { grid, face: f, B } = build(t);
    const R = rng((Number(t.seed) || 1) + 7);
    // 花斑的斑塊
    const patches = [];
    if (t.pattern === 'patches' || t.pattern === 'tricolor') {
      const spots = [[f.bx - f.brx * 0.3, f.by - f.bry * 0.4], [f.bx + f.brx * 0.3, f.by - f.bry * 0.2], [f.hx - 1, f.hy - 1]];
      spots.forEach(([x, y], i) => {
        if (i < 2 && R() < 0.25) return;
        patches.push({ x: x + (R() - 0.5) * 3, y: y + (R() - 0.5) * 2, r: 2 + R() * 1.8, role: t.pattern === 'tricolor' && i === 1 ? 'C' : 'B' });
      });
    }
    // 尾尖
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = grid[y][x];
      if (c && c.part === 'tail' && (!grid[y - 1] || !grid[y - 1][x]) && (!grid[y][x - 1])) c.tip = true;
    }
    const pal = (role) => COAT[role === 'B' ? t.second : role === 'C' ? t.third : t.main] || COAT[t.main];
    const out = Array.from({ length: H }, () => Array(W).fill(null));
    const empty = (x, y) => x < 0 || y < 0 || x >= W || y >= H || !grid[y][x];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = grid[y][x];
      if (!c) continue;
      if (c.part === 'inner') { out[y][x] = INNER; continue; }
      if (c.part === 'line') { out[y][x] = COAT[t.main].o; continue; }
      if (c.part === 'earEdge') { out[y][x] = pal(roleAt(t, x, y, { part: 'ear' }, f, R, patches)).s; continue; }
      const role = roleAt(t, x, y, c, f, R, patches);
      if (role === 'S') { out[y][x] = STRIPE[t.main]; continue; }
      const P = pal(role);
      let tone = P.b;
      const underBody = c.part === 'body' && y >= f.by + f.bry * 0.55;
      if (c.far || c.part === 'ear' && t.ear === 'floppy' || underBody || empty(x, y + 1) && c.part !== 'leg') tone = P.s;
      else if ((empty(x, y - 1) || empty(x - 1, y)) && c.part !== 'leg') tone = P.h;
      if (c.part === 'leg' && !c.far && y < FOOT && (empty(x - 1, y) || grid[y][x - 1].far)) tone = P.h;
      out[y][x] = tone;
    }
    // 外框：主毛色最深色
    const O = COAT[t.main].o;
    const outline = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (grid[y][x]) continue;
      if (!empty(x + 1, y) || !empty(x - 1, y) || !empty(x, y + 1) || !empty(x, y - 1)) outline.push([x, y]);
    }
    outline.forEach(([x, y]) => { out[y][x] = O; });
    const closed = t.eyes === 'closed', happy = t.eyes === 'happy';
    const eye = (x, y) => {
      if (closed) { out[y + 1][x] = EYE; out[y + 1][x + 1] = EYE; return; }
      if (happy) { out[y + 1][x] = EYE; out[y][x + (x < f.c ? 1 : 0)] = EYE; out[y + 1][x + 1] = EYE; return; }
      out[y][x] = EYE; out[y][x + 1] = GLINT; out[y + 1][x] = EYE; out[y + 1][x + 1] = EYE;
    };
    if (!f.front) {
      // 眼睛 2×2，右上白色反光
      eye(f.ex, f.ey);
      // 鼻子
      out[f.sTop][f.tipX] = NOSE; out[f.sTop][f.tipX + 1] = O;
      if (f.sH > 2 || B.puppy) out[f.sTop + 1][f.tipX] = NOSE;
      // 嘴巴線
      const mouthY = f.sTop + f.sH - 1;
      if (f.sH >= 2) out[mouthY][f.tipX - 1] = O;
      if (B.puppy || t.mouth === 'open') out[mouthY + 1][f.tipX - 1] = TONGUE;
    } else {
      // 正臉：兩隻眼睛、鼻子、微笑的嘴
      eye(f.c - f.d - 2, f.ey); eye(f.c + f.d, f.ey);
      const ny = f.ny;
      out[ny][f.c - 1] = NOSE; out[ny][f.c] = NOSE;
      const put = (x, y, col) => { if (y >= 0 && y < H && x >= 0 && x < W) out[y][x] = col; };
      put(f.c - 2, ny + 1, O); put(f.c + 1, ny + 1, O);
      put(f.c - 1, ny + 1, O); put(f.c, ny + 1, O);
      if (t.mouth === 'open') { put(f.c - 1, ny + 2, TONGUE); put(f.c, ny + 2, TONGUE); }
    }
    return out;
  }

  function draw(canvas, animalOrTraits, scale = 4, opts = {}) {
    const t = animalOrTraits.pattern ? animalOrTraits : traitsFor(animalOrTraits);
    const px = paint(t);
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (opts.bg) { ctx.fillStyle = opts.bg; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    // 地面影子：往右偏 2px
    let minX = W, maxX = 0;
    for (let x = 0; x < W; x++) if (px[FOOT][x]) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    ctx.fillStyle = SHADOW;
    const cx = (minX + maxX) / 2 + 2, rx = (maxX - minX) / 2 + 2;
    if (minX <= maxX && t.pose !== 'hang') for (let y = FOOT; y <= FOOT + 2; y++) for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - (FOOT + 1)) / 1.6;
      if (dx * dx + dy * dy <= 1 && !px[y][x]) ctx.fillRect(x * scale, y * scale, scale, scale);
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!px[y][x]) continue;
      ctx.fillStyle = px[y][x];
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
    return t;
  }

  // 狗園動畫用：各種姿勢，1 倍大小；每格帶自己的可點擊範圍 (c.bb)
  function bboxOf(px) {
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[y][x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1 };
  }
  function frames(animalOrTraits) {
    const t = animalOrTraits.pattern ? animalOrTraits : traitsFor(animalOrTraits);
    const make = (extra) => {
      const tt = { ...t, ...extra };
      const c = document.createElement('canvas'); draw(c, tt, 1); c.bb = bboxOf(paint(tt)); return c;
    };
    const stand = make({});
    return {
      stand, step1: make({ phase: 1 }), step2: make({ phase: 2 }), step3: make({ phase: 3 }), step4: make({ phase: 4 }), wag: make({ wag: true }),
      run1: make({ pose: 'run', phase: 1, mouth: 'open' }), run2: make({ pose: 'run', phase: 2, mouth: 'open' }),
      sit: make({ pose: 'sit' }), sitWag: make({ pose: 'sit', wag: true }), sitBlink: make({ pose: 'sit', eyes: 'closed' }),
      lie: make({ pose: 'lie' }), lieWag: make({ pose: 'lie', wag: true }), sleep: make({ pose: 'lie', eyes: 'closed' }),
      smile: make({ pose: 'sit', face: 'front', mouth: 'open' }), smileHappy: make({ pose: 'sit', face: 'front', mouth: 'open', eyes: 'happy', wag: true }),
      wave1: make({ pose: 'sit', face: 'front', mouth: 'open', wave: 1 }), wave2: make({ pose: 'sit', face: 'front', mouth: 'open', wave: 2, wag: true }),
      hang: make({ pose: 'hang' }), hang1: make({ pose: 'hang', phase: 1 }), hang2: make({ pose: 'hang', wag: true, eyes: 'happy' }),
      bbox: stand.bb, traits: t, stride: strideOf(geom(t.shape, t.size)),
    };
  }

  global.DogSprite = { frames, FOOT, draw, traitsFor, parseColour, SHAPES, SIZES, EARS, TAILS, COAT, W, H };
})(typeof window !== 'undefined' ? window : globalThis);
