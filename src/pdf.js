'use strict';
/* Saves a built deck as a PDF: one 1920 x 1080 page per slide, each slide as it looks once all its pieces are in,
   backup slides last. No notes. Each page is a picture, so its text cannot be selected. Needs Playwright. */
const path = require('path'), fs = require('fs');

async function exportPdf(outDir, file) {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { throw new Error('The PDF export needs Playwright: npm i -D playwright && npx playwright install chromium'); }
  const page = path.resolve(outDir, 'public', 'index.html');
  if (!fs.existsSync(page)) throw new Error(`There is no built deck at ${page}. Run "slides build" first.`);
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage();
    await p.goto('file://' + page); await p.waitForFunction(() => window.__stage, null, { timeout: 15000 });
    await p.evaluate(() => document.fonts.ready);
    const shots = await p.evaluate(() => window.__stage.B.map((b, i) => window.__stage.still(i, b.durEff, 'image/jpeg', .9)));
    const doc = await browser.newPage();
    await doc.setContent('<!doctype html><style>@page{size:1920px 1080px;margin:0}body{margin:0}img{display:block;width:1920px;height:1080px}img:not(:last-child){break-after:page}</style>'
      + shots.map(s => `<img src="${s}">`).join(''), { waitUntil: 'load' });
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    await doc.pdf({ path: file, width: '1920px', height: '1080px', printBackground: true });
    return shots.length;
  } finally { await browser.close(); }
}
module.exports = { exportPdf };
