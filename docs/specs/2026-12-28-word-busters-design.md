---
created: 2026-12-28
tags:
  - gaming
  - design
---
# Word Busters: Design

This spec goes with the "Word Busters" note in Steve's Obsidian vault, which holds the requirements and the answers to questions. The decisions log is in §13.

**(builder's call)** marks a default chosen during design, open to change. Everything else is agreed.

## 1. Intent

Word Busters is a word game on a grid of connected hexagons, each holding a letter. The player joins touching letters to spell English words against a 3-minute clock. It runs in the browser, built first for a phone held upright, and also plays well on an iPad or a desktop. Scores and progress are kept on the device. There is no server and no account.

## 2. Goals, non-goals, anti-goals

**Goals**
- Tracing a word feels fast and exact with a thumb, and the word so far is always readable.
- Every accepted word feels rewarding: animation, sound and points straight away.
- Every board is worth playing, with plenty of everyday words in it.
- The end of a game is interesting too: it shows the best words you missed.

**Non-goals (this version)**
- Accounts, online leaderboards, multiplayer, sync between devices.
- Word definitions, hints, languages other than English.

**Anti-goals: these count as failure even if everything else works**
- A drag that picks up a letter the player didn't mean, or that scrolls or zooms the page.
- Rejecting an everyday word, or listing a "missed" word that the game wouldn't accept.
- A target that can't be reached on the board dealt.
- Losing game time to a phone call or an animation.

## 3. Board and letters

### 3.1 Board
- A hexagon-shaped board of small hexagons, pointy side up. Each touches up to 6 others.
- **Sizes:** Small 19, Medium 24 (the default), Large 37. They are 5, 6 and 7 hexagons across the middle. Players found 37 too big as the default, so 61 was dropped (phase 3).
- The board doesn't change during a game.

### 3.2 Letters (builder's calls)
- Letters are picked at random, weighted by how often they occur in English words.
- No letter may appear much more often than its fair share: on a 37-letter board, at most 4 Es, 3 of any other letter, and 1 of the rare ones. (Added after phase 2: Steve met a board full of Es, Rs and Ts.)
- Q always comes as a **Qu** tile. It counts as two letters.
- The random generator is seeded, so the same seed always gives the same board.

### 3.3 Board check
- A solver finds every word on a board before it's shown. A board that fails the check is thrown away and the next one is tried.
- **To pass (builder's calls, tuned by measuring real boards in phase 1):**
  - vowels make up between 30% and 50% of the tiles
  - it holds at least three times as many everyday words as the word target, and never fewer than 55, 75 or 120 on a Small, Medium or Large board, which is a little above average
  - for a points target, its everyday words are worth at least three times the target
- The search is bounded. If no board passes, the best one tried is used, but never one on which the target can't be reached.

## 4. Play

### 4.1 Spelling a word
- **Drag:** press a letter, slide through touching letters, let go to submit.
  - Sliding back onto the previous letter removes the last one.
  - A letter is picked up only near the middle of its hexagon, so cutting a corner doesn't catch a neighbour **(builder's call)**.
- **Tap:** tap touching letters one at a time, then tap the last letter again to submit. Tapping any earlier letter in the word cuts it back to there **(builder's call)**.
- **Each hexagon can be used once per word.** All letters are available again for the next word.
- The word so far is shown large above the board, clear of the finger, with a line joining the chosen hexagons.

### 4.2 What counts
- A word of two letters or more that is in the dictionary (§6).
- Each word scores once per game, two-letter words included, even if it can be spelled by another route.

| Result | What the player sees |
|---|---|
| Accepted | tiles flash and pop, "+N" rises, chime |
| Already found | amber flash, "Already found", soft tick |
| Not a word | short shake, low bump; no penalty |

### 4.3 Clock
- Every mode is timed: **3 minutes**. The clock starts after a 3-2-1 count-in, and the board stays hidden until then **(builder's call)**.
- The last 10 seconds are marked by colour and a tick.
- A word being traced when time runs out is submitted as it stands **(builder's call)**.
- **Pause (builder's call):** the clock stops and the board is hidden when the player pauses, opens the menu, or leaves the app.

### 4.4 End card
- Score, words found, longest word, best-scoring word, and "New best!" when it applies.
- The words you found, and the best everyday words you missed. Tapping a missed word shows its path on the board.
- Play again (new board).

## 5. Scoring

- Add up the letter values, then multiply by the length multiplier. Round halves up.

| Letters | Value |
|---|---|
| A E I O U L N S T R | 1 |
| D G | 2 |
| B C M P | 3 |
| F H V W Y | 4 |
| K | 5 |
| J X | 8 |
| Z | 10 |
| Qu | 11 (10 + 1) |

| Length | 2–3 | 4 | 5 | 6 | 7+ |
|---|---|---|---|---|---|
| Multiplier | ×1 | ×1.5 | ×2 | ×3 | ×4 |

- **Worked examples:**
  - AT: 1 + 1 = 2
  - WORD: 4 + 1 + 1 + 2 = 8, × 1.5 = 12
  - GAME: 2 + 1 + 3 + 1 = 7, × 1.5 = 10.5, which rounds up to 11
  - HOUSE: 4 + 1 + 1 + 1 + 1 = 8, × 2 = 16
  - QUIZ: 11 + 1 + 10 = 22, × 1.5 = 33

## 6. Dictionary

- Built from **SCOWL**, which is free with a permissive licence. Its copyright notice ships with the game.
- British and American spellings are both accepted. Proper nouns, abbreviations, and words with apostrophes or hyphens are left out, and so are offensive words.
- **Two lists (builder's call):**
  - **Accepted:** a large list, used to judge the player's words.
  - **Everyday:** a smaller list of common words inside it, used for the board check and the "missed" words, so the game never taunts you with obscure ones.
- Two-letter words are checked by hand, because general word lists contain abbreviations at that length **(builder's call)**.
- A build script makes both lists from the source, with small add and remove lists in the repo for corrections.
- The dictionary is part of the site, so words are checked on the device. It loads before the first count-in.

## 7. Modes

| Mode | Goal | Record kept |
|---|---|---|
| **Most points** | highest score in 3 minutes | best score |
| **Most words** | most words in 3 minutes | most words |
| **Word target** | enough words within 3 minutes (table below) | fastest time |
| **Points target** | reach the points within 3 minutes | fastest time |
| **Daily challenge** | most points on the day's board | best daily score |
| **Relax** | no clock: find what you can, then Finish to see every everyday word missed | none |

- **Targets by board size** (Beginner / Easy / Hard / Expert). The points are about 7 a word:

| Board | Words | Points |
|---|---|---|
| Small | 5 / 10 / 20 / 30 | 30 / 70 / 140 / 200 |
| Medium | 5 / 15 / 25 / 40 | 40 / 100 / 175 / 275 |
| Large | 10 / 20 / 35 / 50 | 60 / 130 / 230 / 350 |

- A target game ends the moment the target is reached, as a win. If time runs out first, the card shows how close it was.
- Records are kept separately for each mode, level and board size.

### 7.1 Daily challenge
- One 24-letter (Medium) board a day, 3 minutes, most points. The player's local date is the seed, so everyone on the same version of the game gets the same board.
- **One attempt.** It counts as used once the board is revealed. Closing the app pauses it, and it can be finished later the same day.
- A daily left unfinished when its day ends is closed the next time the game is opened: its points count, without the bonus.
- Afterwards the daily shows the result, the missed words and a Share button. The shared text has the score, word count and longest word's length, but not the words **(builder's call)**.

### 7.2 Quitting
- A ✕ in the header, and Quit game on the pause card, stop the clock and ask: finish and see the words, quit to the menu, or keep playing.
- Daily and Relax games wait in the menu (one Relax game for each board size). Other games end there, and still earn XP and records.

## 8. XP, levels and badges (phase 4)
- Every game earns XP equal to its points, in every mode. Reaching a target adds 5, 25, 75 or 150 (Beginner to Expert). Playing the daily until the clock runs out adds 100. A game with no words earns nothing.
- Ten levels, from Letter Spotter to Word Buster at 50,000 XP, then a star for every further 10,000. Eighteen badges. The full lists are in `src/game/progress.ts`, as approved by Steve.
- Relax games earn XP, but don't count towards the badges for 25 words, 50 words or 300 points in a game **(builder's call)**.
- XP is a running total. Games finished since phase 3 count, except towards badges that need details not recorded then.

## 9. Look, sound and layout

**Phone, upright:**
```
┌──────────────────────┐
│ ⚙    2:14      ★ 186 │  menu, clock, best
│      84 pts · 9 words│
│                      │
│       H O U S E      │  word so far
│        ⬡ ⬡ ⬡ ⬡       │
│       ⬡ ⬡ ⬡ ⬡ ⬡      │
│      ⬡ ⬡ ⬡ ⬡ ⬡ ⬡     │  board: full width
│     ⬡ ⬡ ⬡ ⬡ ⬡ ⬡ ⬡    │  less margins
│      ⬡ ⬡ ⬡ ⬡ ⬡ ⬡     │
│       ⬡ ⬡ ⬡ ⬡ ⬡      │
│        ⬡ ⬡ ⬡ ⬡       │
│  house  word  at …   │  words found
└──────────────────────┘
```
- On wide screens the found words move to the side of the board.
- **SnapNine's style carried over:** raised, bevelled hexagon tiles lit from the top left, sitting in a sunken board, on a light background. Each tile shows its letter, with its value small in the corner.
- **Colour has a meaning:** resting tiles are one calm colour. Tiles in the word being traced light up and lift. The word doesn't change colour to show it's valid before it's submitted, so guessing isn't rewarded **(builder's call)**.
- **Accepted words "bust":** tiles pop and throw out fragments, then settle back. Longer words get a bigger burst and a banner. It never blocks the next word.
- **Sounds,** made in code: a note per letter that climbs as the word grows, a chime scaled to the word's length, a bump for a wrong word, ticks for the last 10 seconds, and an end-of-game sound. The switch is in the menu.
- **Themes (phase 4):** SnapNine's Lavender, Mint, Sand and Night.
- Reduced-motion settings are respected.

## 10. Saving

- Kept in localStorage, under versioned keys: the game in progress (board, words found, time left), records, settings, daily results, and finished-game totals for XP.
- An interrupted game reopens paused.
- A save that won't load starts afresh with a short notice, and never affects records or settings.

## 11. Technology, testing and hosting

- **Vite + TypeScript**, Canvas 2D board with HTML around it, the same as SnapNine. `game/` (board, solver, scoring, modes) is pure code with no DOM. The sound unlock, themes, saving, daily seed and deploy script are adapted from SnapNine.
- **Unit tests:** hexagon neighbours, path rules, scoring examples, duplicates, Qu, the solver against small boards with known answers, seeds, the clock and pausing, save round trip.
- **Browser tests:** Chromium, Firefox, iPhone and iPad (WebKit). A test hook sets the board and clock in test builds only.
- **Real iPhone check** before each phase is called done.
- **Hosting:** `https://wordbusters.aws-playground.net`, from a private S3 bucket `word-busters-aws-playground` (eu-west-2) behind CloudFront, with a certificate in us-east-1. It uses the shared games policy. After creating DNS records, wait for them to sync before looking up the name.
- The repo is private. The game itself is public to anyone with the address.

## 12. Phases

1. **Core game and first deploy:** board, letters, solver and board check, dictionary, drag and tap, scoring, the clock, Most points on the 37-letter board, a simple end card, the raised tile look, and the AWS setup.
2. **Look and feel:** bursts, banners, sounds, count-in, the full end card with missed words, wide screens.
3. **Modes and saving:** Most words, both targets, board sizes, pause and resume, records, menu, How to play, home-screen app.
4. **Daily challenge, themes, XP and Kudos.**

## 13. Decisions log

- 2026-12-28 (Steve):
  - A letter can be used once per word, and the board stays put.
  - Two-letter words are allowed in every mode, and each word scores only once.
  - Dictionary: SCOWL, British and American, with no proper nouns or offensive words.
  - Scoring as in §5.
  - 3 minutes for every timed mode. Word targets stay at 5, 10, 20 and 25, with no Medium.
  - The points target is timed too.
  - Daily: one 37-letter board, 3 minutes, most points, one attempt.
  - XP/Kudos in a later phase, kept on the device.
  - The repo is private.
- 2026-12-28 (Steve, after phase 2): boards had too many repeats of the same letters, so each letter is capped (§3.2).
- 2026-12-28 (Steve, phase 3): new word targets, after 28 words in one game. Hard was offered as 20–25 and is set to 25 (builder's call). Players found the 37-letter board too big.
- 2026-12-28 (phase 3, builder's calls):
  - Sizes are 19, 24 (default) and 37. Richer boards are picked, so every target works on every size.
  - The old best score counts as Most points on a Large board.
  - A game can be ended early, after a check, and still shows the results.
  - Finished games are kept on the device, ready for XP.
- 2026-12-28 (Steve): the targets were too low, after a player found 50 words on the Large board. They now go by board size, with 50 as Large Expert. The other numbers are builder's calls.
- 2026-12-28 (Steve): the daily challenge uses the 24-letter board, not 37.
- 2026-12-28 (Steve): levels, titles and badges approved as drafted, with about 250 games to the top level. It's called XP in the game. He also suggested a Relax mode with no clock and a Finish that reveals the words not found, and a clear way to quit, as it wasn't obvious in the iPhone app.
- 2026-12-28 (phase 4, builder's calls): how quitting treats each game (§7.2), no 100 XP for a daily ended early, and Sound moves into a Settings card with the colours.
- 2026-12-28 (Steve): the repo is now public. An About card like SnapNine's, opened from Settings: a description, the source code link, the dictionary credit, and the version (commit and build date).
