/* ---------- The built-in layouts. Each draws one slide from its content: (g, t, b, F), where t is seconds into the slide
   and F(k) is the moment piece k appears. Pieces fade up; boxes that arrive later show a dashed outline first. ---------- */
const byline = () => [TALK.meta.author, TALK.meta.event, TALK.meta.date].filter(Boolean).join(' · ');
const itemText = it => it.lead ? it.lead + (it.text ? ' ' + it.text : '') : it.text;

layout('title', (g, t, b) => {
  const c = b.content; darkBase(g, t, b);
  g.fillStyle = TH.accent; g.fillRect(M, 300, 76 * P(t, .2, .5), 6);
  const mw = W - 2 * M - 200, s = fit(g, c.title, mw, 3, [104, 88, 76, 64], 800), m = measure(g, c.title, { s, w: 800, mw, lh: s * 1.12 });
  show(g, P(t, .35, .8), () => rich(g, c.titleRich || [{ t: c.title }], M, 340, { s, w: 800, bw: 800, c: TH.onDark, bc: TH.accent2, mw, lh: s * 1.12 }), 36);
  let y = 340 + m.h + 36;
  if (c.subtitle) { show(g, P(t, .9, .7), () => T(g, c.subtitle, M, y, { s: 46, c: TH.mutedOnDark, mw })); y += measure(g, c.subtitle, { s: 46, mw }).h + 20; }
  c.paragraphs.forEach((p, i) => { const txt = p.map(r => r.t).join(''); show(g, P(t, 1.2 + i * .25, .7), () => T(g, txt, M, y, { s: 38, c: TH.mutedOnDark, mw })); y += measure(g, txt, { s: 38, mw }).h + 10; });
  if (byline()) show(g, P(t, 1.5, .8), () => T(g, byline(), M, H - 150, { s: 32, w: 700, c: TH.accent2 }), 14);
});

layout('section', (g, t, b) => {
  const c = b.content; darkBase(g, t, b);
  if (b.kicker) show(g, P(t, .2, .5), () => T(g, b.kicker.toUpperCase(), W / 2, 380, { s: 30, w: 700, c: TH.accent2, a: 'center' }), 10);
  const s = fit(g, c.title, 1500, 2, [120, 100, 84], 800);
  show(g, P(t, .35, .8), () => T(g, c.title, W / 2, 0, { s, w: 800, c: TH.onDark, a: 'center', mw: 1500, lh: s * 1.12, h: H }), 36);
  if (c.subtitle) show(g, P(t, 1.0, .7), () => T(g, c.subtitle, W / 2, 700, { s: 42, c: TH.mutedOnDark, a: 'center', mw: 1400 }));
});

layout('statement', (g, t, b, F) => {
  const c = b.content, dark = b.dark, ink = dark ? TH.onDark : TH.ink, sub = dark ? TH.mutedOnDark : TH.muted;
  if (dark) darkBase(g, t, b); else { g.fillStyle = TH.bg; g.fillRect(0, 0, W, H); }
  const head = c.title ? (c.titleRich || [{ t: c.title }]) : (c.paragraphs[0] || [{ t: '' }]), rest = c.title ? c.paragraphs : c.paragraphs.slice(1);
  const txt = head.map(r => r.t).join(''), mw = 1560, s = fit(g, txt, mw, 3, [96, 84, 72, 60], 800);
  const hh = measure(g, txt, { s, w: 800, mw, lh: s * 1.16 }).h, restH = rest.reduce((a, p) => a + measure(g, p.map(r => r.t).join(''), { s: 42, mw: 1400 }).h + 18, 0);
  let y = (H - hh - (restH ? restH + 40 : 0)) / 2;
  if (b.kicker) show(g, P(t, .2, .5), () => T(g, b.kicker.toUpperCase(), W / 2, y - 70, { s: 30, w: 700, c: dark ? TH.accent2 : TH.accent, a: 'center' }), 10);
  show(g, P(t, .3, .8), () => rich(g, head, W / 2, y, { s, w: 800, bw: 800, c: ink, bc: dark ? TH.accent2 : TH.accent, a: 'center', mw, lh: s * 1.16 }), 30);
  y += hh + 40;
  rest.forEach((p, i) => { const str = p.map(r => r.t).join(''); show(g, P(t, F(i), .7), () => T(g, str, W / 2, y, { s: 42, c: sub, a: 'center', mw: 1400 }), 16); y += measure(g, str, { s: 42, mw: 1400 }).h + 18; });
});

