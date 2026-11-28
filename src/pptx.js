'use strict';
/* Reads a PowerPoint file and writes a deck.md you can edit: titles, text, tables, pictures and speaker notes.
   A .pptx is a zip of XML files, so this needs nothing but Node. It does not try to copy positions or animations:
   the layouts and the timing are worked out again from the content. */
const fs = require('fs'), path = require('path'), zlib = require('zlib');

/* ---- zip ---- */
function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This does not look like a .pptx file (it is not a zip archive).');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const files = {};
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    const ds = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.subarray(ds, ds + csize);
    files[name] = () => method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
    p += 46 + nlen + xlen + clen;
  }
  return files;
}

/* ---- just enough XML ---- */
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const blocks = (xml, tag) => xml.match(new RegExp(`<${tag}[\\s>][\\s\\S]*?</${tag}>`, 'g')) || [];
const attr = (xml, name) => { const m = xml.match(new RegExp(`\\b${name}="([^"]*)"`)); return m ? unesc(m[1]) : null; };
function rels(files, part) {
  const p = path.posix.join(path.posix.dirname(part), '_rels', path.posix.basename(part) + '.rels'), out = {};
  if (!files[p]) return out;
  for (const r of files[p]().toString('utf8').match(/<Relationship\b[^>]*>/g) || []) { const t = attr(r, 'Target'); if (attr(r, 'TargetMode') === 'External') continue; out[attr(r, 'Id')] = { type: (attr(r, 'Type') || '').split('/').pop(), target: t.startsWith('/') ? t.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(part), t)) }; }
  return out;
}
/* The paragraphs of a text body: [{ text (bold runs marked **like this**), level }] */
function paragraphs(xml, keepBreaks) {
  return blocks(xml, 'a:p').map(p => {
    const lvl = Number(attr((p.match(/<a:pPr\b[^>]*>/) || [''])[0], 'lvl') || 0);
    const runs = (p.match(/<a:r>[\s\S]*?<\/a:r>|<a:br\s*\/>|<a:fld\b[\s\S]*?<\/a:fld>/g) || []).map(r => r.startsWith('<a:br') ? { t: keepBreaks ? '\n' : ' ' } : { t: unesc((r.match(/<a:t>([\s\S]*?)<\/a:t>/) || ['', ''])[1]), b: /<a:rPr\b[^>]*\bb="1"/.test(r) });
    const all = runs.filter(r => r.t.trim()).every(r => r.b);
    let text = ''; runs.forEach(r => { text += r.b && !all && r.t.trim() ? '**' + r.t.trim() + '**' + (/\s$/.test(r.t) ? ' ' : '') : r.t; });
    return { text: text.replace(/\*\*\s*\*\*/g, ' ').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, keepBreaks ? '\n' : ' ').trim(), level: lvl };
  }).filter(p => p.text);
}

