#!/usr/bin/env node
'use strict';
const path = require('path'), fs = require('fs');
const HELP = `modern-slide-generator

  slides build <deck.md> [-o <folder>]     Build the animated slides. Default folder: "out" beside the deck.
  slides check <deck.md>                   Print the timing of every slide and anything worth a second look.
  slides import <file.pptx> [-o <folder>]  Turn a PowerPoint file into a deck.md you can edit, with its pictures and notes.
  slides pdf <deck.md> [-o <file.pdf>]     Build, then save one page per slide as a PDF, without notes. Default: out/slides.pdf. Needs Playwright.

  out/present.html        speaker view; add #stage to the address for the audience window
  out/public/index.html   the slides without your notes, for putting on a website
  out/slides.pdf          from "slides pdf": the finished slides, one per page`;
function main(argv) {
  const [cmd, file, ...rest] = argv; const oi = rest.indexOf('-o'), out = oi >= 0 ? rest[oi + 1] : null;
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') return console.log(HELP);
  if (!file) throw new Error(`"${cmd}" needs a file. Run "slides help" to see the commands.`);
  if (!fs.existsSync(file)) throw new Error(`There is no file at ${file}.`);
  if (cmd === 'build' || cmd === 'check' || cmd === 'pdf') {
    const { build, loadDeck, report } = require('../src/build.js');
    if (cmd === 'check') { const r = loadDeck(file); console.log(report(r.deck)); r.warnings.forEach(w => console.log('! ' + w)); if (!r.warnings.length) console.log('Nothing to flag.'); return; }
    const dir = cmd === 'pdf' ? path.join(path.dirname(file), 'out') : out || path.join(path.dirname(file), 'out'), r = build(file, dir);
    console.log(report(r.deck)); r.warnings.forEach(w => console.log('! ' + w));
    r.files.forEach(f => console.log('Wrote ' + path.relative(process.cwd(), f) + ' (' + Math.round(fs.statSync(f).size / 1024) + ' KB)'));
    if (cmd === 'pdf') { const pdf = out || path.join(dir, 'slides.pdf');
      return require('../src/pdf.js').exportPdf(dir, pdf).then(n => console.log(`Wrote ${path.relative(process.cwd(), pdf)} (${n} pages, ${Math.round(fs.statSync(pdf).size / 1024)} KB)`)); }
  } else if (cmd === 'import') {
    const { importPptx } = require('../src/pptx.js');
    const dir = out || file.replace(/\.pptx$/i, '');
    const r = importPptx(file, dir);
    console.log(`Read ${r.slides} slides, ${r.pictures} pictures and notes on ${r.withNotes} slides.`);
    r.warnings.forEach(w => console.log('! ' + w));
    console.log('Wrote ' + path.join(dir, 'deck.md') + '. Next: slides build ' + path.join(dir, 'deck.md'));
  } else throw new Error(`"${cmd}" is not a command. Run "slides help" to see the commands.`);
}
Promise.resolve().then(() => main(process.argv.slice(2))).catch(e => { console.error('Could not finish: ' + e.message); process.exit(1); });
