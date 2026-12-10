# The Academic Grinch

**Licence: free to use with attribution. Keep this credit and link to
https://www.authormasoncarter.com wherever the rules are used.**

> Rules by Mason Carter | Author (authormasoncarter.com)

The Academic Grinch is the free academic grammar checker on
[Mason Carter | Author](https://www.authormasoncarter.com/p/the-academic-grinch-angry-academic.html).
It checks spelling, grammar, academic register and style, explains every rule, and comments in a
manner your tutor is too polite to use. The page introduces the tool and offers one launch
button; the checker itself opens full screen within the browser. An animated grumpy professor
lives on the launch card and inside the checker, walks about, points his red pen at your
errors, steams when they are serious, and offers grudging praise when the writing is clean.

## How it is put together

The Blogger page stays light. It holds an introduction, a launch card with the professor and a
single "Launch Angry Academic Grinch" button, the FAQ, the credit line and structured data;
everything else lives in this repository and is served to the browser through jsDelivr.

| File | Purpose |
| --- | --- |
| `widget.html` | Page stub pasted into Blogger: introduction, launch card (professor, icon, launch button), FAQ, credit line and structured data for search engines, plus a tiny script that lazy loads the stylesheet and engine when the card approaches the screen. |
| `grinch.css` | All styles, scoped under `#grinch-app` and `.grinch-scope` (the launch card shares the character styles), including the character animations and the full screen and overlay layouts. |
| `grinch.js` | The engine and interface: rule matching, staged checking, Typo.js and LanguageTool wiring, DOCX marking, and the character state machine. Pure functions are exposed through a `module.exports` guard so Node tests can require the file. |
| `rules.json` | The rule book: word rules, pattern rules, insults, verdicts, idle and praise lines, and the checking narration. Carries the `_meta` attribution block. |
| `grinch-character.svg` | The original grumpy professor, hand coded as a shaded 2.5D cartoon SVG with separately animatable parts. Not based on any published character. |
| `test_rules.js` | Node test suite for the rules and matching engine. |
| `test_docx.js` | Node test suite for DOCX extraction and annotation. |

The stub loads `grinch.css` and `grinch.js` from
`https://cdn.jsdelivr.net/gh/Mushahid7734/academic-grinch@main/` when the launch card approaches
the screen, and `grinch.js` then fetches `rules.json` and `grinch-character.svg` from the same
base, so launching feels instant. Typo.js with its British or American dictionary, and JSZip,
load lazily from jsDelivr only when spell checking or a document upload needs them. If the rules
fetch fails, a small built in pocket edition keeps the tool working and a notice says so.

## Launching, full screen and closing

Clicking "Launch Angry Academic Grinch" opens the checker full screen within the browser using
the Fullscreen API. Where full screen is denied or unavailable, as on some mobile browsers, a
fixed overlay covering the whole viewport stands in, with its own Close button. The overlay
appears immediately on click and true full screen takes over when the browser grants it, so the
launch never waits on a permission. If the assets have not finished loading when the button is
clicked, the button shows a brief "Waking the Grinch..." loading state and the checker opens as
soon as the engine has initialised.

Esc or Close returns to the page. The text, results and settings are preserved exactly as left,
and relaunching restores the same session. Inside the overlay, a Full screen button offers the
true full screen mode; in true full screen, Esc and Close are the exits.

## Checking, in stages

Checking runs as a visible pipeline in real order: spelling, grammar, academic language, style,
then the optional LanguageTool deep check. Each stage narrates itself in the Grinch voice using
the `checkingLines` in `rules.json`, lights its stage dot, and renders that category of issues as
soon as it finishes. Typing checks run instantly with no theatrical delay; the explicit Check
button and document marking allow each stage a short minimum display so the narration can be
read. The narration never slows the actual check.

Controls: category toggles, a Grinch level slider (Mildly annoyed, Grumpy, Furious) controlling
the severity threshold and how far into the insult list he reaches, a British or American English
toggle, a demo paragraph, copy corrected text, and per issue Apply fix buttons and
lesson links back to the site. Stats show score, words, sentences, Flesch readability and issue
counts by category.

## Marking a Word document

Upload a `.docx` and the Grinch returns it marked, Turnitin style but for language:

1. JSZip opens the file in the browser and `word/document.xml` is read.
2. Paragraph text is extracted with a character offset map back to the original runs.
3. The same rule engine marks the text. LanguageTool joins in only while its box is ticked, and
   the interface says plainly that the text is sent to languagetool.org in that case.
4. A copy of the document is written back: each offending span is highlighted (spelling red,
   grammar yellow, academic language cyan, style green) and given a real Word comment authored
   by "The Academic Grinch", containing his comment, the rule explanation and the suggested fix.
   `word/comments.xml` is created if absent and registered in `[Content_Types].xml` and
   `word/_rels/document.xml.rels`. Existing comments are preserved and comment ids continue after
   them. Issues spanning several runs are split across runs with formatting preserved; an issue
   that cannot be mapped safely (for example inside a run carrying a footnote reference) is
   skipped in the file but still listed on screen.
5. The download is named `<original-name>-grinched.docx`.

The file itself never leaves the browser. Plain `.txt` uploads are also accepted and loaded into
the text area.

## The character

An original grumpy professor: round glasses, wild grey hair, bow tie, tweed jacket, red pen. The
SVG uses layered gradients for skin, hair, jacket and pen, rim light, cheek and nose highlights,
glossy eyes with catchlights, shaded jacket folds, and a soft ground shadow that scales with his
bob, giving a rounded 2.5D cartoon look with no WebGL and no external model files. Squash and
stretch sells the jumps, anger shakes and thumbs up, and a slight parallax shifts the head layer
further than the body as the pointer moves.

He appears twice: on the launch card, idling with an occasional speech bubble line and
reacting when hovered over or tapped, and inside the checker, where he does the marking.

States, driven by application events through CSS keyframes and a small state machine:

- **Idle:** breathing, blinking, occasional eyebrow raise, pen tapping, and every so often a
  short walk along the header and back with leg swing and bob. Idle lines appear in his speech
  bubble.
- **Typing:** head tilts as he watches the text, pen poised.
- **Checking:** walks with purpose, points the pen at the stage indicator, and the bubble carries
  the checking narration.
- **Angry:** on serious or numerous issues his face reddens, eyebrows slam down, steam puffs
  rise, and he shakes the pen while the bubble shows an insult.
- **Pleased:** thumbs up and a grudging praise line when the text is clean, the score is high, a
  fix is applied, or a marked document is downloaded.
- **Pointing:** clicking an issue card slides him to it, pen pointing, while the card pulses and
  the span is selected in the text area.

Manners: transform and opacity animation only, `requestAnimationFrame` for parallax, animation
pauses when the tab is hidden or the widget is off screen, `prefers-reduced-motion` is respected,
a Hide Grinch toggle is provided, and on mobile he shrinks and stays inside the widget bounds. If
the character SVG cannot be fetched, a simple inline fallback professor takes his place.

## Adding a rule

Edit `rules.json`. Two kinds of rule:

A word rule matches a whole word or phrase, case insensitively:

```json
{ "wrong": "seperate", "fix": "separate", "category": "spelling", "severity": 3,
  "message": "Spelling: the correct form is separate." }
```

Add `"apply": false` when the fix is a choice rather than a replacement (for example
"a lot of" to "much / many"), so no Apply fix button offers it literally. An optional
`lessonUrl` links the issue card to a lesson on the site.

A pattern rule is a JavaScript regular expression source with flags:

```json
{ "id": "discuss-about", "pattern": "\\b(discuss|discusses|discussed|discussing) about\\b",
  "flags": "i", "category": "grammar", "severity": 3,
  "message": "Discuss already means talk about.", "fixTemplate": "$1" }
```

`fixTemplate` supports `$1` to `$9` back references and `$0` for the whole match; an empty
string means delete the match. Severity runs 1 (style suggestion) to 3 (clear error). Categories
are `spelling`, `grammar`, `academic` and `style`. Keep every rule correct and low in false
positives: when in doubt, lower the severity or leave the rule out. Then run the tests.

Insults, verdicts, idle lines, praise lines, typing lines and checking lines also live in
`rules.json`. Sharp about the sentence, never cruel about the writer, no profanity, and no em
dashes anywhere.

## Versioning

`GRINCH_VERSION` at the top of `grinch.js` and in the `widget.html` stub selects the jsDelivr
reference. It ships as `main` for development. For production, tag a release (for example
`v1.0.0`) or pin a commit hash, and change that one constant in both places so readers get a
stable, cache friendly build. Do not add cache busting query strings; pinning is the cache
strategy.

## Tests

```bash
node test_rules.js
node test_docx.js
```

`test_rules.js` validates the structure of `rules.json` (attribution block, counts, every regex
compiles, no em dashes), then runs the real matcher from `grinch.js` against flawed sentences
that must be flagged and correct sentences that must stay clean, including edge cases such as
"a university", "an hour", "had had", and "Chapter 3".

`test_docx.js` builds a minimal `.docx` in memory, marks it with the real engine, writes the
result as a zip, reads it back, and verifies the comments part, highlight colours, balanced
comment range markers, formatting preservation across split runs, safe skipping of unmappable
issues, and that the document text is unchanged by marking.

## Privacy

Rule checks and the spelling dictionary run in the browser. Uploaded documents never leave the
device. The optional LanguageTool deep check sends the text to languagetool.org; untick it for a
fully offline check.
