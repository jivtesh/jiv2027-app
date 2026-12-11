# Jiv 2027 app

Jiv's lists on his phone and PC, in the Morning Calm design.

Open it: https://jivtesh.github.io/jiv2027-app/

## The views

- **Next 3 days:** choose any starting date, add busy times, then tick "Times checked". Sleep and morning basics stay off the board.
- **Slot it in:** drag sticky notes into the gaps, or tap a note and choose a slot. A note that is too big offers a split or an explicit overbooking. Changed busy times never delete a note.
- **Sticky wall:** related groups first, with one group and at most six notes visible. Work, movement, relationships and other areas use the existing rooms and movement words in titles. Drag a note to override its group without changing its room. The View picker keeps the when, room and effort boards available. Changing an effort group sets 15, 45 or 120 minutes.
- **Year ahead:** estimated hours through 31 December, with recurring quests, planned notes and rest shown separately. It suggests a possible mix of the smallest known to-dos.

My time starts with editable guesses: wake at 08:00, bed at 23:00, 60 minutes for morning basics, 2 hours on weekdays and 4 on weekends for lists, and 25% kept for rest. Checked days use their mapped gaps instead of the daily allowance. Today's elapsed time is excluded. Recurring time is a projection of each quest's weekly rate over the remaining fraction of the year. Missing times are counted separately, never treated as a known zero. Challenge time covers the next step, not the whole goal.

Tap any note to edit its full title, short label, time, room, energy or "where I left off". Use the phone keyboard microphone or Windows voice typing in any text field. "One small win" offers an unfinished note of 20 minutes or less from the current filters. Finished moves add dots to the done tray, with brief confetti unless reduced motion is on.

The add buttons show To-do, Idea, Recurring quest and Challenge. Capture preserves the dictated text for review. One note becomes one item; there is no automatic AI extraction of several tasks from a long note. A recurring quest parked in Later stays in its CSV but is excluded from the root app's year-end recurring forecast.

## How it works

- The app is one file, `index.html`. No build step, no server.
- The lists are **not** here. They live as CSV files in the private repo `jivtesh/jiv2027`, folder `data/`.
- The app reads and changes those files through the GitHub API, with a key that only Jiv has. The key stays on his device.
- Every change in the app is one commit in `jivtesh/jiv2027`, with a plain message like `Done: Wash clothes`. A change waits five seconds first, so Undo works.
- When an agent changes the CSV files, the app picks it up within a minute and says what changed.
- Optional columns `slot_start`, `notes`, `short_title`, `energy`, `group`, `when` and `split_from` stay on the existing item rows. Busy times use `data/availability.csv`; planning preferences use `planner_*` keys in `data/settings.csv`. Nothing is copied into a second task list.
- Busy times and split notes have Undo. Removing a busy time sets its status to `dropped`; it never deletes a row. Splitting preserves the total minutes and links the second note to the first.
- The separate game under `claude/` is unchanged. It preserves columns it does not use, and both pages share the private CSV files.

## Make a key (once per device)

The app's first screen has a "Make a key" button that fills in most of GitHub's form. Under **Repository access**, pick **Only select repositories** and choose `jiv2027`. Contents is already set to read and write. Copy the key and paste it into the app.

To lock a device, tap the Saved pill, then "Lock this device". If a phone is lost, delete its key on GitHub: Settings, Developer settings, Personal access tokens, Fine-grained tokens.

## Is it safe?

- This repo is public so GitHub Pages can host it for free. It holds code only, no data and no keys.
- The data repo stays private. Without a key, the app shows an empty setup screen.
- Each key only reaches `jiv2027`, only its contents, and expires after a year.
- The page only talks to `api.github.com` (see the Content Security Policy in `index.html`) and loads nothing from other sites.

## Tests

```
npm install
npx playwright install chromium
npm test
```

The last line should say `ALL PASS`. The test runs the page against a stand-in GitHub with made-up data, so it never touches the real lists.

To check a complete local CSV dataset without sending it to GitHub, set `DATA` to that folder before running the tests. Set `SHOTS` to a folder outside this public repository to save screenshots. Never commit personal data or those screenshots.
