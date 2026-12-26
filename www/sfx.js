// 等一個家：音效（Web Audio 即時合成，不用音檔、不連網）
// 調性偏安靜：音量小、聲音短。設定存在 wfh-sfx（'0' = 關），預設開。
// iOS 要跟著靜音鍵：原生端把 AVAudioSession 設成 ambient（見交給 Mac 的清單）。
(function () {
  'use strict';
  const KEY = 'wfh-sfx';
  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (e) {}
  const VOL = 1.8;                 // 整體音量（試聽檔也用同一個值）
  let ctx = null, master = null;
  let lastAt = -Infinity;          // 最近一次出聲的時間（performance.now），給「一般按鈕音」判斷要不要讓位
  const lastOf = {};               // 各音效自己的節流

  // 一個音：頻率 f0 滑到 f1，長度 d 秒，音量 v
  function tone(c, out, t, f0, f1, d, v, type) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * VOL, t + Math.min(0.012, d / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + d + 0.02);
  }
  // 一小段雜音（丟東西的風聲、咬餅乾、落地）
  function noise(c, out, t, d, v, f0, f1, q) {
    const n = Math.max(1, Math.floor(c.sampleRate * d)), buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1.2;
    f.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + d);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * VOL, t + d * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t); s.stop(t + d + 0.02);
  }

  // 每個音效：(c, out, t) => 排好聲音。gap = 同一個音效最短間隔（秒）
  const SOUNDS = {
    tap:     { gap: 0.04, fn: (c, o, t) => tone(c, o, t, 620, 500, 0.05, 0.07, 'triangle') },
    tab:     { gap: 0.05, fn: (c, o, t) => { tone(c, o, t, 520, 520, 0.05, 0.08, 'triangle'); tone(c, o, t + 0.05, 700, 700, 0.07, 0.08, 'triangle'); } },
    pop:     { gap: 0.08, fn: (c, o, t) => tone(c, o, t, 420, 680, 0.09, 0.1) },
    enter:   { gap: 0.2,  fn: (c, o, t) => { tone(c, o, t, 659, 659, 0.16, 0.1); tone(c, o, t + 0.12, 880, 880, 0.26, 0.1); } },
    back:    { gap: 0.2,  fn: (c, o, t) => { tone(c, o, t, 587, 587, 0.1, 0.08); tone(c, o, t + 0.09, 440, 440, 0.16, 0.08); } },
    fav:     { gap: 0.15, fn: (c, o, t) => { tone(c, o, t, 523, 523, 0.12, 0.1); tone(c, o, t + 0.09, 659, 659, 0.12, 0.1); tone(c, o, t + 0.18, 784, 784, 0.28, 0.1); } },
    unfav:   { gap: 0.15, fn: (c, o, t) => tone(c, o, t, 440, 330, 0.16, 0.08) },
    pet:     { gap: 0.28, fn: (c, o, t) => { tone(c, o, t, 880, 1040, 0.09, 0.06); tone(c, o, t + 0.07, 1040, 1170, 0.1, 0.05); } },
    lift:    { gap: 0.15, fn: (c, o, t) => tone(c, o, t, 300, 620, 0.14, 0.09, 'triangle') },
    land:    { gap: 0.1,  fn: (c, o, t) => { tone(c, o, t, 150, 70, 0.12, 0.16); noise(c, o, t, 0.07, 0.05, 500, 200); } },
    whistle: { gap: 0.2,  fn: (c, o, t) => { tone(c, o, t, 1500, 1950, 0.11, 0.07); tone(c, o, t + 0.13, 1950, 1600, 0.15, 0.07); } },
    throw:   { gap: 0.15, fn: (c, o, t) => { noise(c, o, t, 0.22, 0.09, 500, 2200, 1.6); tone(c, o, t, 380, 760, 0.18, 0.04); } },
    catch:   { gap: 0.1,  fn: (c, o, t) => { tone(c, o, t, 700, 700, 0.06, 0.09, 'triangle'); tone(c, o, t + 0.06, 940, 940, 0.1, 0.09, 'triangle'); } },
    crunch:  { gap: 0.08, fn: (c, o, t) => { noise(c, o, t, 0.04, 0.1, 1800, 1200, 2); noise(c, o, t + 0.07, 0.05, 0.09, 1500, 900, 2); } },
    happy:   { gap: 0.3,  fn: (c, o, t) => { tone(c, o, t, 660, 660, 0.1, 0.09); tone(c, o, t + 0.1, 880, 880, 0.1, 0.09); tone(c, o, t + 0.2, 990, 990, 0.24, 0.09); } },
    found:   { gap: 0.3,  fn: (c, o, t) => { tone(c, o, t, 587, 587, 0.14, 0.09); tone(c, o, t + 0.12, 784, 784, 0.3, 0.09); } },
    none:    { gap: 0.3,  fn: (c, o, t) => tone(c, o, t, 392, 349, 0.3, 0.07) },
    error:   { gap: 0.3,  fn: (c, o, t) => { tone(c, o, t, 330, 330, 0.14, 0.08); tone(c, o, t + 0.14, 262, 262, 0.24, 0.08); } },
  };

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination); } catch (e) { ctx = null; }
    return ctx;
  }
  function play(name) {
    const s = SOUNDS[name];
    if (!on || !s) return;
    const c = ensure(); if (!c) return;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    const now = performance.now();
    const prev = lastOf[name];
    if (prev != null && now - prev < s.gap * 1000) return;   // 沒播過的第一聲不會被節流吃掉
    lastOf[name] = now; lastAt = now;
    try { s.fn(c, master, c.currentTime + 0.005); } catch (e) {}
  }

  function paintBtn() {
    const b = document.getElementById('sfxBtn'); if (!b) return;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', on ? '音效：開（點一下關掉）' : '音效：關（點一下打開）');
    b.classList.toggle('off', !on);
  }
  function set(v) {
    on = !!v;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
    paintBtn();
  }

  window.WFHSfx = {
    play, set, isOn: () => on, names: Object.keys(SOUNDS),
    // 給試聽檔用：把某個音效排進指定的（離線）AudioContext
    render: (c, out, name, t) => SOUNDS[name].fn(c, out, t),
  };

  document.addEventListener('DOMContentLoaded', paintBtn);
  paintBtn();
  document.addEventListener('click', (e) => {
    const sb = e.target.closest && e.target.closest('#sfxBtn');
    if (sb) { set(!on); if (on) play('tab'); return; }
    // 其他按鈕：如果這次點擊已經有自己的音效（50 毫秒內），就不再疊一聲
    const b = e.target.closest && e.target.closest('button, a.pbtn, .actions a, summary');
    if (!b || b.disabled) return;
    if (performance.now() - lastAt < 50) return;
    play('tap');
  });
})();
