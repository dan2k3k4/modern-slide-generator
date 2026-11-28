'use strict';
/* Turns a deck (Markdown + pictures + an optional scenes.js) into self-contained HTML files. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { readDeck } = require('./deck.js');
const RT = path.join(__dirname, 'runtime');
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

function loadDeck(file) {
  const dir = path.dirname(path.resolve(file));
  const deck = readDeck(fs.readFileSync(file, 'utf8'));
  const images = {}, warnings = [];
  const embed = (src, where) => {
    if (/^(https?:)?\/\//.test(src)) { warnings.push(`${where}: "${src}" is a web address. Pictures must be files beside the deck, so the result works offline.`); return null; }
    const full = path.resolve(dir, src), mime = MIME[path.extname(full).toLowerCase()];
    if (!mime) { warnings.push(`${where}: "${src}" is not a picture type this tool knows (png, jpg, gif, webp, svg).`); return null; }
    if (!fs.existsSync(full)) { warnings.push(`${where}: the picture "${src}" was not found.`); return null; }
    const name = 'img_' + crypto.createHash('sha1').update(full).digest('hex').slice(0, 10);
    images[name] = `data:${mime};base64,` + fs.readFileSync(full).toString('base64');
    return name;
  };
  for (const b of deck.beats) {
    const where = b.slide ? `Slide ${b.slide}` : `Backup slide "${b.title}"`;
    if (b.content.image) { b.content.image.name = embed(b.content.image.src, where); if (!b.content.image.alt) warnings.push(`${where}: the picture has no description. Write one in the square brackets: ![what it shows](${b.content.image.src}).`); }
    if (b.tight) warnings.push(`${where}: more words than fit in ${b.dur} seconds at a comfortable pace (${b.words} words). It will run about ${Math.round(b.durEff - b.dur)} s over.`);
    if (b.layout === 'bullets' && b.content.items.length > 7) warnings.push(`${where}: ${b.content.items.length} bullets is a lot for one slide. Consider two slides.`);
    if (b.layout === 'cards' && b.content.items.length > 4) warnings.push(`${where}: the cards layout holds up to 4 cards; this slide has ${b.content.items.length}.`);
  }
  const scenesFile = path.join(dir, 'scenes.js');
  return { deck, images, warnings, scenes: fs.existsSync(scenesFile) ? fs.readFileSync(scenesFile, 'utf8') : '', dir };
}

function page(talk, images, scenes) {
  const rt = f => fs.readFileSync(path.join(RT, f), 'utf8');
  let html = rt('page.html');
  const rep = { '/*__FONTS__*/': '', '/*__CSS__*/': rt('page.css'),
    '/*__DATA__*/': 'const TALK=' + JSON.stringify(talk).replace(/</g, '\\u003c') + ';\nconst IMAGES=' + JSON.stringify(images) + ';',
    '/*__ENGINE__*/': [rt('kit.js'), rt('layouts.js'), scenes ? '/* ---------- This deck\'s own scenes ---------- */\n' + scenes : '', rt('stage.js')].join('\n'),
    '__TITLE__': esc(talk.meta.title || 'Slides') + (talk.public ? '' : ' (speaker view)'), '__LANG__': esc(talk.meta.lang || 'en') };
  for (const k in rep) { if (!html.includes(k)) throw new Error('page.html is missing ' + k); html = html.split(k).join(rep[k]); }
  return html;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function build(file, outDir) {
  const { deck, images, warnings, scenes } = loadDeck(file);
  const meta = Object.assign({}, deck.meta); const theme = meta.theme && typeof meta.theme === 'object' ? meta.theme : {}; delete meta.theme;
  const key = crypto.createHash('sha1').update(String(meta.title || file)).digest('hex').slice(0, 8);
  const talk = { meta, theme, key, beats: deck.beats, total: deck.total, scriptTotal: deck.scriptTotal };
  fs.mkdirSync(path.join(outDir, 'public'), { recursive: true });
  const present = path.join(outDir, 'present.html'), pub = path.join(outDir, 'public', 'index.html');
  fs.writeFileSync(present, page(talk, images, scenes));
  // the public version: the same slides without the script, cues and notes
  const open = JSON.parse(JSON.stringify(talk)); open.public = true; open.beats.forEach(b => { b.rows = []; b.cue = ''; });
  fs.writeFileSync(pub, page(open, images, scenes));
  return { deck, warnings, files: [present, pub] };
}
const fmt = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function report(deck) {
  const lines = ['  #  layout      time   words  pace  clicks  title'];
  for (const b of deck.beats) lines.push(`${String(b.slide == null ? '+' : b.slide).padStart(3)}  ${b.layout.padEnd(10)}  ${fmt(b.durEff).padStart(4)}  ${String(b.words).padStart(5)}  ${String(b.wpm || '').padStart(4)}  ${String(b.holdT.length).padStart(6)}  ${b.title.slice(0, 60)}${b.tight ? '   (over time)' : ''}`);
  lines.push(`Total ${fmt(deck.total)} for ${deck.beats.filter(b => b.slide != null).length} slides` + (deck.beats.some(b => b.slide == null) ? `, plus ${deck.beats.filter(b => b.slide == null).length} backup` : '') + '.');
  return lines.join('\n');
}
module.exports = { build, loadDeck, report };
