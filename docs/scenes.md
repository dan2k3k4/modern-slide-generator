# Drawing your own scenes

Put a `scenes.js` beside `deck.md`. It is added to the built page after the layouts, so everything in `src/runtime/kit.js` is available.

```js
// draw on top of slide 5's own layout
overlay(5, (g, t, b, F) => {
  seg(g, 580, 720, 1340, 720, eio(pr(t, 1.6, 1.2)), { c: TH.accent2, lw: 6, head: false });
});

// replace slide 7's drawing completely
scene(7, (g, t, b, F) => {
  const y = lightBase(g, t, b);          // white page, accent dash, kicker and title; returns where content can start
  show(g, P(t, F(0), .6), () => box(g, M, y, 600, 300, { f: TH.card }));
});
```

A scene is `(g, t, b, F)`:

- `g` is a canvas 2D context scaled to **1920 x 1080**. `W`, `H` and the margin `M` (110) are given.
- `t` is seconds since the slide appeared.
- `b` is the slide: `b.content` (title, items, paragraphs, table, image, quote), `b.kicker`, `b.dark`, `b.index`.
- `F(k)` is the moment piece `k` appears: the time of the line carrying the `k`-th `{+}`.

Slides are addressed by number (`5`) or by the `id` in their head (`'pricing'`).

## The one rule

**A scene must draw the same picture for the same `t`.** The stage replays slides, jumps to their end, pauses them at a click and draws them twice (speaker and audience). So:

- No `Math.random()` and no `Date`. Use `rnd(i)` for a repeatable random number.
- No state kept between frames. Work everything out from `t`.
- For movement that never ends (drifting dots, a pulse), use `AMB`, a slow clock that stops when motion is reduced.

## Timing helpers

| | |
|---|---|
| `pr(t, t0, d)` | Raw progress 0..1 starting at `t0`, taking `d` seconds. |
| `P(t, t0, d)` | The same, eased out. Use it for opacity. |
| `eo(x)`, `eio(x)`, `eb(x)` | Ease out, ease in and out, overshoot. |
| `clamp`, `lerp` | The usual. |
| `typed(str, p)` | The first part of a string, for typing. |

## Drawing helpers

| | |
|---|---|
| `show(g, p, fn, dy)` | Run `fn` at opacity `p`, rising `dy` px into place. |
| `pop(g, p, cx, cy, fn)` | Run `fn` popping in around a point; `p` raw. |
| `T(g, text, x, y, o)` | Text. `o`: `s` size, `w` weight, `c` colour, `a` align, `mw` wrap width, `lh` line height, `h` box height to centre in. |
| `rich(g, runs, x, y, o)` | Text with bold runs in another colour: `[{ t: 'plain ' }, { t: 'bold', b: true }]`. |
| `fit(g, text, mw, lines, sizes, weight)` | The largest of `sizes` at which the text fits. |
| `measure(g, text, o)` | The height a wrapped text will take. |
| `box`, `pill`, `disc`, `rr` | Rounded box, pill with a label, circle with a label, rounded path. |
| `seg(g, x1, y1, x2, y2, p, o)` | A line or arrow that draws itself. |
| `outline(g, x, y, w, h, p, o)` | A dashed or solid outline that draws itself round a box. |
| `ring(g, x, y, w, h, p, o)` | One highlight pulse round a box. |
| `tick(g, cx, cy, r, p)` | A check mark that pops in. |
| `picture(g, name, x, y, w, h, o)` | A picture from the deck (`b.content.image.name`); `o.contain` to fit instead of fill. |
| `ghost(g, t, x, y, w, h, p, k)` | The faint outline of a box that has not arrived yet. |
| `darkBase(g, t, b)`, `lightBase(g, t, b)` | The two slide backgrounds. |

Colours come from the theme: `TH.accent`, `TH.accent2`, `TH.ink`, `TH.muted`, `TH.card`, `TH.line`, `TH.dark`, `TH.onDark`, `TH.mutedOnDark`.

## Reduced motion

`MV` is 1 normally and 0 when motion is reduced. `show` and `pop` already respect it. In your own movement, fade instead of travelling:

```js
const x = MV ? lerp(200, 900, eio(pr(t, 1, 1.5))) : 900;
```

## A new layout

`layout('name', (g, t, b, F) => ...)` adds a layout that any slide can ask for with `layout: name`. If it reveals pieces one at a time, they follow `F(0)`, `F(1)`, ... in the order of the `{+}` marks.

## Keep it readable

- Nothing smaller than 28 px. The back row is far away.
- Stay inside the margins (`M` from each edge).
- If the scene shows something the content does not say, write `alt:` in the slide's head so the description is true.
