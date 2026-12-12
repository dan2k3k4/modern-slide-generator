/* ---------- Drawing kit. Every slide is drawn on a 1920 x 1080 canvas as a function of time, so it can be paused,
   replayed, shown complete, or stopped at a click. All sizes are in stage pixels. ---------- */
const W = 1920, H = 1080, M = 110;          // M: the page margin
const TH = Object.assign({ bg: '#FFFFFF', ink: '#14182B', muted: '#4B5468', accent: '#E4572E', accent2: '#FF8552', dark: '#0F1226', dark2: '#2A1F5C',
  onDark: '#FFFFFF', mutedOnDark: '#B9BBD6', card: '#F3F4F8', line: '#D8DBE6', font: "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" }, TALK.theme || {});
const IMG = {};                              // pictures, loaded before the first frame
let MV = 1;                                  // 1 = full motion, 0 = reduced motion (things fade in place)
let AMB = 0;                                 // a slow clock for ambient movement, frozen when motion is reduced
let STILL = false;                           // true while a slide is drawn as a still picture

const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, p) => a + (b - a) * p;
const eo = x => 1 - Math.pow(1 - x, 3);                                         // ease out
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;      // ease in and out
const eb = x => { const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };   // overshoot
const pr = (t, t0, d = .6) => clamp((t - t0) / d);                              // raw progress 0..1 from t0 over d seconds
const P = (t, t0, d = .6) => eo(pr(t, t0, d));                                  // the same, eased
const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const typed = (s, p) => s.slice(0, Math.round(s.length * clamp(p)));

/* Draw fn at opacity p, rising dy px into place. */
function show(g, p, fn, dy = 22) {
  if (p <= .001) return;
  g.save(); g.globalAlpha *= clamp(p);
  if (MV && p < 1 && dy) g.translate(0, (1 - p) * dy);
  fn(); g.restore();
}
/* Draw fn popping in around (cx, cy); p is raw 0..1. */
function pop(g, p, cx, cy, fn) {
  if (p <= .001) return;
  g.save(); g.globalAlpha *= clamp(p * 1.8);
  if (MV) { const s = lerp(.72, 1, eb(clamp(p))); g.translate(cx, cy); g.scale(s, s); g.translate(-cx, -cy); }
  fn(); g.restore();
}
function setFont(g, s, w) { g.font = (w || 400) + ' ' + s + 'px ' + TH.font; }
const _wrap = new Map();
function wrapLines(g, str, mw) {
  const key = g.font + '|' + mw + '|' + str; let r = _wrap.get(key); if (r) return r; r = [];
  for (const para of String(str).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const test = line ? line + ' ' + word : word;
      if (mw && line && g.measureText(test).width > mw) { r.push(line); line = word; } else line = test;
    }
    r.push(line);
  }
  _wrap.set(key, r); return r;
}
/* Text. (x, y) is the top left of the block (or its centre line for a: 'center').
   o: s size, w weight, c colour, a align, mw wrap width, lh line height, h + va: 'm' to centre in a box of height h. Returns { n, h, w }. */
