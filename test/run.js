'use strict';
/* Checks that need nothing but Node: the deck reader, the timing, the builder and the PowerPoint importer. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { readDeck } = require('../src/deck.js'), { build } = require('../src/build.js'), { importPptx } = require('../src/pptx.js');
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok   ' + name); };

const deck = readDeck(`---
title: Test
---
# Hello **world**
## Sub

<!--
cue: Say hello
Hello everyone.
-->
---
seconds: 30
kicker: Three things
---
# Three questions
1. **Where does it run?** Country and law
2. **Who can see it?** Operator and access
3. **What happens after?** Retention

<!--
The good news is this.
[slow] One. Where does it run? {+}
Two. Who can see it? {+}
> count on your fingers
[pause 2]
Three. What happens afterwards? {+}
-->
---
A single **big** statement.
---
backup: true
---
# Glossary
| Term | Meaning |
|---|---|
| A | b |
---
# After the backup
- one
- two
`);
const [s1, s2, s3, s4, bk] = deck.beats;
test('front matter and slide count', () => { assert.strictEqual(deck.meta.title, 'Test'); assert.strictEqual(deck.beats.length, 5); });
test('layouts are chosen from the content', () => assert.deepStrictEqual(deck.beats.map(b => b.layout), ['title', 'cards', 'statement', 'bullets', 'table']));
test('backup slides go last and have no number', () => { assert.strictEqual(bk.title, 'Glossary'); assert.strictEqual(bk.slide, null); assert.strictEqual(s4.slide, 4); });
test('a head sets the length and the kicker', () => { assert.strictEqual(s2.dur, 30); assert.strictEqual(s2.kicker, 'Three things'); });
test('list items split into a lead and the rest', () => assert.deepStrictEqual(s2.content.items[0], { lead: 'Where does it run?', text: 'Country and law' }));
test('each {+} brings in one piece, in order', () => { assert.strictEqual(s2.fragT.length, 3); assert.ok(s2.fragT[0] < s2.fragT[1] && s2.fragT[1] < s2.fragT[2]); });
test('the stage waits just before each reveal', () => { assert.strictEqual(s2.holdT.length, 3); s2.holdT.forEach((h, i) => assert.ok(Math.abs(s2.fragT[i] - h - 0.35) < 0.011)); });
test('a pause takes its seconds', () => { const rows = s2.rows.filter(r => r.k !== 'dir' && r.k !== 'click'); const p = rows.findIndex(r => r.k === 'pause'); assert.ok(Math.abs(rows[p + 1].t - rows[p].t - 2) < 0.011); });
test('a slow line gets more time than a normal one of the same length', () => { const d = readDeck('# A\n<!--\n[slow] one two three four five\none two three four five\nend\n-->'); const r = d.beats[0].rows; assert.ok(r[1].t - r[0].t > r[2].t - r[1].t); });
test('directions are kept but not timed', () => { assert.ok(s2.rows.some(r => r.k === 'dir' && r.text === 'count on your fingers')); assert.strictEqual(s2.words, 19); });
test('the cue line is read from the notes', () => assert.strictEqual(s1.cue, 'Say hello'));
test('bold words survive in the title', () => assert.ok(s1.content.titleRich.some(r => r.b && r.t === 'world')));
test('every slide gets a text description', () => deck.beats.forEach(b => assert.ok(b.desc.length > 0 || b.layout === 'title')));
test('too many words for the time is flagged', () => { const d = readDeck('---\ntitle: T\n---\n---\nseconds: 5\n---\n# A\n<!--\n' + 'word '.repeat(60) + '\n-->'); assert.ok(d.beats[0].tight && d.beats[0].durEff > 5); });
test('mistakes are explained', () => { assert.throws(() => readDeck('---\ntitle: T\n---\n---\nlayout: nope\n---\n# A'), /no layout called "nope"/); assert.throws(() => readDeck('# A\n<!--\n[shout] hi\n-->'), /not a cue/); });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-'));
test('the example deck builds, and the public page has no notes', () => {
  const r = build(path.join(__dirname, '..', 'examples', 'hello', 'deck.md'), tmp);
  const speaker = fs.readFileSync(r.files[0], 'utf8'), pub = fs.readFileSync(r.files[1], 'utf8');
  assert.ok(speaker.includes('The first question takes five seconds to arrive')); assert.ok(!pub.includes('The first question takes five seconds to arrive'));
  assert.ok(pub.includes('"public":true')); assert.ok(speaker.includes('overlay(5')); assert.deepStrictEqual(r.warnings, []);
});
test('a PowerPoint file becomes a deck that builds', () => {
  const r = importPptx(path.join(__dirname, 'fixtures', 'sample.pptx'), path.join(tmp, 'imported'));
  const md = fs.readFileSync(path.join(tmp, 'imported', 'deck.md'), 'utf8');
  assert.strictEqual(r.slides, 3); assert.strictEqual(r.withNotes, 2);
  assert.ok(md.includes('# A small test deck')); assert.ok(md.includes('- Second point')); assert.ok(md.includes('| Beta & Co | 2 |'));
  assert.ok(md.includes('[pause 2]')); assert.ok(md.includes('> look at the room')); assert.ok(md.includes('cue: Three points, one breath each.'));
  const d = readDeck(md); assert.deepStrictEqual(d.beats.map(b => b.layout), ['title', 'bullets', 'table']);
});
console.log(n + ' checks passed.');
