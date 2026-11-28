/* This deck's own drawing, on top of the built-in layouts. Everything in src/runtime/kit.js can be used here.
   overlay(slide number or id, (g, t, b, F) => ...) draws over a slide; scene(...) replaces its drawing completely. */

// Slide 5: a line draws itself under the statement, then a small tick pops in.
overlay(5, (g, t) => {
  seg(g, W / 2 - 380, 720, W / 2 + 380, 720, eio(pr(t, 1.6, 1.2)), { c: TH.accent2, lw: 6, head: false });
  tick(g, W / 2, 800, 30, pr(t, 2.9, .5));
});