function readSlide(files, part, slideArea) {
  const xml = files[part]().toString('utf8'), rl = rels(files, part), s = { title: '', subtitle: '', paras: [], lists: [], tables: [], pictures: [], notes: [] };
  const shapes = [];
  for (const sp of blocks(xml, 'p:sp')) {
    const ph = (sp.match(/<p:ph\b[^>]*>/) || [''])[0], type = ph ? (attr(ph, 'type') || 'body') : '', ps = paragraphs((sp.match(/<p:txBody>[\s\S]*?<\/p:txBody>/) || [''])[0]);
    if (!ps.length || ['sldNum', 'dt', 'ftr'].includes(type)) continue;
    const size = Math.max(0, ...(sp.match(/\bsz="(\d+)"/g) || []).map(x => +x.match(/\d+/)[0]));
    shapes.push({ type, ps, size, y: Number(attr((sp.match(/<a:off\b[^>]*>/) || [''])[0], 'y') || 0) });
  }
  let ti = shapes.findIndex(x => x.type === 'title' || x.type === 'ctrTitle');
  if (ti < 0 && shapes.length) { const big = Math.max(...shapes.map(x => x.size)); ti = shapes.findIndex(x => x.size === big && x.ps.length === 1 && x.ps[0].text.length < 120); }
  if (ti >= 0) {                                   // the first paragraph is the title; anything else in that box follows as text
    const ps = shapes[ti].ps; s.title = ps[0].text.replace(/\*\*/g, ''); if (ps[1]) s.subtitle = ps[1].text.replace(/\*\*/g, ''); ps.slice(2).forEach(p => s.paras.push(p.text)); shapes.splice(ti, 1);
  }
  for (const sh of shapes) {
    if (sh.type === 'subTitle' && !s.subtitle) s.subtitle = sh.ps.map(p => p.text).join(' ');
    else if (sh.ps.length > 1 || sh.type === 'body') s.lists.push(sh.ps); else s.paras.push(sh.ps[0].text);
  }
  for (const tbl of blocks(xml, 'a:tbl')) s.tables.push(blocks(tbl, 'a:tr').map(tr => blocks(tr, 'a:tc').map(tc => paragraphs(tc).map(p => p.text.replace(/\*\*/g, '')).join(' ').replace(/\|/g, '/'))));
  for (const pic of blocks(xml, 'p:pic')) {
    const id = attr((pic.match(/<a:blip\b[^>]*>/) || [''])[0], 'r:embed'), ext = (pic.match(/<a:ext\b[^>]*>/) || [''])[0];
    if (!id || !rl[id]) continue;
    const area = Number(attr(ext, 'cx') || 0) * Number(attr(ext, 'cy') || 0);
    if (slideArea && area > slideArea * .8) { s.background = true; continue; }         // a picture that fills the slide is decoration, not content
    s.pictures.push({ target: rl[id].target, area, alt: attr((pic.match(/<p:cNvPr\b[^>]*>/) || [''])[0], 'descr') || '' });
  }
  const notes = Object.values(rl).find(r => r.type === 'notesSlide');
  if (notes && files[notes.target]) for (const sp of blocks(files[notes.target]().toString('utf8'), 'p:sp')) { if (attr((sp.match(/<p:ph\b[^>]*>/) || [''])[0], 'type') === 'body') paragraphs(sp, true).forEach(p => p.text.replace(/\*\*/g, '').split('\n').forEach(l => { if (l.trim()) s.notes.push(l.trim()); })); }
  return s;
}

/* Notes as people write them in PowerPoint, turned into the deck's cues where the meaning is clear. */
function noteLine(line) {
  const t = line.trim(); let m;
  if ((m = t.match(/^cue:\s*(.+)$/i))) return 'cue: ' + m[1];
  if (/^\(\s*pause\s*\)$/i.test(t)) return '[pause 2]';
  if (/^\(.*\)$/.test(t) || /^\[.*\]$/.test(t)) return '> ' + t.slice(1, -1).trim();          // a whole line in brackets is a note to self
  if (/^[A-Z][A-Z ]{2,14}:\s/.test(t)) return '> ' + t;                                       // "TIME: 0:55" and the like
  return t;
}

