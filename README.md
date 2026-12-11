# Jiv 2027 app

Jiv's lists on his phone and PC: quests, to-dos, ideas and big quests, with time guesses and a plan for tonight and the next weeks.

Open it: https://jivtesh.github.io/jiv2027-app/

## How it works

- The app is one file, `index.html`. No build step, no server.
- The lists are **not** here. They live as CSV files in the private repo `jivtesh/jiv2027`, folder `data/`.
- The app reads and changes those files through the GitHub API, with a key that only Jiv has. The key stays on his device.
- Every change in the app is one commit in `jivtesh/jiv2027`, with a plain message like `Done: Wash clothes`. A change waits five seconds first, so Undo works.
- When an agent changes the CSV files, the app picks it up within a minute and says what changed.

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
