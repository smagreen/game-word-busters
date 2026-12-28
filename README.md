# Word Busters

## ▶ [Play it now: wordbusters.aws-playground.net](https://wordbusters.aws-playground.net)

A word game on a hexagon board for the browser, built for a phone held upright first. Join touching letters to spell as many words as you can in 3 minutes. No server, no account: everything stays on the device.

Design: [docs/specs/2026-12-28-word-busters-design.md](docs/specs/2026-12-28-word-busters-design.md).

```sh
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run e2e        # browser tests (Playwright: Chromium, Firefox, iPhone and iPad WebKit)
npm run build      # typecheck + production build into dist/
npm run deploy     # build and publish to https://wordbusters.aws-playground.net
node scripts/check-live.mjs   # check the live site in three browsers
```

## Dictionary

`src/data/words.txt` is built from [SCOWL](http://wordlist.aspell.net) (licence: `public/dictionary-licence.txt`). To add or remove words, edit the lists in `data/` and run `node scripts/build-dictionary.mjs <unpacked SCOWL folder>`. `node scripts/measure-boards.ts` shows how wordy random boards are.
