# For AI coding assistants

This file tells you how to help someone make a deck with this tool. The person is preparing a talk. Your job is to get them slides that follow what they say, in their words.

## Commands

```sh
node bin/slides.js import talk.pptx -o talk    # PowerPoint to talk/deck.md + talk/media/
node bin/slides.js check talk/deck.md          # timing of every slide, and warnings
node bin/slides.js build talk/deck.md          # talk/out/present.html and talk/out/public/index.html
node bin/slides.js pdf talk/deck.md            # builds, then talk/out/slides.pdf (one page per slide, no notes; needs Playwright)
node test/browser.js talk/out shots            # needs Playwright: runs the deck, saves each slide as a PNG in shots/
```

Read `docs/format.md` before writing a deck and `docs/scenes.md` before writing a scene.

## The order of work

1. **Get the content in.** From a `.pptx`: run `import`. From an outline or a brief: write `deck.md` directly.
2. **Look at what you have.** After an import, read `deck.md` next to the original slides (render them to images if you can). The import flattens every slide to text, so check each one still makes its point.
3. **Fix the structure.** One point per slide. Give every slide a `# Title`. Merge loose fragments back into sentences. Split a slide with more than six bullets. Choose a `layout:` only where the automatic choice is wrong. Give every picture a description.
4. **Write or tidy the notes.** One spoken line per line. Mark with `{+}` the line on which each list item, card or row should appear. Add `[pause n]` where the room needs a moment and `> ` for notes to self.
5. **Run `check`.** Fix every warning or tell the person why it stays. If they have a time limit, compare it with the total.
6. **Build, then look.** Run the browser test with a shots folder and look at every picture. Check for text that overflows, items that overlap, and slides that are nearly empty.
7. **Only then consider custom scenes**, and only where a layout cannot carry the point: a diagram, a before-and-after, a number that counts up.

## What you must not do

- **Do not invent content.** No statistics, quotes, client names or claims the person did not give you. If a slide needs a fact you do not have, leave a `> ` note asking for it.
- **Do not rewrite their voice.** Notes are what they will say aloud. Fix typos; keep their wording and their jokes.
- **Do not add `{+}` everywhere.** A reveal is worth a click only when the room would otherwise read ahead of the speaker. Three or four per slide is a lot.
- **Do not hide problems.** If the talk is over time, or a slide has no notes, say so plainly.
- **Do not put the speaker's notes anywhere public.** `out/public/` is the version without them. `deck.md` and `out/present.html` contain the full script.

## Writing notes that time well

- A line's length is its time on screen. Short lines for short thoughts.
- `[slow]` for the sentence the talk is built around. It gets about half as much time again.
- `seconds:` in the head fixes a slide's length; the lines are spread across it. Leave it out to let the words decide.
- A `cue:` line is the slide in one breath. The speaker reads it when they lose their place.

## Writing a custom scene

- A scene is a function of time. Same `t`, same picture. No `Math.random()`, no `Date`, no state between frames.
- Tie every appearance to `F(k)` (the `{+}` marks) or to a fixed time after the slide starts. Never to the wall clock.
- Use the theme colours (`TH.*`) and the kit's helpers, so the scene matches the rest of the deck.
- Nothing under 28 px. Stay inside the margins.
- Respect `MV`: when it is 0, things fade in where they end up.
- If the scene shows more than the slide's text says, write `alt:` in the head.
- After adding a scene, run the browser test again and look at that slide's picture.

## Checking your work

Before you say a deck is ready:

- `node test/run.js` passes (if you changed the tool itself).
- `check` shows no warning you have not explained.
- The browser test passes and you have looked at every slide's picture.
- The public page shows the slides and no notes.
