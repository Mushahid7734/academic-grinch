# Academic Grinch

Checker rules for academic writing, fetched as JSON. Flags are prompts to check, not verdicts: passive voice, a sentence-initial *But*, singular *they*, present-tense reporting of still-true findings, and quoted spelling can all be correct in context. Each rule's `msg` and `fix` say where the nuance lies.

## True counts (version 2)

| Toggle | File | Rules | Checks |
| --- | --- | ---: | ---: |
| Grammar | `grammar.json` | 30 | 300 |
| Academic language | `academic-language.json` | 30 | 300 |
| Punctuation | `punctuation.json` | 30 | 300 |
| Spelling (GB/US) | `spelling.json` | 300 pairs | 300 |
| Style | `style.json` | 20 | 200 |
| Confusable words | `words.json` | 20 | 200 |
| Citations | `citations.json` | 20 | 150 |
| Character | `grinch-character.json` | 7 comments | 21 variants |

Totals: 150 rule objects, 300 spelling pairs, 1,750 checks. Checks sum the alternatives in each file; citations total 150 because its first six rules share 10 alternatives. Counts in each file's `meta` match its contents.

## Fetch and toggles

Fetch `manifest.json` first, then only the files whose toggles are on:

```js
const base = 'https://raw.githubusercontent.com/Mushahid7734/academic-grinch/main/';
const manifest = await (await fetch(base + 'manifest.json', {cache: 'no-cache'})).json();
for (const [key, toggle] of Object.entries(manifest.toggles)) {
  if (!toggle.default) continue; // respect the user's toggle state
  const data = await (await fetch(base + toggle.file)).json();
}
```

Rule files are `{meta, rules: [{tag, pattern, flags, msg, fix}]}`; build each check with `new RegExp(pattern, flags)`. `spelling.json` instead holds US/GB pairs, applied according to the chosen variety.

## Sample and free limit

`manifest.json` carries a sample paragraph that triggers every category, for a "try it" button; do not count the sample against the free limit. The free limit is 2,000 characters (about 350 words): check that much, and show a limit notice rather than silently truncating longer text.

## Character

`grinch-character.json` holds expressions, speech, one comment per category in `comments`, and three nuanced variants per category in `commentVariants` for rotation.
