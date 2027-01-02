# Spec: Sjoelen Score Tracker, version 1

Terms in **bold** on first use are defined in [GLOSSARY.md](../../GLOSSARY.md).

Items marked † were filled in while writing this spec and were not discussed beforehand.

## Goal

An installable web app that keeps score for casual sjoelen on a real board. Several **Players** share one phone. The app calculates scores, names the winner and keeps the history. It works without internet, and all data stays on the device.

## Out of scope

Planned for a later spec:

- Entering counts after each **Sub-turn**
- Bonus discs (scores above 148)
- Charts and achievements

Not planned:

- Logins, passwords, or syncing between devices
- Playing sjoelen on screen
- Club competitions and rankings
- A special layout for tablets or laptops

## Scoring

The **Gates** are always shown in board order: 2, 3, 4, 1.

- A **Turn** is entered as four whole numbers, one per gate, each 0 or higher.
- The four numbers may add up to at most 30. Fewer is normal, because discs can miss.
- `sets` = the lowest of the four counts.
- `score` = `20 × sets` + the sum over the gates of `(count − sets) × gate value`.

| Gate 2 | Gate 3 | Gate 4 | Gate 1 | Discs | Score |
|---|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 | 0 |
| 1 | 1 | 1 | 1 | 4 | 20 |
| 2 | 2 | 2 | 2 | 8 | 40 |
| 3 | 5 | 4 | 2 | 14 | 59 |
| 0 | 10 | 10 | 10 | 30 | 80 |
| 0 | 0 | 30 | 0 | 30 | 120 |
| 7 | 7 | 9 | 7 | 30 | 148 (maximum) |

## Behaviour

### Players

- Add a player by name. Spaces at the start and end are removed, and an empty name is refused.
- Names must be unique, ignoring upper and lower case.†
- Renaming a player changes the name everywhere, including in old **Games**.†
- Removing a player hides them from the selection list and the players screen. Old games keep their name.
- A player in the unfinished game cannot be removed.†
- Adding a name that belongs to a removed player brings that player back, with their history.†
- Renaming to a removed player's name is refused.†

### Playing a game

1. Choose one or more players and the order they play in.† A player can be added from here.†
2. Choose the number of **Rounds**, from 1 to 10.† The default is 1.
3. In each round, every player takes one turn, in the chosen order. The screen shows whose turn it is, the round, and the score list.
4. Enter the four counts. The score and the number of discs left update while typing. Saving is blocked above 30 discs.
5. After the last turn, the app shows the ranking. This is a check step: turns can still be corrected here, and the game is only finished once confirmed.† From here, an extra round for all players can also be added, up to 10 rounds.

Rules:

- The game is saved after every turn, so closing the app loses at most the turn being typed.
- There is one unfinished game at a time. Home offers to continue it, and a new game can't start until it is finished or abandoned.
- Abandoning asks for confirmation and deletes the game. It does not count in history or statistics.
- Any saved turn can be corrected until the game is finished. After that, the only option is to delete the whole game, with confirmation.
- The player at the top of the score list wins, so the sorting decides whether the highest average or the best round wins. Players who are fully equal share the win.
- In the check step of a game with two or more rounds, each player can drop their own worst round, and undo it until the game is confirmed. The app picks the lowest score.
- A dropped round stays visible but doesn't count for the average, the winner or the player's statistics. Adding an extra round makes all rounds count again.
- The sorting chosen when the game is confirmed is stored with it, and sets the winner in history and statistics.
- A game with one player is allowed as practice. It has no winner.†

### Counting with the camera (beta)

- The score entry screen has a button to count with the camera, always marked "Bèta".
- The photo is taken from the playing side, with a camera screen inside the app. Without permission or a camera, the user can choose an existing photo; that is always possible.
- The app finds the scoring box in the photo by itself, fills in the four counts and shows the photo with the lines it used. The user checks and corrects the counts before saving; nothing is saved automatically.
- The camera screen also counts live. Lines follow the box, and each gate shows the most common of the last five counts, marked "steeds gelijk" when at least four agree and "wisselt nog" otherwise. A steady count can still be wrong. The user takes the counts over with a button and checks them as usual; the image they came from is treated like a photo.
- If live counting does not work on a device, taking a photo still does.
- When the app is not sure where the box is, or the user says the lines are wrong, the user drags four points to the inner corners of the box and the app counts again.
- Counting happens on the device. Photos are never uploaded.
- Saving the turn also keeps a smaller copy of the photo, without location data, with the corners, the camera's count and the saved counts. The user can choose not to keep it. No player names are stored with it.
- Settings shows the number of kept photos, exports them as a zip, and can delete them all. They are not part of the backup.
- The photos are kept in IndexedDB (`sjoelen:photos`), because localStorage is too small.

### Score list

Used during a game, in the result and in history.

- Each player shows only their average per round (one decimal) and best round. The total is not shown.
- Tapping a player opens a drop-down with the score and counts of each round.
- With two or more players, a button switches the order between average (default) and best round. Equal best rounds are ordered by average, and players without a turn come last.
- The button is also there in the result and history. Once a game is finished, it only changes the winner shown on that screen, not the stored one.