function importPptx(file, outDir) {
  const files = unzip(fs.readFileSync(file)), warnings = [];
  if (!files['ppt/presentation.xml']) throw new Error('This file has no presentation inside. Is it a PowerPoint .pptx file?');
  const pres = files['ppt/presentation.xml']().toString('utf8'), prel = rels(files, 'ppt/presentation.xml');
  const order = (pres.match(/<p:sldId\b[^>]*>/g) || []).map(x => prel[attr(x, 'r:id')]).filter(Boolean).map(r => r.target);
  const sz = (pres.match(/<p:sldSz\b[^>]*>/) || [''])[0], slideArea = Number(attr(sz, 'cx') || 0) * Number(attr(sz, 'cy') || 0);
  const slides = order.map(p => readSlide(files, p, slideArea));
  const core = files['docProps/core.xml'] ? files['docProps/core.xml']().toString('utf8') : '';
  // a picture that is on many slides is a logo or decoration, not that slide's content
  const seen = {}; slides.forEach(sl => new Set(sl.pictures.map(x => x.target)).forEach(tg => { seen[tg] = (seen[tg] || 0) + 1; }));
  const repeated = new Set(Object.keys(seen).filter(tg => slides.length >= 5 && seen[tg] >= Math.max(3, slides.length * .3)));
  slides.forEach(sl => { sl.pictures = sl.pictures.filter(x => !repeated.has(x.target)); });
  const docTitle = unesc((core.match(/<dc:title>([\s\S]*?)<\/dc:title>/) || ['', ''])[1]).trim();
  const meta = { title: (slides[0] && slides[0].title) || docTitle || path.basename(file, '.pptx'), author: unesc((core.match(/<dc:creator>([\s\S]*?)<\/dc:creator>/) || ['', ''])[1]).trim() };
  // the file's own colours, where they are plain colours
  const theme = {}, tf = Object.keys(files).find(n => /^ppt\/theme\/theme\d+\.xml$/.test(n));
  if (tf) { const tx = files[tf]().toString('utf8'), col = n => { const m = tx.match(new RegExp(`<a:${n}>\\s*<a:(?:srgbClr val|sysClr[^>]*lastClr)="([0-9A-Fa-f]{6})"`)); return m ? '#' + m[1].toUpperCase() : null; };
    const lum = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
    const dk1 = col('dk1'), dk2 = col('dk2'), a1 = col('accent1'), a2 = col('accent2');
    if (dk1 && lum(dk1) < .35) theme.ink = dk1; if (dk2 && lum(dk2) < .35) { theme.dark = dk1 && lum(dk1) < .2 ? dk1 : dk2; theme.dark2 = dk2; }
    if (a1) theme.accent = a1; if (a2) theme.accent2 = a2; }
  fs.mkdirSync(path.join(outDir, 'media'), { recursive: true });
  const q = s => /[:#"']|^\s|\s$/.test(s) ? JSON.stringify(s) : s;
  let md = `---\ntitle: ${q(meta.title)}\n` + (meta.author ? `author: ${q(meta.author)}\n` : '') + (Object.keys(theme).length ? 'colours_in_file:\n' + Object.entries(theme).map(([k, v]) => `  ${k}: "${v}"`).join('\n') + '\n' : '') + '---\n';
  if (Object.keys(theme).length) warnings.push('The colours found in the file are in deck.md under "colours_in_file". Check them against the real slides; rename that key to "theme" to use them.');
  let pictures = 0, withNotes = 0; const saved = {};
  slides.forEach((s, i) => {
    const out = [];
    if (s.title) out.push('# ' + s.title); else warnings.push(`Slide ${i + 1} has no title. Give it one in deck.md: the speaker view and screen readers use it.`);
    if (s.subtitle) out.push('## ' + s.subtitle);
    s.paras.forEach(p => out.push(p));
    s.lists.forEach(ps => out.push(ps.map(p => '- ' + p.text).join('\n')));
    s.tables.forEach(t => { if (t.length) out.push([t[0], t[0].map(() => '---'), ...t.slice(1)].map(r => '| ' + r.join(' | ') + ' |').join('\n')); });
    const pic = s.pictures.filter(p => /\.(png|jpe?g|gif|webp|svg)$/i.test(p.target) && files[p.target]).sort((a, b) => b.area - a.area)[0];
    if (pic) { if (!saved[pic.target]) { saved[pic.target] = path.basename(pic.target); fs.writeFileSync(path.join(outDir, 'media', saved[pic.target]), files[pic.target]()); pictures++; }
      out.push(`![${pic.alt.replace(/[\[\]]/g, '')}](media/${saved[pic.target]})`); if (s.pictures.length > 1) warnings.push(`Slide ${i + 1} has ${s.pictures.length} pictures; the largest was kept.`); }
    if (s.pictures.length && !pic) warnings.push(`Slide ${i + 1} has a picture in a format that cannot be used on the web (such as EMF). Export it as PNG and add it by hand.`);
    if (s.notes.length) { withNotes++; out.push('<!--\n' + s.notes.map(noteLine).join('\n').replace(/-->/g, '->') + '\n-->'); }
    if (!out.length) { out.push(`# Slide ${i + 1}`); warnings.push(`Slide ${i + 1} had no text this tool could read. It is in deck.md as an empty slide.`); }
    md += '\n' + out.join('\n\n') + '\n\n---\n';
  });
  md = md.replace(/\n---\n$/, '\n');
  fs.writeFileSync(path.join(outDir, 'deck.md'), md);
  if (repeated.size) warnings.push(`${repeated.size === 1 ? 'One picture is' : repeated.size + ' pictures are'} on many slides (a logo, most likely) and ${repeated.size === 1 ? 'was' : 'were'} left out.`);
  const bg = slides.filter(s => s.background).length; if (bg) warnings.push(`${bg} slides have a picture that fills the whole slide. Those were treated as backgrounds and left out.`);
  if (!withNotes) warnings.push('No slide has speaker notes. Without them the slides cannot follow what you say: write your lines in <!-- --> under each slide.');
  return { slides: slides.length, pictures, withNotes, warnings };
}
module.exports = { importPptx, unzip };
