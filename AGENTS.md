# Rules for agents

This is the code for Jiv's phone and PC app. His data is not here. It lives in the private repo `jivtesh/jiv2027`, in `data/`. Read that repo's `AGENTS.md` and `data/README.md` before you change how the app reads or writes a file.

## Never

- Never put Jiv's data, names from his lists, or any key or token in this repo. It is public.
- Never add scripts, fonts, images or requests from other sites. The page only talks to `api.github.com`. Keep the Content Security Policy as it is.
- Never add a service worker. A cached old app on his phone is worse than a slow load.

## The app

- One file: `index.html`. Keep it one file, with no build step.
- Text on screen: plain words, short sentences, sentence case, no em dashes, no hype words. One idea per screen. Show something he can tap.
- No guilt. Rest counts too. Don't add red warnings for things he hasn't done.
- He liked the House with lit windows and swiping through cards. A random spinner was rejected.

## The data rules the app keeps

- Never delete a row. To let something go, set `status` to `dropped`.
- Keep the header and column order. New columns are optional and go last.
- `log.csv` only grows.
- New ids are the date and a letter, like `20261211a`.
- One change, one commit, with a plain message: `Add idea: supper club`.
- Untouched lines stay byte for byte. Only the changed rows are rewritten.

## Before you commit

1. Run `npm test`. It must end with `ALL PASS`.
2. Add a test for new behaviour in `tests/app.test.mjs`. Use made-up data in the test, never his.
3. Raise `APP_VERSION` near the top of the script in `index.html`.
4. Changes go live on GitHub Pages about a minute after they reach `main`.