### History and statistics

- History lists finished games, newest first, with date, winner, and each player's average or best round, whichever decided the game. Opening one shows every turn.
- Each player has four statistics: games played, wins, average score per turn (one decimal), and best turn.
- Only finished games count. A shared win counts as a win for each winner.†
- Practice games count for games played, average and best turn, but never as a win.†
- Statistics are calculated from the games and never stored, so deleting a game corrects them automatically.

### Backup

- Export saves all data to `sjoelen-backup-YYYY-MM-DD.json`. Use the phone's share menu where it supports files, and otherwise a normal download.†
- Import checks the whole file first. If the file is invalid or from a newer app version, nothing changes and a message explains why.
- A valid import replaces all data on the device, after a warning that shows how many players and games will be lost and added.†

## Screens

| Screen | Contents |
|---|---|
| **Home** | Continue the unfinished game, or start a new one; links to the other screens |
| **New game** | Players, playing order, number of rounds |
| **Score entry** | Whose turn it is, four counts with − and + buttons and direct typing, live score, score list, sort button, correct an earlier turn, abandon |
| **Result** | Ranking and winner, correct a turn, drop the worst round, extra round, confirm, play again with the same players |
| **History** | Finished games, details, delete |
| **Players** | Add, rename, remove, statistics |
| **Settings** | Export, import, app version, how to install |

"Play again" is available once the game is confirmed.

Look and use:

- All visible text is in Dutch. Code, comments and file names are in English.
- Designed for a phone held upright, from 360 px wide.
- Large buttons (at least 48 × 48 px), high contrast, and scores readable from a step away.
- Never use colour as the only signal, and give every control a label for screen readers.

Dutch words: Player = speler, Game = spel, Round = ronde, Turn = beurt, Gate = poort, **Complete Set** = complete set.

## Data

Everything is stored as JSON under one localStorage key: `sjoelen:data`.

```ts
type GateCounts = [two: number, three: number, four: number, one: number];

interface AppData {
  schemaVersion: 1;
  players: Player[];
  games: Game[];          // finished games only
  currentGame: Game | null;
}

interface Player {
  id: string;             // crypto.randomUUID()
  name: string;
  removed: boolean;
}

interface Game {
  id: string;
  startedAt: string;      // ISO 8601
  finishedAt: string | null;
  playerIds: string[];    // playing order
  roundCount: number;
  winBy: 'average' | 'best'; // missing in older data: 'average'
  dropWorstFor: string[]; // player ids; missing in older data: none
  turns: Turn[];
}

interface Turn {
  playerId: string;
  round: number;          // from 1
  counts: GateCounts;     // the score is calculated, never stored
}
```

- **Shared address:** every GitHub Pages site under the same account shares localStorage. Only ever touch `sjoelen:data`, and never call `localStorage.clear()`.
- **Unreadable data:** never overwrite it. Show an error with the choice to download the raw data, import a backup, or start over after confirmation.†
- **Failed save:** if storage is full or blocked, show a clear message and keep the entered counts on screen.†
- **Two tabs:** reload the data when another tab changes it, using the browser's `storage` event.†
- **Data loss:** call `navigator.storage.persist()` where available. Safari can delete data from a site that isn't installed after about a week without use, and an installed iPhone app may not see data entered earlier in Safari. The install instructions therefore say: install first, then add players.†

## Technology

Compatibility was checked on 2026-12-28, using the versions current that day.

| Part | Choice |
|---|---|
| App | React 19 and TypeScript, built with Vite 8 |
| PWA | `vite-plugin-pwa` 2 |
| Navigation | React Router with `HashRouter`, because GitHub Pages can't redirect unknown addresses to the app |
| State | React's own context and reducer; no state library |
| Styling | CSS Modules; no component library |
| Tests | Vitest and React Testing Library |

Keep scoring, ranking and statistics as plain functions without React or localStorage. Only one module reads and writes localStorage.

### PWA

- The full app is cached on the first visit and then works offline, including fonts and icons. No external requests.
- When there is a new version, show a message with an update button. Never reload by itself during a game.
- The manifest has a name, `standalone` display, portrait orientation, and 192 px, 512 px and maskable icons. Add an Apple touch icon.

### Hosting

- GitHub Pages, at `https://<account>.github.io/sjoelen/`. On a free account the repository must be public.
- Set Vite's `base` to `/sjoelen/`, and the manifest's `start_url` and `scope` to match. Change all three if the repository gets another name.
- A GitHub Actions workflow runs the tests and the build, and publishes only if both pass.
- Never commit backup files, because they contain players' names. Add `sjoelen-backup-*.json` to `.gitignore`.

## Done when

1. All scoring examples above pass as automated tests, and counts above 30 discs are refused.
2. Automated tests cover ranking, shared wins, practice games, statistics, and rejecting invalid imports.
3. A game with 3 players and 2 rounds can be played from start to result, including correcting a turn.
4. Closing and reopening the app halfway through a game continues at the right turn.
5. Exporting, clearing the data and importing brings back the same players, games and statistics.
6. The published app installs on a phone and completes a game in flight mode.
