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
    const [hx, hy, hrx, hry] = B.head;
    const earSize = B.ear;

    // 遠側：腳、耳朵（先畫，會被近側蓋住）
    // 走路動作：phase 1 抬起近前腳＋遠後腳，phase 2 抬起近後腳＋遠前腳（抬起的腳短 1 格、下半段往前 1 格）
    const ph = t.phase || 0;
    const legs = (x0, far, lifted) => {
      const bottom = lifted ? FOOT - 1 : FOOT, mid = B.legTop + Math.ceil((bottom - B.legTop) / 2);
      for (let y = B.legTop; y <= bottom; y++) {
        const dx = lifted && y >= mid ? 1 : 0;
        for (let i = 0; i < B.legW; i++) set(x0 + i + dx, y, 'leg', far, !far);
      }
      set(x0 + B.legW + (lifted ? 1 : 0), bottom, 'leg', far, !far); // 腳掌往前一格
    };
    legs(B.back + 2, true, ph === 1);
    legs(B.front - 2, true, ph === 2);
    const earRows = EARS[t.ear][earSize];
    const earX = Math.round(hx - hrx * 0.55), earY = Math.round(hy - hry) - (t.ear === 'erect' ? earRows.length - 2 : t.ear === 'semi' ? earRows.length - 2 : 0);
    if (t.ear === 'erect' || t.ear === 'semi') stamp(earRows, earX + 2, earY, 'ear', true);

    // 身體、脖子、頭、口鼻
    ellipse(bx, by, brx, bry, 'body');
    // 脖子：從胸前上方到頭的膠囊
    const nx0 = bx + brx * 0.55, ny0 = by - bry * 0.35, nx1 = hx - 0.5, ny1 = hy + 0.5;
    for (let k = 0; k <= 10; k++) {
      const tt = k / 10;
      const r = (bry * 0.85) * (1 - tt) + (hry * 0.7) * tt;
      ellipse(nx0 + (nx1 - nx0) * tt, ny0 + (ny1 - ny0) * tt, r, r, 'neck');
    }
    ellipse(hx, hy, hrx, hry, 'head', false, true);
    const sLen = t.shortSnout ? 1 : B.snout, sH = B.snoutH;
    const sx0 = Math.round(hx + hrx - 1.5), sTop = Math.round(hy - 0.3);
    for (let y = sTop; y < sTop + sH; y++) for (let x = sx0; x <= sx0 + sLen; x++) set(x, y, 'snout', false, true);
    const tipX = sx0 + sLen;
    // 近側腳
    legs(B.back, false, ph === 2);
    legs(B.front, false, ph === 1);

    // 尾巴
    const tailRows = TAILS[t.tail];
    const tax = Math.round(bx - brx + 1), tay = Math.round(by - bry + 1);
    stamp(tailRows, tax - tailRows[0].length + 1 + (t.wag ? 1 : 0), tay - tailRows.length + 1 - (t.wag ? 1 : 0), 'tail', false); // 搖尾巴：往上往前 1 格

    // 近側耳朵
    if (t.ear === 'erect' || t.ear === 'semi') stamp(earRows, earX, earY, 'ear', false, true);
    else stamp(earRows, earX - 1, Math.round(hy - hry), 'ear', false, true);

    // 蓬毛：頭頂毛球＋輪廓加捲毛
    if (t.fluffy) {
      ellipse(hx - 0.5, hy - hry + 0.3, 2.6 * B.k, 1.8 * B.k, 'head', false, false);
      const add = [];
      for (let y = 1; y < FOOT - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (grid[y][x]) continue;
        const n = [grid[y - 1][x], grid[y + 1][x], grid[y][x - 1], grid[y][x + 1]].find((c) => c && c.part !== 'snout' && c.part !== 'leg');
        if (n && R() < 0.38) add.push([x, y, n.part]);
      }
      add.forEach(([x, y, p]) => set(x, y, p));
    }

    // 臉
    const ex = Math.min(Math.round(hx + hrx * 0.2), tipX - 3), ey = Math.round(hy - hry * 0.35);
    const face = { ex, ey, tipX, sTop, sH, hx, hy, hrx, hry, bx, by, brx, bry };
    return { grid, face, B };
  }

  // 每格的毛色角色：'A' 主色、'B' 第二色、'C' 第三色、'S' 條紋
  function roleAt(t, x, y, cell, f, R, patches) {
    const p = cell.part;
    const muzzle = p === 'snout' || (p === 'head' && x >= f.ex && y > f.ey + 1);
    const chest = (p === 'neck' || p === 'body') && x >= f.bx + f.brx * 0.45 && y >= f.hy + f.hry * 0.5;
    const belly = p === 'body' && y >= f.by + f.bry * 0.45 && x > f.bx - f.brx * 0.3;
    const paw = p === 'leg' && y >= FOOT - 1;
    const lowLeg = p === 'leg' && y >= FOOT - 3;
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
    // 眼睛 2×2，右上白色反光
    const { ex, ey } = f;
    out[ey][ex] = EYE; out[ey][ex + 1] = GLINT; out[ey + 1][ex] = EYE; out[ey + 1][ex + 1] = EYE;
    // 鼻子
    out[f.sTop][f.tipX] = NOSE; out[f.sTop][f.tipX + 1] = O;
    if (f.sH > 2 || B.puppy) out[f.sTop + 1][f.tipX] = NOSE;
    // 嘴巴線
    const mouthY = f.sTop + f.sH - 1;
    if (f.sH >= 2) out[mouthY][f.tipX - 1] = O;
    if (B.puppy) out[mouthY + 1][f.tipX - 1] = TONGUE;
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
    for (let y = FOOT; y <= FOOT + 2; y++) for (let x = 0; x < W; x++) {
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

  // 狗園動畫用：站、走 1、走 2、搖尾巴 四格，1 倍大小，含可點擊範圍
  function frames(animalOrTraits) {
    const t = animalOrTraits.pattern ? animalOrTraits : traitsFor(animalOrTraits);
    const make = (extra) => { const c = document.createElement('canvas'); draw(c, { ...t, ...extra }, 1); return c; };
    const stand = make({});
    const px = paint(t);
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[y][x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { stand, step1: make({ phase: 1 }), step2: make({ phase: 2 }), wag: make({ wag: true }), bbox: { x0, y0, x1, y1 }, traits: t };
  }

  global.DogSprite = { frames, FOOT, draw, traitsFor, parseColour, SHAPES, SIZES, EARS, TAILS, COAT, W, H };
})(typeof window !== 'undefined' ? window : globalThis);