function T(g, str, x, y, o = {}) {
  const s = o.s || 44, w = o.w || 400; setFont(g, s, w);
  g.fillStyle = o.c || TH.ink; g.textAlign = o.a || 'left'; g.textBaseline = 'alphabetic';
  const lines = o.mw ? wrapLines(g, str, o.mw) : String(str).split('\n');
  const lh = o.lh || s * 1.25;
  if (o.h && o.va !== 't') y += (o.h - lines.length * lh) / 2;
  let wmax = 0;
  lines.forEach((ln, i) => { g.fillText(ln, x, y + i * lh + s * .78 + (lh - s) / 2); wmax = Math.max(wmax, g.measureText(ln).width); });
  return { n: lines.length, h: lines.length * lh, w: wmax };
}
/* How tall a wrapped text will be, without drawing it. */
function measure(g, str, o = {}) { setFont(g, o.s || 44, o.w || 400); const n = (o.mw ? wrapLines(g, str, o.mw) : String(str).split('\n')).length; return { n, h: n * (o.lh || (o.s || 44) * 1.25) }; }
/* The largest size from `sizes` at which str fits in `lines` lines of width mw. */
function fit(g, str, mw, lines, sizes, w) { for (const s of sizes) { setFont(g, s, w); if (wrapLines(g, str, mw).length <= lines) return s; } return sizes[sizes.length - 1]; }
/* Text made of runs [{t, b}]: bold runs are drawn in colour o.bc. Wrapped and aligned as a whole. */
function rich(g, runs, x, y, o = {}) {
  const s = o.s || 44, lh = o.lh || s * 1.25, mw = o.mw || 1e9, words = [];
  runs.forEach(r => r.t.split(/(\s+)/).forEach(tok => { if (tok) words.push({ t: tok, b: !!r.b, sp: /^\s+$/.test(tok) }); }));
  const lines = [[]]; let lw = 0;
  words.forEach(wd => { if (wd.sp && wd.t.includes('\n')) { const L = lines[lines.length - 1]; while (L.length && L[L.length - 1].sp) L.pop(); lines.push([]); lw = 0; return; }   // hard line break
    setFont(g, s, wd.b ? (o.bw || 800) : (o.w || 400)); wd.w = g.measureText(wd.sp ? ' ' : wd.t).width;
    if (!wd.sp && lw + wd.w > mw && lines[lines.length - 1].length) { const L = lines[lines.length - 1]; while (L.length && L[L.length - 1].sp) L.pop(); lines.push([]); lw = 0; }
    if (wd.sp && !lines[lines.length - 1].length) return; lines[lines.length - 1].push(wd); lw += wd.w; });
  if (o.h) y += (o.h - lines.length * lh) / 2;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  lines.forEach((L, i) => { const tot = L.reduce((a, b) => a + b.w, 0); let cx = o.a === 'center' ? x - tot / 2 : x;
    L.forEach(wd => { if (!wd.sp) { setFont(g, s, wd.b ? (o.bw || 800) : (o.w || 400)); g.fillStyle = wd.b ? (o.bc || TH.accent) : (o.c || TH.ink); g.fillText(wd.t, cx, y + i * lh + s * .78 + (lh - s) / 2); } cx += wd.w; }); });
  return { n: lines.length, h: lines.length * lh };
}
function rr(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
/* A rounded box. o: f fill, l line colour, lw, r radius, shadow blur. */
function box(g, x, y, w, h, o = {}) {
  rr(g, x, y, w, h, o.r == null ? 14 : o.r);
  if (o.shadow) { g.save(); g.shadowColor = 'rgba(15,18,38,.18)'; g.shadowBlur = o.shadow; g.shadowOffsetY = o.shadow / 3; g.fillStyle = o.f || '#fff'; g.fill(); g.restore(); }
  else if (o.f) { g.fillStyle = o.f; g.fill(); }
  if (o.l) { g.lineWidth = o.lw || 2.5; g.strokeStyle = o.l; g.stroke(); }
}
function pill(g, x, y, w, h, label, o = {}) {
  box(g, x, y, w, h, { f: o.f || TH.card, r: 999, l: o.l, lw: o.lw });
  if (label) T(g, label, x + w / 2, y, { s: o.s || 34, w: o.w || 700, c: o.c || TH.ink, a: 'center', h });
}
function disc(g, cx, cy, r, fill, label, o = {}) {
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = fill; g.fill();
  if (label != null) T(g, String(label), cx, cy - r, { s: o.s || r * 1.05, w: 700, c: o.c || '#fff', a: 'center', h: r * 2 });
}
/* A line from a to b that draws itself as p goes 0..1, with an arrow head unless o.head === false. */
function seg(g, x1, y1, x2, y2, p, o = {}) {
  if (p <= 0) return; p = clamp(p);
  const ex = lerp(x1, x2, p), ey = lerp(y1, y2, p);
  g.save(); g.strokeStyle = o.c || TH.muted; g.lineWidth = o.lw || 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(ex, ey); g.stroke();
  if (o.head !== false && p > .85) {
    const an = Math.atan2(y2 - y1, x2 - x1), hl = o.hl || 14; g.fillStyle = g.strokeStyle; g.globalAlpha *= pr(p, .85, .15);
    g.beginPath(); g.moveTo(ex + Math.cos(an) * 4, ey + Math.sin(an) * 4);
    g.lineTo(ex - Math.cos(an - .5) * hl, ey - Math.sin(an - .5) * hl); g.lineTo(ex - Math.cos(an + .5) * hl, ey - Math.sin(an + .5) * hl); g.closePath(); g.fill();
  }
  g.restore();
}
/* A rounded outline that draws itself around its perimeter. o.dash: [14, 10] for dashes, [1, 0] for a solid line. */
function outline(g, x, y, w, h, p, o = {}) {
  if (p <= 0) return;
  g.save(); g.strokeStyle = o.c || TH.accent; g.lineWidth = o.lw || 3; const r = o.r == null ? 14 : o.r;
  if (p < 1) { g.beginPath(); const cx = x + w / 2, cy = y + h / 2; g.moveTo(cx, cy); g.arc(cx, cy, w + h, -Math.PI * .75, -Math.PI * .75 + Math.PI * 2 * clamp(p)); g.closePath(); g.clip(); }
  rr(g, x, y, w, h, r); g.setLineDash(o.dash || [14, 10]); g.stroke(); g.restore();
}
/* One soft highlight pulse around a box; p is raw 0..1. */
function ring(g, x, y, w, h, p, o = {}) {
  if (p <= 0 || p >= 1) return;
  g.save(); g.globalAlpha *= Math.sin(p * Math.PI) * (o.a || .9); const grow = MV ? p * 10 : 4;
  rr(g, x - grow, y - grow, w + grow * 2, h + grow * 2, (o.r == null ? 14 : o.r) + grow); g.strokeStyle = o.c || TH.accent; g.lineWidth = o.lw || 5; g.stroke(); g.restore();
}
function tick(g, cx, cy, r, p, o = {}) {
  if (p <= 0) return;
  pop(g, p, cx, cy, () => { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = o.f || TH.accent; g.fill();
    g.strokeStyle = o.c || '#fff'; g.lineWidth = r * .22; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(cx - r * .42, cy + r * .02); g.lineTo(cx - r * .1, cy + r * .34); g.lineTo(cx + r * .46, cy - r * .3); g.stroke(); });
}
/* A picture scaled to cover (or, with o.contain, to fit inside) a box, with rounded corners. */
function picture(g, name, x, y, w, h, o = {}) {
  const im = IMG[name]; if (!im) { box(g, x, y, w, h, { f: TH.card, l: TH.line }); T(g, 'Picture not found', x + w / 2, y, { s: 28, c: TH.muted, a: 'center', h }); return; }
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, k = (o.contain ? Math.min : Math.max)(w / iw, h / ih), dw = iw * k, dh = ih * k;
  g.save(); rr(g, o.contain ? x + (w - dw) / 2 : x, o.contain ? y + (h - dh) / 2 : y, o.contain ? dw : w, o.contain ? dh : h, o.r == null ? 14 : o.r); g.clip();
  g.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); g.restore();
}
/* Slow drifting specks for dark slides. */
function motes(g, seed, n, col) {
  if (!MV) return;
  g.save(); g.fillStyle = col || '#fff';
  for (let i = 0; i < n; i++) {
    const a = rnd(seed + i), b = rnd(seed + i * 3 + 1), c = rnd(seed + i * 7 + 2);
    const x = lerp(0, W, a) + Math.sin(AMB * .15 + i) * 30, y = lerp(H, 100, (b + AMB * (.006 + c * .01)) % 1);
    g.globalAlpha = (.08 + .2 * c) * (.6 + .4 * Math.sin(AMB * .6 + i * 2)); g.beginPath(); g.arc(x, y, 1.5 + c * 2.5, 0, 7); g.fill();
  }
  g.restore();
}

