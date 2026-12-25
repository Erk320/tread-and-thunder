# Tests of the web version

Run `npm install` and `npx playwright install chromium` in `web-version` first.

| Command | What it does |
|---|---|
| `node tests/rules.js` | 30 checks of the Frontline role rules |
| `node tests/cross.js` | Drives every tank over every bridge in both directions |
| `node tests/arena.js ffa` (or `tdm`) | Bot matches on all four maps, two difficulties |
| `node tests/bal.js dist mix scout,striker,titan,striker 50 12 250 normal zones "mix vs old" > a.txt` | Frontline matches for 50 seconds, sides swapped every match |
| `node tests/rep.js a.txt b.txt` | Adds up result files and prints win rates. `C=1` adds numbers per role |
