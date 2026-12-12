# The deck format

A deck is one Markdown file. Pictures sit beside it. An optional `scenes.js` beside it adds your own drawing.

## Front matter

The file starts with a block between two `---` lines. This first block always belongs to the deck, not to a slide.

```
---
title: The talk's title
author: Your Name
event: Where you give it
date: 12 March 2027
lang: en
pace: natural
theme:
  accent: "#E4572E"
---
```

| Key | Meaning |
|---|---|
| `title`, `author`, `event`, `date` | Shown on the title slide and on the public page. |
| `lang` | The language of the slides, for screen readers. Default `en`. |
| `pace` | `calm` (about 120 words a minute), `natural` (150), `fast` (190), or a number of words a minute such as `130`. Used where a slide has no `seconds`. |
| `theme` | Colours and font. Keys: `bg`, `ink`, `muted`, `accent`, `accent2`, `dark`, `dark2`, `onDark`, `mutedOnDark`, `card`, `line`, `font`. |

## Slides

Slides are separated by a line of three dashes. A slide can start with a head: `key: value` lines, closed by another `---`.

```
---
layout: cards
seconds: 45
kicker: The problem
---

# The slide's title
```

| Head key | Meaning |
|---|---|
| `layout` | `title`, `section`, `statement`, `bullets`, `cards`, `flow`, `image`, `quote`, `table`, `end`. Left out, it is chosen from the content. |
| `seconds` | How long you plan to spend on the slide. Left out, it is worked out from your notes. |
| `kicker` | A short line above the title. |
| `section` | The name of the part of the talk that starts here. Shown in the speaker view and the slide list. |
| `dark` | `true` or `false`: a dark or a light slide. |
| `cue` | A one-line reminder of the slide's point, shown above your notes. |
| `alt` | The slide's text description. Left out, it is built from the content. |
| `checkpoint` | A time such as `5:30` you want to have reached by this slide. |
| `backup` | `true` for a slide kept after the last one, for questions. |
| `id` | A name for the slide, for `scenes.js`. Default `s01`, `s02`, ... |

## Content

| You write | You get |
|---|---|
| `# Title` | The slide's title. `**bold**` words in it take the accent colour on dark slides. |
| `## Subtitle` | A line under the title (title, section and end slides). |
| A paragraph | Text. On a statement slide, the first paragraph is the statement. |
| A line ending in `\` | A line break inside a paragraph, as in Markdown. |
| `- **Lead** the rest` | A list item with a bold lead-in. `Lead: the rest` works too. |
| `1. First` | A numbered list: numbered cards or numbered bullets. |
| `> A quote` then `> — Who said it` | A quote slide. |
| A Markdown table | A table slide. The first row is the header. |
| `![What it shows](picture.png)` | A picture. The text in the brackets is its description. |

## Notes

Your notes go in an HTML comment anywhere on the slide.

```
<!--
cue: Where, who, what happens afterwards.
The good news is this.
[slow] One. Where does it run? {+}
> Count on your fingers.
[pause 2]
[beat]
-->
```

| You write | Meaning |
|---|---|
| A plain line | A line you say. Its length sets the timing. |
| `{+}` at the end of a line | The next piece of the slide appears with this line. On stage the slide waits for your click just before it. |
| `[slow]` | Say this line slowly. It gets about half as much time again. |
| `[repeat]` | A line you say twice. Marked in the speaker view. |
| `[pause 3]` | Three seconds of silence. Text after it is shown as what to do meanwhile. |
| `[beat]` | A short stop, under a second. |
| `> text` | A note to yourself. Not spoken and not timed. |
| `cue: text` | The slide's one-line reminder, as the first line. |

The pieces of a slide are its list items, its cards, its table rows after the header, or its picture and caption. They arrive in order, one for each `{+}`. If a slide has no `{+}` at all, everything arrives when the slide does.

## What gets built

| File | For |
|---|---|
| `out/present.html` | You. The speaker view; with `#stage` on the address, the audience window. |
| `out/public/index.html` | Everyone else. The slides with a text description of each, and no notes. |