/* ---------- Slide frames ---------- */
function darkBase(g, t, b) {
  const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, TH.dark); gr.addColorStop(1, TH.dark2); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const cx = W * .78 + (MV ? Math.sin(AMB * .07) * 40 : 0), cy = H * .2, rg = g.createRadialGradient(cx, cy, 0, cx, cy, 900);
  rg.addColorStop(0, 'rgba(255,255,255,.10)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
  if (b && b.content && b.content.bg) { g.save(); g.globalAlpha = .35; picture(g, b.content.bg, 0, 0, W, H, { r: 0 }); g.restore(); }
  motes(g, (b ? b.index : 0) * 13 + 3, 16);
}
/* White page with the accent dash, the kicker and the title. Returns the y where the content can start. */
function lightBase(g, t, b) {
  g.fillStyle = TH.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = TH.accent; g.fillRect(M, 84, 76 * P(t, .15, .5), 6);
  let y = 124;
  if (b.kicker) { show(g, P(t, .25, .5), () => T(g, b.kicker, M, y, { s: 40, c: TH.muted }), 14); y += 58; }
  if (b.content.title) {
    const s = fit(g, b.content.title, W - 2 * M, 2, [68, 60, 52], 700), m = measure(g, b.content.title, { s, w: 700, mw: W - 2 * M, lh: s * 1.18 });
    show(g, P(t, .4, .6), () => T(g, b.content.title, M, y, { s, w: 700, mw: W - 2 * M, lh: s * 1.18 }), 18); y += m.h + 44;
  }
  return y;
}
/* The outline of something that arrives later, drawing itself once the title is in, so a slide is never bare. */
function ghost(g, t, x, y, w, h, p, k = 0, o = {}) {
  if (p >= 1) return; const d = eio(pr(t, .7 + k * .18, 1.0)); if (d <= 0) return;
  g.save(); g.globalAlpha *= 1 - clamp(p * 1.6); outline(g, x, y, w, h, d, { c: TH.line, lw: 2.5, r: o.r, dash: [10, 10] }); g.restore();
}

