# modern-slide-generator

Write your slides and what you plan to say in one Markdown file. Get animated slides that reveal each point as you reach it, a speaker view with your lines and a clock, and a public page without your notes.

The result is plain HTML files with everything inside them. They open in any browser, offline, with nothing installed on the laptop you present from.

It needs Node 18 or newer and has no dependencies.

## Try it

```sh
node bin/slides.js build examples/hello/deck.md
```

Open `examples/hello/out/present.html`. That is the speaker view. Press **Open audience window**, or open the same file with `#stage` at the end of the address, and put that window on the projector. The arrow keys or a clicker work in either window.

`examples/hello/out/public/index.html` is the version for a website: the same slides, without your script.

`node bin/slides.js pdf examples/hello/deck.md` also saves `examples/hello/out/slides.pdf`: every slide as it looks once all its pieces are in, one per page, without notes, for handing out after the talk. The pages are pictures, so their text cannot be selected. It needs Playwright (`npm i -D playwright && npx playwright install chromium`).

## Start from a PowerPoint file

```sh
node bin/slides.js import talk.pptx -o talk
node bin/slides.js build talk/deck.md
```

The import reads titles, text, tables, pictures and speaker notes into `talk/deck.md`. It does not copy positions, fonts or animations: the layouts and the timing are worked out again from the content. Expect to tidy the result. Slides built from many loose text boxes come through as a list of fragments, and need a human or an AI assistant to turn them back into a point.

## What a deck looks like

```markdown
---
title: Slides that move when you speak
author: Your Name
---

# Slides that **move** when you speak

<!--
Hello. This deck was written as a text file.
-->

---
seconds: 28
kicker: The problem
---

# Most slides do one of two things

1. **Show everything at once** and the room reads ahead of you
2. **Animate everything** and you spend the talk clicking

<!--
Most slides do one of two things.
They show everything at once, and the room reads ahead of you. {+}
Or they animate everything, and you spend the talk clicking. {+}
[pause 2]
-->
```

Slides are separated by `---`. Your notes go in an HTML comment, one spoken line per line. A `{+}` at the end of a line means the next piece of the slide appears as you say it. On stage the slide waits for your click just before that line, so it never runs ahead of you.

The length of each line sets the timing, so a slide with more to say stays up longer. `slides check deck.md` prints the timing of every slide and flags the ones with more words than time.

The full format is in [docs/format.md](docs/format.md).

## Layouts and your own drawing

A slide's layout is chosen from what is on it: a numbered list of short points becomes cards, a longer list becomes bullets, a table becomes a table, a single sentence becomes a statement. Set `layout:` in the slide's head to choose one yourself: `title`, `section`, `statement`, `bullets`, `cards`, `flow`, `image`, `quote`, `table`, `end`.

When a layout cannot carry the point, put a `scenes.js` beside the deck and draw on the slide yourself. Every slide is a function of time on a 1920 x 1080 canvas, so it can be paused, replayed and shown complete. See [docs/scenes.md](docs/scenes.md) and `examples/hello/scenes.js`.

## Using it with an AI assistant

The tool calls no AI service and needs no key. [AGENTS.md](AGENTS.md) tells a coding assistant (Claude Code, Cursor and the like) how to turn a PowerPoint file or a rough outline into a good deck with this tool: what to fix after an import, how to write the notes and mark the reveals, when a custom scene is worth it, and how to check the result.

## On stage

- **Speaker view**: your lines for the slide, with a marker where each click falls; elapsed time and whether you are ahead or behind; the slide after this one.
- **Clicks**: a slide plays its opening, then waits at each reveal. A click while the last reveal is still animating is ignored, so a double press cannot skip anything. Shift with the key goes on anyway.
- **After the last slide** every click shows a whole slide at once, and backup slides follow.
- **Keys**: arrows, Space or Page Down to go on; B for a black screen; a number then Enter to jump; F for full screen.

Both windows must be open in the same browser on the same computer. They keep in step by themselves.

## Accessibility

Each slide carries a text description, taken from its content or from `alt:` in its head. The speaker view and the public page pass an automated WCAG 2.2 AA check (axe). "Reduce motion" replaces movement with fades, and the system setting is followed. The slides are drawn on a canvas, so the text on them is not selectable; the description is what screen readers get.

## Tests

```sh
node test/run.js                          # the reader, the timing, the builder and the importer
node test/browser.js examples/hello/out   # runs a built deck in a browser; needs Playwright
```

## What is not here yet

- A rehearsal player that runs the talk at script pace with a voice-over
- Export to PowerPoint
- Fonts built into the file (the slides use the fonts on the computer; set `font:` in the theme)
- QR codes, video and recorded demos as slide content
- Measuring each animation to tune how long early clicks are ignored (it uses a fixed time)

## Where it comes from

The engine was written for one conference talk and then pulled out of it. The talk's own slides, script and branding are not in this repository.

## Licence

None chosen yet. Until a licence file is added, nobody else has permission to reuse this code.
