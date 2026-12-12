'use strict';
/* Opens a built deck in a headless browser and checks that it runs: no script errors, every slide draws something,
   clicks move through the reveals, and the public page carries no notes. Needs Playwright (npm i -D playwright). */
const path = require('path'), fs = require('fs');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('Playwright is not installed: skipping the browser checks.'); process.exit(0); }
const out = path.resolve(process.argv[2] || 'examples/hello/out'), shots = process.argv[3];
(async () => {
  const browser = await chromium.launch(); const errors = []; let failed = 0;
  const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed++; };
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.join(out, 'present.html')); await page.waitForFunction(() => window.__stage, null, { timeout: 15000 });
  await page.evaluate(() => { const d = document.querySelector('dialog[open]'); if (d) d.close(); });
  const info = await page.evaluate(() => window.__stage.B.map((b, i) => { const blank = window.__stage.probe(i, -30), full = window.__stage.probe(i, b.durEff); let n = 0; for (let k = 0; k < full.length; k++) if (Math.abs(full[k] - blank[k]) > 8) n++; return { id: b.id, layout: b.layout, holds: b.holdT.length, ink: +(100 * n / full.length).toFixed(1) }; }));
  info.forEach(s => ok(s.ink > 0.5, `${s.id} (${s.layout}) draws something: ${s.ink}% of the slide`));
  if (shots) { fs.mkdirSync(shots, { recursive: true }); for (let i = 0; i < info.length; i++) { const url = await page.evaluate(i => window.__stage.still(i, window.__stage.B[i].durEff), i); fs.writeFileSync(path.join(shots, info[i].id + '.png'), Buffer.from(url.split(',')[1], 'base64')); } }
  // click through with the guard overridden (Shift): one click per reveal, plus one per slide
  const main = await page.evaluate(() => window.__stage.B.filter(b => !b.flags.includes('appendix')).length);
  const expected = info.slice(0, main).reduce((a, s) => a + s.holds, 0) + main - 1;
  let clicks = 0; for (; clicks < 500; clicks++) { const at = await page.evaluate(() => window.__stage.S.i); if (at >= main - 1) break; await page.keyboard.press('Shift+ArrowRight'); await page.waitForTimeout(15); }
  ok(Math.abs(clicks - expected) <= info.slice(0, main).length, `reaches the last slide in ${clicks} clicks (about ${expected} expected)`);
  ok((await page.textContent('#slideNo')).startsWith(String(main)), 'the speaker view shows the last slide number');
  ok((await page.locator('#lines li').count()) > 0, 'the speaker view shows notes');
  const pub = await browser.newPage({ viewport: { width: 390, height: 800 } }); pub.on('pageerror', e => errors.push('public: ' + e.message));
  await pub.goto('file://' + path.join(out, 'public', 'index.html')); await pub.waitForFunction(() => window.__stage);
  ok(await pub.isVisible('#pNext') && !(await pub.isVisible('#speakerView')), 'the public page shows the slides and hides the speaker view');
  ok(await pub.evaluate(() => window.__stage.B.every(b => !b.rows.length && !b.cue)), 'the public page carries no notes');
  await pub.click('#pNext'); ok((await pub.textContent('#pCount')).startsWith('2 '), 'Next moves the public page on');
  ok((await pub.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'the public page fits a phone screen');
  const pdf = path.join(out, 'test-slides.pdf'), pages = await require('../src/pdf.js').exportPdf(out, pdf), bytes = fs.readFileSync(pdf);
  ok(bytes.slice(0, 5).toString() === '%PDF-' && (bytes.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) || []).length === info.length && pages === info.length, `the PDF has one page per slide (${info.length})`);
  fs.unlinkSync(pdf);
  ok(errors.length === 0, 'no script errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close(); process.exit(failed ? 1 : 0);
})();