/* ---------- Drawing a slide: a custom scene if the deck has one, otherwise its layout, then any overlay ---------- */
const LAYOUT = {}, SCENE = {}, OVERLAY = {};
const scene = (id, fn) => { SCENE[String(id)] = fn; };       // replace a slide's drawing completely
const overlay = (id, fn) => { OVERLAY[String(id)] = fn; };   // draw on top of a slide's layout
const layout = (name, fn) => { LAYOUT[name] = fn; };         // add or replace a layout
function drawScene(g, b, t) {
  const F = k => (k < b.fragT.length ? b.fragT[k] : (b.fragT.length ? b.fragT[b.fragT.length - 1] : .7) + .4 * (k - b.fragT.length + 1));   // when piece k appears
  const fn = SCENE[b.id] || (b.slide != null && SCENE[String(b.slide)]) || LAYOUT[b.layout] || LAYOUT.statement;
  g.save(); g.globalAlpha = 1; g.setLineDash([]); g.shadowBlur = 0; g.shadowColor = 'transparent'; fn(g, t, b, F); g.restore();
  const ov = OVERLAY[b.id] || (b.slide != null && OVERLAY[String(b.slide)]);
  if (ov) { g.save(); g.globalAlpha = 1; g.setLineDash([]); ov(g, t, b, F); g.restore(); }
}
/* From the last frame of the previous slide into this one. p is raw 0..1. */
function drawTransition(g, prev, cur, t, p) {
  drawScene(g, prev, prev.durEff);
  if (!MV) { g.save(); g.globalAlpha = eio(p); drawScene(g, cur, t); g.restore(); return; }
  const a = prev.dark, c = cur.dark, e = eio(p);
  g.save(); g.beginPath();
  if (!!a !== !!c) g.arc(W / 2, H / 2, e * 1130, 0, 7);                           // light <-> dark: an iris
  else if (a && c) { g.rect(0, 0, W, H); g.globalAlpha = e; }                     // dark -> dark: dissolve
  else { g.moveTo(0, 0); g.lineTo(e * (W + 240), 0); g.lineTo(e * (W + 240) - 240, H); g.lineTo(0, H); g.closePath(); }  // light -> light: slanted wipe
  g.clip(); drawScene(g, cur, t); g.restore();
  g.save(); g.globalAlpha = Math.sin(p * Math.PI) * .9; g.strokeStyle = TH.accent; g.lineWidth = 7; g.beginPath();
  if (!!a !== !!c) g.arc(W / 2, H / 2, e * 1130, 0, 7); else if (!a) { g.moveTo(e * (W + 240), 0); g.lineTo(e * (W + 240) - 240, H); }
  g.stroke(); g.restore();
}