layout('bullets', (g, t, b, F) => {
  const c = b.content, y0 = lightBase(g, t, b), n = c.items.length, hasPic = !!c.image;
  const x = M, w = hasPic ? 980 : W - 2 * M, s = n <= 4 ? 46 : n <= 6 ? 40 : 34, gap = n <= 4 ? 34 : 22;
  let y = y0 + 6;
  if (c.paragraphs.length) { const str = c.paragraphs[0].map(r => r.t).join(''); show(g, P(t, .7, .6), () => T(g, str, x, y, { s: 38, c: TH.muted, mw: w })); y += measure(g, str, { s: 38, mw: w }).h + 30; }
  c.items.forEach((it, i) => {
    const runs = it.lead ? [{ t: it.lead + (it.text ? '  ' : ''), b: true }, { t: it.text }] : [{ t: it.text }];
    const h = rich_h(g, runs, { s, mw: w - 64, lh: s * 1.3 }), p = P(t, F(i), .6), yy = y;
    show(g, p, () => { if (c.ordered) disc(g, x + 22, yy + s * .65, 22, TH.accent, i + 1, { s: 24 }); else disc(g, x + 14, yy + s * .65, 9, TH.accent);
      rich(g, runs, x + 64, yy, { s, mw: w - 64, lh: s * 1.3, c: TH.ink, bc: TH.ink, bw: 700 }); }, 20);
    y += h + gap;
  });
  if (hasPic) { const px = M + w + 60, pw = W - M - px, ph = H - y0 - 110; show(g, P(t, .8, .8), () => picture(g, c.image.name, px, y0, pw, ph), 30); }
});
function rich_h(g, runs, o) { const s = o.s; let n = 1, lw = 0; runs.forEach(r => r.t.split(/(\s+)/).forEach(tok => { if (!tok) return; setFont(g, s, r.b ? 700 : 400); const w = g.measureText(/^\s+$/.test(tok) ? ' ' : tok).width; if (!/^\s+$/.test(tok) && lw + w > o.mw && lw > 0) { n++; lw = 0; } lw += w; })); return n * (o.lh || s * 1.25); }

layout('cards', (g, t, b, F) => {
  const c = b.content, y0 = lightBase(g, t, b), n = Math.max(1, c.items.length), gap = 40, cw = (W - 2 * M - gap * (n - 1)) / n;
  const tail = c.paragraphs.length ? c.paragraphs[0].map(r => r.t).join('') : '', th = tail ? measure(g, tail, { s: 40, mw: W - 2 * M }).h + 50 : 0;
  const ch = Math.min(600, H - y0 - 90 - th), ts = n <= 3 ? 44 : 38;
  c.items.forEach((it, i) => {
    const x = M + i * (cw + gap), p = P(t, F(i), .7);
    ghost(g, t, x, y0, cw, ch, p, i);
    show(g, p, () => {
      box(g, x, y0, cw, ch, { f: TH.card });
      disc(g, x + 96, y0 + 104, 56, TH.accent, c.ordered ? i + 1 : null, { s: 52 });
      if (!c.ordered) { g.beginPath(); g.arc(x + 96, y0 + 104, 18, 0, 7); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill(); }
      const m = T(g, it.lead || it.text, x + 40, y0 + 200, { s: ts, w: 700, mw: cw - 80, lh: ts * 1.2 });
      if (it.lead && it.text) T(g, it.text, x + 40, y0 + 200 + m.h + 22, { s: 34, c: TH.muted, mw: cw - 80, lh: 44 });
    }, 36);
  });
  if (tail) show(g, P(t, F(n), .7), () => T(g, tail, M, y0 + ch + 50, { s: 40, c: TH.muted, mw: W - 2 * M }), 14);
});

layout('flow', (g, t, b, F) => {
  const c = b.content, y0 = lightBase(g, t, b), n = Math.max(1, c.items.length), gap = 70, pw = (W - 2 * M - gap * (n - 1)) / n, ph = 150, y = y0 + 150;
  c.items.forEach((it, i) => {
    const x = M + i * (pw + gap), p = P(t, F(i), .5), last = i === n - 1;
    if (i > 0) seg(g, x - gap + 10, y + ph / 2, x - 10, y + ph / 2, pr(t, F(i) - .3, .4), { c: TH.muted, lw: 4 });
    ghost(g, t, x, y, pw, ph, p, i, { r: 24 });
    show(g, p, () => { box(g, x, y, pw, ph, { f: last ? TH.accent : TH.card, r: 24 }); T(g, it.lead || it.text, x + pw / 2, y, { s: n <= 4 ? 40 : 32, w: 700, c: last ? '#fff' : TH.ink, a: 'center', mw: pw - 40, h: ph, lh: 46 }); }, 16);
    if (it.lead && it.text) show(g, P(t, F(i) + .2, .5), () => T(g, it.text, x + pw / 2, y + ph + 26, { s: 30, c: TH.muted, a: 'center', mw: pw - 10, lh: 40 }), 10);
  });
  if (c.paragraphs.length) { const str = c.paragraphs[0].map(r => r.t).join(''); show(g, P(t, F(n), .7), () => T(g, str, M, y + ph + 190, { s: 40, c: TH.muted, mw: W - 2 * M }), 14); }
});

