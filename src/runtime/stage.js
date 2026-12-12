/* ---------- Stage: one state, shared by a speaker window and an audience window ---------- */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const TRMS = 900, KEY = 'slides-' + TALK.key;
  const PUBLIC = !!TALK.public;             // the version for a public website: slides only, no notes, nothing shared between windows
  const VIEW = PUBLIC ? 'public' : /^#?stage$/.test(location.hash) ? 'stage' : 'speaker';

  /* Everything about the slides (timings, where to wait, the speaker's rows) is worked out when the deck is built. */
  const B = TALK.beats;
  const isBackup = b => b.flags.includes('appendix');
  const MAIN = B.filter(b => !isBackup(b)), SLIDES = MAIN.length;
  const LAST = SLIDES - 1, BACKUP = LAST + 1, END = B.length - 1;      // backup slides come after the last slide
  B.forEach((b, i) => {
    b.t0 = 0;
    b.settle = (TALK.settle || {})[b.id] || [];       // how long the animation after each click takes, if it was measured
    const nx = B.slice(i + 1).find(x => x.start != null);
    b.sEnd = b.start == null ? null : (nx ? nx.start : TALK.scriptTotal);
  });

  /* ----- state: everything both windows need, derived from wall-clock time so they cannot drift apart ----- */
  const ME = Math.random().toString(36).slice(2);
  const mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let S = { rev: 0, i: 0, t0: 0, w0: Date.now(), run: true, stop: null, tr: 0, from: 0, black: false, builds: true, rm: mq.matches, epoch: Date.now(), enter: Date.now(), ck: { base: 0, since: null },
    g: 0,          // forward clicks are ignored until this moment: the reveal that the last click started is still animating
    guard: true,   // that protection is on
    qa: false };   // questions mode: every click shows a whole slide at once, nothing waits
  const validState = x => x && typeof x.rev === 'number' && typeof x.guard === 'boolean' && typeof x.i === 'number' && B[x.i] && typeof x.t0 === 'number' && typeof x.w0 === 'number' && x.ck && B[x.from || 0];
  if (!PUBLIC) try { const sv = JSON.parse(localStorage.getItem(KEY)); if (sv && validState(sv.S) && Date.now() - sv.S.rev < 3 * 3600e3) S = sv.S; } catch (e) { /* no stored state */ }
  if (PUBLIC) {                             // every slide is shown complete; "Play" runs its animation straight through
    const want = parseInt(location.hash.slice(1), 10), at = B.findIndex(b => b.slide === want && !b.flags.includes('appendix'));
    Object.assign(S, { qa: true, builds: false, guard: false, i: Math.max(0, at), run: false }); S.t0 = B[S.i].durEff;
  }
  const holdsOf = i => S.builds ? B[i].holdT : [];
  const tAt = n => { const b = B[S.i]; return S.run ? Math.min(S.t0 + (n - S.w0) / 1000, S.stop == null ? b.durEff : S.stop) : S.t0; };
  const waiting = n => S.run && S.stop != null && tAt(n) >= S.stop - 1e-6;
  const elapsed = n => (S.ck.base + (S.ck.since ? n - S.ck.since : 0)) / 1000;

  /* ----- talking to the other window: opener/child messages, a broadcast channel, and storage events ----- */
  let bc = null, peer = window.opener || null; const seen = { stage: 0, speaker: 0 };
  try { bc = new BroadcastChannel(KEY); bc.onmessage = e => recv(e.data); } catch (e) { /* not available here */ }
  window.addEventListener('message', e => { if (e.data && e.data.__deck === KEY) { if (e.source && e.source !== window) peer = e.source; recv(e.data); } });
  window.addEventListener('storage', e => { if (e.key === KEY && e.newValue) { try { recv(JSON.parse(e.newValue)); } catch (x) { /* ignore */ } } });
  function send(m) {
    if (PUBLIC) return;
    m.__deck = KEY; m.from = ME; m.role = VIEW;
    if (bc) try { bc.postMessage(m); } catch (e) { /* ignore */ }
    if (peer) try { if (!peer.closed) peer.postMessage(m, '*'); } catch (e) { /* ignore */ }
    if (m.type === 'state') try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) { /* ignore */ }
  }
  function recv(m) {
    if (!m || m.__deck !== KEY || m.from === ME) return;
    if (m.role === 'stage' || m.role === 'speaker') seen[m.role] = Date.now();
    if (m.type === 'nudge') return nudge();
    if (m.type === 'hello') send({ type: 'state', S });
    else if (m.type === 'state' && validState(m.S) && m.S.rev > S.rev) { const was = S.i; S = m.S; onState(was !== S.i); }
  }
  function commit(patch) {
    const was = S.i; Object.assign(S, patch); S.rev = Math.max(Date.now(), S.rev + 1);
    send({ type: 'state', S }); onState(was !== S.i);
  }

  /* ----- moving through the talk ----- */
  /* How long a forward click is held off after click number k on slide i (k = 0 is the slide arriving): until what it started has settled. */
  function guardMs(i, k, entering) {
    if (!S.guard || S.qa) return 0;
    const b = B[i], hs = holdsOf(i), from = k === 0 ? b.t0 : hs[k - 1], to = hs[k] == null ? b.durEff : hs[k];
    let s = (S.builds && b.settle[k] != null ? b.settle[k] : 1.2) + .15;
    s = Math.max(.6, Math.min(s, 3.5, Math.max(.6, to - from)));
    if (entering) s = Math.max(s, TRMS / 1000 + .2);
    return Math.round(s * 1000);
  }
  const guarding = n => S.guard && !S.qa && !S.black && n < S.g;
  function enterPatch(i, withTr) {
    const n = Date.now(), b = B[i], hs = holdsOf(i).filter(h => h > b.t0 + .01);
    return { i, t0: b.t0, w0: n, run: true, stop: hs.length ? hs[0] : null, tr: withTr && i !== S.i ? n : 0, from: S.i, black: false, enter: n, g: n + guardMs(i, 0, withTr && i !== S.i) };
  }
  /* force = Shift held: go on even though the animation has not finished. */
  function advance(force) {
    const n = Date.now();
    if (S.black) return commit({ black: false });
    if (S.qa || S.i >= LAST) {                   // after the talk: whole slides, and on past the last slide into the backup slides
      if (!force && n < S.g) { nudge(); send({ type: 'nudge' }); return; }      // a double press on arriving at the last slide must not skip it
      if (S.i < END) showEnd(S.i + 1); return;
    }
    if (!force && guarding(n)) { nudge(); send({ type: 'nudge' }); return; }
    if (S.stop != null) { const hs = holdsOf(S.i), k = hs.indexOf(S.stop), nx = k >= 0 ? hs[k + 1] : undefined; return commit({ t0: S.stop, w0: n, run: true, stop: nx == null ? null : nx, g: n + guardMs(S.i, k + 1, false) }); }
    const p = enterPatch(S.i + 1, true);
    if (S.i === 0 && !S.ck.since && S.ck.base === 0) p.ck = { base: 0, since: n };       // the timer starts with the first words
    if (S.i + 1 === LAST) p.qa = true;         // the talk is over: from here on, clicks page through whole slides
    commit(p);
  }
  let nudge = () => { };                      // the speaker window shows that a click came too early
  const showEnd = i => commit({ i, t0: B[i].durEff, w0: Date.now(), run: false, stop: null, tr: 0, from: i, black: false, enter: Date.now(), g: 0 });
  function back() { if (S.black) return commit({ black: false }); if (S.i === 0) return commit(enterPatch(0, false)); showEnd(S.i - 1); }
  const replay = () => commit(enterPatch(S.i, false));
  const jump = i => { if (!B[i]) return; if (S.qa) showEnd(i); else commit(enterPatch(i, true)); };
  function toggleTimer() { const n = Date.now(); commit({ ck: S.ck.since ? { base: S.ck.base + n - S.ck.since, since: null } : { base: S.ck.base, since: n } }); }
  function setBuilds(on) {
    const n = Date.now(), t = tAt(n), hs = on ? B[S.i].holdT.filter(h => h > t + .01) : [];
    commit({ builds: on, t0: t, w0: n, run: S.run || !on ? true : S.run, stop: S.run ? (hs.length ? hs[0] : null) : null });
  }

  /* ----- drawing ----- */
  function size(cv, cssW) {
    const px = Math.min(2880, Math.max(480, Math.round(cssW * Math.min(window.devicePixelRatio || 1, 2))));
    if (cv.width !== px) { cv.width = px; cv.height = Math.round(px * 9 / 16); }
  }
  function paint(cv, n) {
    const g = cv.getContext('2d'), k = cv.width / W, b = B[S.i];
    MV = S.rm ? 0 : 1; AMB = S.rm ? 0 : (n - S.epoch) / 1000;
    g.setTransform(k, 0, 0, k, 0, 0);
    if (S.black) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); return; }
    const p = S.tr ? (n - S.tr) / TRMS : 1;
    if (p < 1 && S.from !== S.i && B[S.from]) drawTransition(g, B[S.from], b, tAt(n), clamp(p)); else drawScene(g, b, tAt(n));
  }
  const label = b => (isBackup(b) ? 'Backup slide' : 'Slide ' + b.slide + ' of ' + SLIDES) + ': ' + b.title + (/[.?!:]$/.test(b.title) ? ' ' : '. ') + b.desc;
  let sayT = 0; const say = msg => { clearTimeout(sayT); sayT = setTimeout(() => { $('sr').textContent = msg; }, 150); };
  function fullscreen() {
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => { }); } catch (e) { /* refused */ }
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => { }); } catch (e) { /* not available */ }
  }

  /* ----- keys: the same in both windows ----- */
  let digits = '';
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const tag = e.target.tagName, field = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA', btn = tag === 'BUTTON' || tag === 'A';
    const k = e.key;
    if ((k === ' ' || k === 'Enter') && (btn || field)) return;        // let the focused control do its own thing
    if (field && k.length === 1) return;
    if (/^[0-9]$/.test(k)) { digits = (digits + k).slice(-2); noteDigits(); return; }
    if (k === 'Enter' && digits) { const want = +digits; digits = ''; noteDigits(); const i = B.findIndex(b => b.slide === want && !isBackup(b)); if (i >= 0) jump(i); e.preventDefault(); return; }
    if (k === 'Escape' && digits) { digits = ''; noteDigits(); return; }
    const low = k.length === 1 ? k.toLowerCase() : k;
    const go = () => advance(e.shiftKey);
    const map = { ArrowRight: go, ArrowDown: go, PageDown: go, ' ': go, Enter: go, n: go,
      ArrowLeft: back, ArrowUp: back, PageUp: back, p: back, Backspace: back,
      r: replay, b: () => commit({ black: !S.black }), '.': () => commit({ black: !S.black }), Home: () => commit(Object.assign(enterPatch(0, true), { qa: false })), End: () => showEnd(BACKUP), t: toggleTimer, f: fullscreen };
    const fn = map[low]; if (fn) { e.preventDefault(); fn(); }
  });
  function noteDigits() { if (VIEW === 'speaker') $('nextClick').dataset.go = digits; if (VIEW === 'speaker') renderNext(); }

  /* ----- audience window ----- */
  function bootStage() {
    document.body.classList.add('stage'); $('stageView').hidden = false; document.title = 'Slides';
    const cv = $('aud');
    const fit = () => { const w = Math.floor(Math.min(innerWidth, innerHeight * 16 / 9)); cv.style.width = w + 'px'; cv.style.height = Math.round(w * 9 / 16) + 'px'; size(cv, w); };
    window.addEventListener('resize', fit); fit();
    let idle = 0; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 2500); };
    window.addEventListener('mousemove', wake); wake();
    cv.addEventListener('dblclick', fullscreen);
    const hint = $('hint'); setTimeout(() => hint.classList.add('off'), 7000);
    document.addEventListener('fullscreenchange', () => { hint.classList.add('off'); fit(); });
    document.addEventListener('keydown', () => hint.classList.add('off'));
    onState = () => { cv.setAttribute('aria-label', label(B[S.i])); };
    onState();
    const loop = () => { paint(cv, Date.now()); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }

  /* ----- public website: one slide at a time, with its title and a text version underneath ----- */
  function bootPublic() {
    document.body.classList.add('public'); $('publicView').hidden = false;
    $('pTalk').textContent = TALK.meta.title || ''; $('pBy').textContent = [TALK.meta.author, TALK.meta.event, TALK.meta.date].filter(Boolean).join(' · ');
    const cv = $('pub'), sel = $('pSel');
    const fit = () => size(cv, cv.clientWidth || 640);
    window.addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe(cv); fit();
    sel.innerHTML = B.map((b, i) => '<option value="' + i + '">' + esc((isBackup(b) ? 'Backup' : b.slide) + '. ' + b.title) + '</option>').join('');
    sel.addEventListener('change', () => showEnd(+sel.value));
    $('pNext').addEventListener('click', () => advance(true)); $('pBack').addEventListener('click', () => { if (S.i > 0) showEnd(S.i - 1); });
    $('pPlay').addEventListener('click', () => commit(enterPatch(S.i, false)));
    cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); if (e.clientX - r.left < r.width / 3) { if (S.i > 0) showEnd(S.i - 1); } else advance(true); });
    onState = () => {
      const b = B[S.i], pos = B.filter((x, k) => k <= S.i && !isBackup(x)).length, main = B.filter(x => !isBackup(x)).length;
      $('pTitle').textContent = b.title; $('pDesc').textContent = b.desc; $('pSec').textContent = b.section;
      $('pCount').textContent = isBackup(b) ? 'Backup slide' : pos + ' of ' + main;
      $('pBack').disabled = S.i === 0; $('pNext').disabled = S.i === END; sel.value = String(S.i);
      cv.setAttribute('aria-label', label(b));
      try { history.replaceState(null, '', isBackup(b) || S.i === 0 ? location.pathname + location.search : '#' + b.slide); } catch (e) { /* file pages */ }
    };
    onState();
    const loop = () => { paint(cv, Date.now()); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }

  /* ----- speaker window ----- */
  let onState = () => { };
  let lineEls = [], curSeg = -2, child = null, st = { mode: 'full', ns: 22 };
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY + '-ui')) || {}); } catch (e) { /* defaults */ }
  const saveUi = () => { try { localStorage.setItem(KEY + '-ui', JSON.stringify(st)); } catch (e) { /* ignore */ } };
  const chips = it => (it.slow ? '<b class="chip sl">Slow</b>' : '') + (it.repeat ? '<b class="chip rp">Repeat</b>' : '');
  const lineText = it => st.mode === 'first' ? it.text.split(' ').slice(0, 3).join(' ') + ' …' : it.text;
  function buildNotes() {
    const b = B[S.i], main = !isBackup(b);
    $('nSec').textContent = b.section; $('nTitle').textContent = (main ? b.slide + '. ' : '') + b.title;
    const bd = [];
    if (b.cp) bd.push('<b class="chip cp">Checkpoint ' + b.cp + '</b>');
    if (b.flags.includes('word')) bd.push('<b class="chip wd">Word for word</b>');
    if (b.flags.includes('never')) bd.push('<b class="chip wd">Never cut</b>');
    if (b.tight) bd.push('<b class="chip wd">More words than time</b>');
    $('nBadges').innerHTML = bd.join(''); $('nCue').textContent = b.cue;
    $('notes').classList.toggle('cueOnly', st.mode === 'cue');
    let h = ''; lineEls = [];
    b.rows.forEach((r, n) => {
      const seg = S.builds ? b.holdT.filter(x => x <= r.t + 1e-6).length : 0;
      if (r.k === 'click') { if (S.builds) h += '<li class="clk" data-n="' + n + '" data-hold="' + r.hold + '"><b class="chip ck">Click</b></li>'; }
      else if (r.k === 'say') h += '<li class="say" data-n="' + n + '" data-seg="' + seg + '">' + chips(r) + esc(lineText(r)) + '</li>';
      else if (r.k === 'pause') h += '<li class="pzr"><b class="chip pz">' + (r.beat ? 'Beat' : 'Pause ' + r.sec + ' s') + '</b>' + esc(r.text || '') + '</li>';
      else if (r.k === 'head') h += '<li class="head">' + esc(r.text) + '</li>';
      else h += '<li class="' + r.k + '">' + esc(r.text) + '</li>';
    });
    $('lines').innerHTML = h; $('lines').querySelectorAll('[data-n]').forEach(el => lineEls.push(el));
    $('notes').scrollTop = 0; curSeg = -2;
    $('slideNo').textContent = main ? b.slide + ' of ' + SLIDES : 'Backup';
    $('slideWin').textContent = b.start == null ? (main ? 'before 0:00' : 'only if asked') : fmt(b.start) + ' to ' + fmt(b.sEnd);
    $('mirror').setAttribute('aria-label', 'On screen now. ' + label(b));
    // the slide after this one, complete
    const nb = S.i < END ? B[S.i + 1] : null, nc = $('nextCv'), g = nc.getContext('2d'), k = nc.width / W;
    g.setTransform(k, 0, 0, k, 0, 0); MV = 1;
    if (nb) { STILL = true; drawScene(g, nb, nb.durEff); STILL = false; $('nextTitle').textContent = (isBackup(nb) ? 'Backup: ' : nb.slide + '. ') + nb.title; nc.setAttribute('aria-label', 'Next slide. ' + label(nb)); }
    else { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); $('nextTitle').textContent = 'No more slides'; nc.setAttribute('aria-label', 'No next slide'); }
  }
  function renderNext() {
    const b = B[S.i], el = $('nextClick');
    if (digits) { el.innerHTML = 'Go to slide <b>' + esc(digits) + '</b>, then Enter'; return; }
    if (S.black) { el.innerHTML = 'Next click: <b>back to the slide</b>'; return; }
    if (S.stop != null) { const hi = b.holdT.indexOf(S.stop), row = b.rows.find(r => r.k === 'click' && r.hold === hi); el.innerHTML = 'Next click: <b>' + esc(row ? row.text : 'next reveal') + '</b>'; return; }
    const nb = B[S.i + 1];
    el.innerHTML = S.i < LAST ? 'Next click: <b>' + 'slide ' + nb.slide + '</b>' : (S.i === LAST ? 'Last slide. Leave it up for questions. A click goes on to the backup slides.' : S.i < END ? 'Next click: <b>backup: ' + esc(nb.title) + '</b>' : 'Last backup slide');
  }
  function tickUi(n) {
    const b = B[S.i], t = tAt(n), wait = waiting(n);
    const busy = guarding(n), done = !S.run || t >= b.durEff;
    const seg = S.builds ? b.holdT.filter(h => h < t - 1e-6).length : 0, key = seg + (wait ? .5 : 0) + (S.black ? 100 : 0) + (S.run ? 0 : 50) + (busy ? 1000 : 0) + (S.qa ? 2000 : 0) + (done ? 4000 : 0);
    if (key !== curSeg) {
      curSeg = key;
      lineEls.forEach(el => {
        if (el.classList.contains('clk')) { const hd = +el.dataset.hold; el.classList.toggle('done', hd < seg); el.classList.toggle('next', hd === seg && S.stop != null); }
        else { const sg = +el.dataset.seg; el.classList.toggle('done', S.builds && sg < seg); el.classList.toggle('later', S.builds && sg > seg); }
      });
      const first = lineEls.find(el => el.classList.contains('say') && +el.dataset.seg === seg);
      if (first && seg > 0) { const p = $('notes'), top = first.offsetTop - $('notesHead').offsetHeight - 70; if (first.offsetTop > p.scrollTop + p.clientHeight * .55 || top < p.scrollTop) p.scrollTop = Math.max(0, top); }
      const s = $('state');
      // one question answered at a glance: will a click count right now?
      s.className = 'chip st' + (S.black ? ' blk' : busy ? ' busy' : ' ready');
      s.textContent = S.black ? 'Black screen' : busy ? 'Wait: animating' : S.qa ? 'Questions mode: click freely' : wait ? 'Ready: waiting for your click' : done ? 'Ready: slide complete' : 'Ready: click when you have said it';
      $('next').classList.toggle('busy', busy);
      renderNext();
    }
  }
  let lastSec = -1;
  function clocks(n) {
    const sec = Math.floor(n / 1000); if (sec === lastSec) return; lastSec = sec;
    const b = B[S.i], e = elapsed(n), started = S.ck.since || S.ck.base > 0;
    $('elapsed').textContent = fmt(e) + (started && !S.ck.since ? ' ❙❙' : '');
    $('ckToggle').textContent = S.ck.since ? 'Pause timer' : (S.ck.base ? 'Resume timer' : 'Start timer');
    $('onSlide').textContent = fmt((n - S.enter) / 1000) + (b.sEnd != null ? ' / ' + fmt(b.sEnd - b.start) : '');
    const d = new Date(n); $('wall').textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const p = $('pace');
    if (!started) { p.textContent = 'Timer not started'; p.className = 'off'; }
    else if (b.start == null) { p.textContent = 'n/a'; p.className = 'off'; }
    else if (e < b.start - 10) { p.textContent = fmt(b.start - e) + ' ahead'; p.className = 'ahead'; }
    else if (e > b.sEnd + 10) { p.textContent = fmt(e - b.sEnd) + ' behind'; p.className = 'behind'; }
    else { p.textContent = 'On time'; p.className = ''; }
    const on = n - seen.stage < 2600, l = $('link');
    l.classList.toggle('on', on); const txt = 'Audience window: ' + (on ? 'connected' : 'not open'); if (l.textContent !== txt) l.textContent = txt;
  }
  function bootSpeaker() {
    $('speakerView').hidden = false;
    document.documentElement.style.setProperty('--ns', st.ns + 'px'); $('mode').value = st.mode;
    const mirror = $('mirror');
    onState = changed => {
      if (changed || !lineEls.length) { buildNotes(); if (changed) say((isBackup(B[S.i]) ? 'Backup slide: ' : 'Slide ' + B[S.i].slide + ': ') + B[S.i].title); }
      $('builds').checked = S.builds; $('rm').checked = S.rm; $('guard').checked = S.guard; $('qa').checked = S.qa; $('black').setAttribute('aria-pressed', String(S.black)); curSeg = -2; lastSec = -1;
    };
    const click = (id, fn) => $(id).addEventListener('click', e => { fn(e); if (e.detail > 0) e.currentTarget.blur(); });   // a mouse click must not leave the clicker's keys on a button
    click('next', e => advance(e.shiftKey)); click('back', back); click('restart', replay);
    click('black', () => commit({ black: !S.black }));
    click('ckToggle', toggleTimer); click('ckReset', () => commit({ ck: { base: 0, since: null } }));
    click('startOver', () => { S.qa = false; commit(Object.assign(enterPatch(0, false), { ck: { base: 0, since: null }, epoch: Date.now(), qa: false })); });
    $('builds').addEventListener('change', e => { setBuilds(e.target.checked); buildNotes(); e.target.blur(); });
    $('rm').addEventListener('change', e => { commit({ rm: e.target.checked }); e.target.blur(); });
    $('guard').addEventListener('change', e => { commit({ guard: e.target.checked, g: 0 }); e.target.blur(); });
    $('qa').addEventListener('change', e => { commit({ qa: e.target.checked, g: 0 }); e.target.blur(); });
    let nudgeT = 0;
    nudge = () => { const s = $('state'); s.classList.remove('nudge'); void s.offsetWidth; s.classList.add('nudge'); clearTimeout(nudgeT); nudgeT = setTimeout(() => s.classList.remove('nudge'), 700); };
    $('mode').addEventListener('change', e => { st.mode = e.target.value; saveUi(); buildNotes(); e.target.blur(); });
    const resize = d => { st.ns = Math.max(16, Math.min(38, st.ns + d)); document.documentElement.style.setProperty('--ns', st.ns + 'px'); saveUi(); };
    click('smaller', () => resize(-2)); click('bigger', () => resize(2));
    const openDlg = id => { const d = $(id); if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); } };
    document.querySelectorAll('dialog').forEach(d => { d.querySelectorAll('[data-close]').forEach(x => x.addEventListener('click', () => d.close ? d.close() : d.removeAttribute('open'))); d.addEventListener('click', e => { if (e.target === d && d.close) d.close(); }); });
    click('btnSetup', () => openDlg('dlgSetup')); click('btnKeys', () => openDlg('dlgKeys'));
    click('btnSlides', () => { document.querySelectorAll('#slideList button').forEach(el => el.classList.toggle('on', +el.dataset.i === S.i)); openDlg('dlgSlides'); });
    click('openAud', () => {
      let w = null; try { w = window.open(location.href.replace(/#.*$/, '') + '#stage', 'deck-audience', 'popup=yes,width=1280,height=720'); } catch (e) { /* blocked */ }
      if (w) { child = w; peer = w; setTimeout(() => send({ type: 'state', S }), 600); } else { $('openFail').hidden = false; openDlg('dlgSetup'); }
    });
    let h = '', sec = '';
    B.forEach((b, i) => { if (b.section !== sec) { sec = b.section; h += '<h3>' + esc(sec) + '</h3>'; }
      h += '<button type="button" data-i="' + i + '"><span class="n">' + (isBackup(b) ? '+' : b.slide) + '</span><span>' + esc(b.title) + (b.cp ? ' <b class="chip cp">Checkpoint ' + b.cp + '</b>' : '') + '</span><span class="tm">' + (b.start == null ? '' : fmt(b.start)) + '</span></button>'; });
    $('slideList').innerHTML = h;
    $('slideList').querySelectorAll('button').forEach(el => el.addEventListener('click', () => { $('dlgSlides').close(); jump(+el.dataset.i); }));
    const fit = () => size(mirror, mirror.clientWidth || 640);
    if (window.ResizeObserver) new ResizeObserver(fit).observe(mirror); fit();
    onState(true);
    if (S.rev && S.i > 0) say('Resumed at slide ' + B[S.i].slide);
    const loop = () => { const n = Date.now(); paint(mirror, n); tickUi(n); clocks(n); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    let firstRun = true; try { firstRun = !localStorage.getItem(KEY + '-seen'); localStorage.setItem(KEY + '-seen', '1'); } catch (e) { /* ignore */ }
    if (firstRun) openDlg('dlgSetup');
  }

  /* ----- start ----- */
  function boot() {
    if (VIEW === 'public') return bootPublic();
    if (VIEW === 'stage') bootStage(); else bootSpeaker();
    send({ type: 'hello' }); setInterval(() => send({ type: 'ping' }), 1000);
    window.addEventListener('hashchange', () => location.reload());
  }
  const names = Object.keys(IMAGES); let left = names.length;
  const ready = () => { if (document.fonts && document.fonts.load) Promise.all([400, 600, 700, 800].map(w => document.fonts.load(w + ' 40px Inter'))).then(boot, boot); else boot(); };
  if (!names.length) ready();
  names.forEach(nm => { const im = new Image(); im.onload = im.onerror = () => { IMG[nm] = im.naturalWidth ? im : null; if (--left === 0) ready(); }; im.src = IMAGES[nm]; });
  /* For the build's measuring script: draw slide i at scene time t on a small canvas, ambient motion frozen, and return its brightness per pixel. */
  let probeCv = null;
  function probe(i, t) {
    if (!probeCv) { probeCv = document.createElement('canvas'); probeCv.width = 320; probeCv.height = 180; }
    const g = probeCv.getContext('2d', { willReadFrequently: true }), mv = MV, amb = AMB; MV = 1; AMB = 0; STILL = true;
    g.setTransform(320 / W, 0, 0, 320 / W, 0, 0); drawScene(g, B[i], t); MV = mv; AMB = amb; STILL = false;
    const d = g.getImageData(0, 0, 320, 180).data, out = new Uint8Array(320 * 180);
    for (let k = 0; k < out.length; k++) out[k] = (d[k * 4] + d[k * 4 + 1] + d[k * 4 + 2]) / 3;
    return out;
  }
  /* For the slide-deck and PDF export: slide i at scene time t as a 1920 x 1080 still, ambient motion frozen. type and q as for toDataURL. */
  function still(i, t, type, q) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), mv = MV, amb = AMB; MV = 1; AMB = 0; STILL = true;
    drawScene(g, B[i], t); MV = mv; AMB = amb; STILL = false;
    return c.toDataURL(type || 'image/png', q);
  }
  window.__stage = { get S() { return S; }, B, tAt, waiting, advance, back, jump, seen, probe, still };
})();
