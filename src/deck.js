'use strict';
/* Reads a deck written in Markdown and works out the timing of every slide.
 *
 * A deck is slides separated by lines of three dashes. A slide can start with a small head of `key: value` lines,
 * closed by another line of three dashes. Speaker notes go in an HTML comment. See docs/format.md. */

const LEAD = 0.9, TAIL = 1.3;                       // seconds before the first word and after the last
const PACE = { calm: 0.50, natural: 0.40, fast: 0.31 };   // seconds per word: about 120, 150 and 190 words a minute
const HOLD_BEFORE = 0.35;                           // on stage, a slide waits this long before the line that reveals something

const words = s => (s.match(/[A-Za-z0-9À-ɏ][A-Za-z0-9À-ɏ'’.\-]*/g) || []).length;
const round = x => Math.round(x * 100) / 100;

/* `key: value` lines, with one level of nesting by indentation. Enough for heads and the deck's front matter. */
function parseHead(text, where) {
  const out = {}; let parent = null;
  for (const raw of text.split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const m = raw.match(/^(\s*)([A-Za-z][\w-]*):\s*(.*)$/);
    if (!m) throw new Error(`${where}: cannot read this line of the head: "${raw.trim()}"`);
    const indent = m[1].length, key = m[2]; let v = m[3].trim();
    if (indent && parent) { out[parent][key] = scalar(v); continue; }
    if (v === '') { out[key] = {}; parent = key; continue; }
    out[key] = scalar(v); parent = null;
  }
  return out;
}
function scalar(v) {
  if (/^".*"$/.test(v) || /^'.*'$/.test(v)) return v.slice(1, -1);
  if (v === 'true' || v === 'yes') return true;
  if (v === 'false' || v === 'no') return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}
const isHead = chunk => { const ls = chunk.split('\n').filter(l => l.trim()); return ls.length > 0 && ls.every(l => /^\s*[A-Za-z][\w-]*:(\s|$)/.test(l)); };

/* Splits the file into the deck's front matter and its slides (each: head + body). */
function split(source) {
  const chunks = []; let cur = []; let fence = false;
  for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^```/.test(line)) fence = !fence;
    if (!fence && /^---\s*$/.test(line)) { chunks.push(cur.join('\n')); cur = []; } else cur.push(line);
  }
  chunks.push(cur.join('\n'));
  let meta = {}; let i = 0;
  if (source.trimStart().startsWith('---')) { while (i < chunks.length && !chunks[i].trim()) i++; if (i < chunks.length && isHead(chunks[i])) { meta = parseHead(chunks[i], 'Front matter'); i++; } }
  const slides = [];
  for (; i < chunks.length; i++) {
    if (!chunks[i].trim()) continue;
    if (isHead(chunks[i]) && i + 1 < chunks.length) { slides.push({ head: parseHead(chunks[i], `Slide ${slides.length + 1}`), body: chunks[i + 1] }); i++; }
    else slides.push({ head: {}, body: chunks[i] });
  }
  return { meta, slides };
}

/* **bold** runs become [{t, b}] so layouts can set them apart; other inline marks are dropped. */
function rich(s) {
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1$2').replace(/__([^_]+)__/g, '**$1**');
  const out = []; let m; const re = /\*\*([^*]+)\*\*/g; let last = 0;
  while ((m = re.exec(s))) { if (m.index > last) out.push({ t: s.slice(last, m.index) }); out.push({ t: m[1], b: true }); last = re.lastIndex; }
  if (last < s.length) out.push({ t: s.slice(last) });
  return out.filter(r => r.t);
}
const plain = runs => runs.map(r => r.t).join('').replace(/\s+/g, ' ').trim();

/* The visible part of a slide: title, subtitle, paragraphs, list items, quote, table, image. */
function parseBody(body, where) {
  const c = { title: '', subtitle: '', paragraphs: [], items: [], ordered: false, quote: null, table: null, image: null, notes: [] };
  body = body.replace(/<!--([\s\S]*?)-->/g, (_, n) => { c.notes.push(n); return ''; });
  const lines = body.split('\n'); let para = [];
  // a line ending in a backslash is a hard line break, as in Markdown
  const flush = () => { if (para.length) { c.paragraphs.push(rich(para.map(l => l.endsWith('\\') ? l.slice(0, -1).trimEnd() + '\n' : l + ' ').join('').trim())); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]; let m;
    if (!line.trim()) { flush(); continue; }
    if ((m = line.match(/^#\s+(.*)$/)) && !c.title) { flush(); c.title = plain(rich(m[1])); c.titleRich = rich(m[1]); continue; }
    if ((m = line.match(/^#{2,6}\s+(.*)$/))) { flush(); if (!c.subtitle) c.subtitle = plain(rich(m[1])); else c.paragraphs.push(rich(m[1])); continue; }
    if ((m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/))) { flush(); if (!c.image) c.image = { src: m[2], alt: m[1] || m[3] || '' }; continue; }
    if ((m = line.match(/^\s*(?:[-*+]|(\d+)[.)])\s+(.*)$/))) {
      flush(); if (m[1]) c.ordered = true;
      const runs = rich(m[2]); let lead = '', rest = plain(runs);
      if (runs.length && runs[0].b) { lead = runs[0].t.replace(/[:.]$/, ''); rest = plain(runs.slice(1)).replace(/^[\s:.,–-]+/, ''); }
      else if ((m = rest.match(/^([^:]{2,40}):\s+(.+)$/))) { lead = m[1]; rest = m[2]; }
      c.items.push({ lead, text: rest }); continue;
    }
    if (/^\s{2,}\S/.test(line) && c.items.length && !para.length) { const it = c.items[c.items.length - 1]; it.text = (it.text + ' ' + plain(rich(line.trim()))).trim(); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { flush(); c.quote = c.quote || { text: '', by: '' }; const t = m[1].trim(); if (/^(—|--|–)\s*/.test(t)) c.quote.by = t.replace(/^(—|--|–)\s*/, ''); else c.quote.text = (c.quote.text + ' ' + plain(rich(t))).trim(); continue; }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      flush(); const cells = line.trim().slice(1, -1).split('|').map(x => plain(rich(x.trim())));
      if (cells.every(x => /^:?-{2,}:?$/.test(x))) continue;
      (c.table = c.table || []).push(cells); continue;
    }
    para.push(line.trim());
  }
  flush();
  if (!c.title && !c.paragraphs.length && !c.items.length && !c.image && !c.quote && !c.table) throw new Error(`${where} has nothing on it. Give it a "# Title" or delete the empty block between two "---" lines.`);
  return c;
}

/* Speaker notes. One spoken line per line; [slow], [repeat], [pause n] and [beat] are cues; "> " is a stage direction;
   {+} at the end of a line means the next piece of the slide appears as that line is said. */
function parseNotes(blocks, where) {
  const rows = []; let cue = '';
  for (const raw of blocks.join('\n').split('\n')) {
    let line = raw.trim(); if (!line) continue; let m;
    if ((m = line.match(/^cue:\s*(.+)$/i)) && !rows.length && !cue) { cue = m[1]; continue; }
    if (line.startsWith('>')) { rows.push({ k: 'dir', text: line.replace(/^>\s*/, '') }); continue; }
    let reveal = 0; line = line.replace(/\s*\{\+\}\s*$/, () => { reveal = 1; return ''; });
    if ((m = line.match(/^\[(\w+)(?:\s+(\d+(?:\.\d+)?))?\]\s*(.*)$/))) {
      const tag = m[1].toLowerCase(), rest = m[3].trim();
      if (tag === 'pause') rows.push({ k: 'pause', sec: Number(m[2] || 2), text: rest, reveal });
      else if (tag === 'beat') rows.push({ k: 'pause', sec: 0.7, text: '', beat: true, reveal });
      else if (tag === 'slow' || tag === 'repeat') rows.push({ k: 'say', text: rest, [tag]: true, reveal });
      else throw new Error(`${where}: "[${m[1]}]" is not a cue. Use [slow], [repeat], [pause 3] or [beat].`);
    } else rows.push({ k: 'say', text: line, reveal });
  }
  return { rows, cue };
}

const LAYOUTS = ['title', 'section', 'statement', 'bullets', 'cards', 'flow', 'image', 'quote', 'table', 'end'];
function pickLayout(c, index) {
  if (index === 0) return 'title';
  if (c.quote) return 'quote';
  if (c.table) return 'table';
  if (c.items.length >= 2 && c.items.length <= 4 && c.items.every(i => i.lead) && c.items.every(i => (i.lead + i.text).length < 90)) return 'cards';
  if (c.items.length) return 'bullets';
  if (c.image) return 'image';
  if (!c.title && c.paragraphs.length) return 'statement';
  if (c.title && !c.paragraphs.length) return 'section';
  return 'statement';
}
/* How many pieces of a slide arrive one after another. */
function fragments(c, layout) {
  switch (layout) {
    case 'bullets': case 'cards': case 'flow': return c.items.length + (layout !== 'bullets' && c.paragraphs.length ? 1 : 0);
    case 'statement': return Math.max(0, c.paragraphs.length - (c.title ? 0 : 1));
    case 'image': return (c.image ? 1 : 0) + (c.paragraphs.length ? 1 : 0);
    case 'table': return c.table ? c.table.length - 1 : 0;
    case 'quote': return c.quote && c.quote.by ? 1 : 0;
    default: return 0;
  }
}
function describe(c) {
  const parts = [];
  if (c.subtitle) parts.push(c.subtitle);
  c.paragraphs.forEach(p => parts.push(plain(p)));
  c.items.forEach((i, n) => parts.push((c.ordered ? (n + 1) + ' ' : '') + (i.lead ? i.lead + (i.text ? (/[.?!:]$/.test(i.lead) ? ' ' : ': ') : '') : '') + i.text));
  if (c.quote) parts.push('Quote: ' + c.quote.text + (c.quote.by ? ' ' + c.quote.by : ''));
  if (c.table) c.table.forEach(r => parts.push(r.join(', ')));
  if (c.image) parts.push(c.image.alt ? 'Picture: ' + c.image.alt : 'A picture');
  return parts.map(p => /[.?!:]$/.test(p) ? p : p + '.').join(' ');
}

/* Lays the spoken lines out over the slide and decides when each piece appears and where the stage waits. */
function time(slide, per) {
  const lead = slide.index === 0 ? 0.6 : LEAD;
  const spoken = slide.script.filter(r => r.k !== 'dir');
  spoken.forEach(r => { if (r.k === 'say') { r.w = words(r.text); r.u = r.w * (r.slow ? 1.45 : 1) + 1.2; } });
  const units = spoken.reduce((a, r) => a + (r.u || 0), 0), pauses = spoken.reduce((a, r) => a + (r.k === 'pause' ? r.sec : 0), 0);
  const nwords = spoken.reduce((a, r) => a + (r.w || 0), 0);
  let D = slide.seconds, each = per, tight = false;
  if (!units) D = D || Math.max(8, 4 + slide.nfrag * 2);
  else if (!D) D = Math.max(6, lead + TAIL + pauses + units * per);
  else {
    each = (D - lead - TAIL - pauses) / units;
    if (each < PACE.fast) { each = PACE.fast; D = lead + TAIL + pauses + units * each; tight = true; }
    each = Math.min(each, PACE.calm);
  }
  let t = lead; const reveals = [];
  for (const r of slide.script) {
    if (r.k === 'dir') continue;
    r.t0 = round(t); if (r.reveal) reveals.push(r.t0);
    t += r.k === 'pause' ? r.sec : r.u * each;
  }
  // pieces: the marked lines bring them in; anything left over arrives with the slide
  const fragT = [];
  for (let k = 0; k < slide.nfrag; k++) fragT.push(reveals.length ? (k < reveals.length ? reveals[k] : round(reveals[reveals.length - 1] + 0.4 * (k - reveals.length + 1))) : round(0.7 + k * 0.4));
  const holds = reveals.slice(0, slide.nfrag || reveals.length).map(r => round(r - HOLD_BEFORE)).filter(h => h > 1.2);
  // the speaker's rows: a click marker before the line it releases
  const rows = []; let hi = 0;
  for (const r of slide.script) {
    if (r.k === 'dir') { rows.push({ k: 'dir', text: r.text, t: round(t) }); continue; }
    if (r.reveal && hi < holds.length && Math.abs(holds[hi] - (r.t0 - HOLD_BEFORE)) < 0.01) { rows.push({ k: 'click', t: holds[hi], hold: hi, text: r.text || 'next reveal' }); hi++; }
    const row = { k: r.k, text: r.text, t: r.t0 }; if (r.slow) row.slow = true; if (r.repeat) row.repeat = true; if (r.k === 'pause') { row.sec = r.sec; if (r.beat) row.beat = true; }
    rows.push(row);
  }
  let seen = -Infinity; rows.forEach(r => { if (r.k === 'dir') { r.t = Math.max(seen, 0); } else seen = r.t; });   // a direction belongs with the line before it
  const speak = t - lead - pauses;
  return { dur: round(slide.seconds || D), durEff: round(D), fragT, holdT: holds, rows, words: nwords, wpm: nwords && speak > 0 ? Math.round(nwords / speak * 60) : 0, tight, speechEnd: round(t) };
}

function readDeck(source, opts = {}) {
  const { meta, slides } = split(source);
  if (!slides.length) throw new Error('The deck has no slides. Write at least one "# Title".');
  const per = PACE[meta.pace] || (+meta.pace > 0 ? 60 / +meta.pace : PACE.natural);   // a name, or words a minute
  const beats = []; let clock = 0, n = 0, section = '';
  slides.forEach((s, index) => {
    const where = `Slide ${index + 1}`;
    const c = parseBody(s.body, where), h = s.head, notes = parseNotes(c.notes, where);
    const layout = h.layout || pickLayout(c, index);
    if (!LAYOUTS.includes(layout) && !opts.customLayouts) throw new Error(`${where}: there is no layout called "${layout}". Choose one of: ${LAYOUTS.join(', ')}.`);
    const backup = !!h.backup; if (!backup) n++;
    if (h.section) section = String(h.section);
    const slide = { index, seconds: Number(h.seconds) || 0, script: notes.rows, nfrag: fragments(c, layout) };
    const tm = time(slide, per);
    const dark = h.dark != null ? !!h.dark : ['title', 'section', 'statement', 'end'].includes(layout);
    delete c.notes;
    const b = Object.assign({ id: String(h.id || 's' + String(index + 1).padStart(2, '0')), slide: backup ? null : n, index, layout, dark, section: backup ? 'Backup' : section,
      title: c.title || plain(c.paragraphs[0] || []) || `Slide ${index + 1}`, kicker: h.kicker ? String(h.kicker) : '', cue: String(h.cue || notes.cue || ''), desc: String(h.alt || describe(c)),
      flags: backup ? ['appendix'] : [], cp: h.checkpoint ? String(h.checkpoint) : null, content: c, start: backup ? null : clock }, tm);
    if (!backup) clock += b.dur;
    beats.push(b);
  });
  const ids = new Set(); beats.forEach(b => { if (ids.has(b.id)) throw new Error(`Two slides have the id "${b.id}". Ids must be different.`); ids.add(b.id); });
  // backup slides always come last, so the stage can walk on into them after the final slide
  beats.sort((a, b) => (a.flags.length - b.flags.length) || (a.index - b.index));
  const main = beats.filter(b => !b.flags.length);
  return { meta, beats, total: round(main.reduce((a, b) => a + b.durEff, 0)), scriptTotal: round(clock) };
}

module.exports = { readDeck, parseHead, rich, plain, words, LAYOUTS, PACE };