layout('image', (g, t, b, F) => {
  const c = b.content, y0 = lightBase(g, t, b), cap = c.paragraphs.length ? c.paragraphs[0].map(r => r.t).join('') : '', ch = cap ? measure(g, cap, { s: 36, mw: W - 2 * M }).h + 30 : 0;
  const h = H - y0 - 80 - ch;
  if (c.image) show(g, P(t, F(0), .8), () => picture(g, c.image.name, M, y0, W - 2 * M, h, { contain: true }), 30);
  if (cap) show(g, P(t, F(c.image ? 1 : 0), .6), () => T(g, cap, W / 2, y0 + h + 30, { s: 36, c: TH.muted, a: 'center', mw: W - 2 * M }), 12);
});

layout('quote', (g, t, b, F) => {
  const c = b.content, q = c.quote || { text: c.paragraphs[0] ? c.paragraphs[0].map(r => r.t).join('') : '', by: '' }, dark = b.dark;
  if (dark) darkBase(g, t, b); else { g.fillStyle = TH.bg; g.fillRect(0, 0, W, H); }
  const mw = 1400, s = fit(g, q.text, mw, 4, [76, 66, 56, 48], 600), m = measure(g, q.text, { s, w: 600, mw, lh: s * 1.3 }), y = (H - m.h - (q.by ? 90 : 0)) / 2;
  show(g, P(t, .2, .6), () => T(g, '“', M + 90, y - 190, { s: 300, w: 800, c: TH.accent }), 0);
  show(g, P(t, .4, .8), () => T(g, q.text, M + 150, y, { s, w: 600, c: dark ? TH.onDark : TH.ink, mw, lh: s * 1.3 }), 26);
  if (q.by) show(g, P(t, F(0), .6), () => { g.fillStyle = TH.accent; g.fillRect(M + 150, y + m.h + 44, 60, 5); T(g, q.by, M + 230, y + m.h + 22, { s: 38, c: dark ? TH.mutedOnDark : TH.muted }); }, 12);
});

layout('table', (g, t, b, F) => {
  const c = b.content, y0 = lightBase(g, t, b), rows = c.table || [], cols = Math.max(1, ...rows.map(r => r.length)), w = W - 2 * M, pad = 24;
  // column widths: what each column would like, shrunk in proportion if the row is too wide; long cells then wrap
  const layoutAt = s => { setFont(g, s, 700); const want = Array.from({ length: cols }, (_, k) => Math.min(w * .62, Math.max(...rows.map(r => g.measureText(r[k] || '').width)) + pad * 2)), tot = want.reduce((a, x) => a + x, 0);
    const cw = tot > w ? want.map(x => x / tot * w) : want.map((x, k) => k === cols - 1 ? x + (w - tot) : x);
    const rh = rows.map(r => Math.max(...r.map((cell, k) => measure(g, cell, { s, w: 700, mw: cw[k] - pad * 2, lh: s * 1.3 }).h)) + s * .9);
    return { s, cw, rh, total: rh.reduce((a, x) => a + x, 0) }; };
  let L = layoutAt(34); for (const s of [30, 26, 22]) { if (L.total <= H - y0 - 70) break; L = layoutAt(s); }
  let y = y0;
  rows.forEach((r, i) => { const yy = y, rh = L.rh[i]; y += rh; show(g, P(t, i === 0 ? .6 : F(i - 1), .5), () => {
    g.fillStyle = i === 0 ? TH.dark : (i % 2 ? TH.bg : TH.card); g.fillRect(M, yy, w, rh); g.strokeStyle = TH.line; g.lineWidth = 1.5; g.strokeRect(M, yy, w, rh);
    let x = M; r.forEach((cell, k) => { T(g, cell, x + pad, yy, { s: L.s, w: i === 0 || k === 0 ? 700 : 400, c: i === 0 ? '#fff' : TH.ink, mw: L.cw[k] - pad * 2, lh: L.s * 1.3, h: rh }); x += L.cw[k]; });
  }, 12); });
});

layout('end', (g, t, b) => {
  const c = b.content; darkBase(g, t, b);
  const s = fit(g, c.title, 1500, 2, [120, 100, 84], 800);
  show(g, P(t, .3, .8), () => T(g, c.title, W / 2, 330, { s, w: 800, c: TH.onDark, a: 'center', mw: 1500, lh: s * 1.12 }), 30);
  let y = 330 + measure(g, c.title, { s, w: 800, mw: 1500, lh: s * 1.12 }).h + 50;
  if (c.subtitle) { show(g, P(t, .8, .6), () => T(g, c.subtitle, W / 2, y, { s: 46, c: TH.accent2, w: 700, a: 'center', mw: 1400 })); y += 80; }
  c.paragraphs.concat(c.items.map(i => [{ t: itemText(i) }])).forEach((p, i) => { const str = p.map(r => r.t).join(''); show(g, P(t, 1.1 + i * .2, .6), () => T(g, str, W / 2, y, { s: 40, c: TH.mutedOnDark, a: 'center', mw: 1400 })); y += measure(g, str, { s: 40, mw: 1400 }).h + 14; });
});
