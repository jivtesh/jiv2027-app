# The game, built by Claude

A second look at the same lists. It opens on a paper page with everything open. From there: plan the next days, pick what to do when there is time, sort to-dos, and keep the next step of each one. The house with rooms is still there.

Open it: https://jivtesh.github.io/jiv2027-app/claude/

- It lives in this folder only. It does not touch the app at the root.
- It reads and writes the same files in the private repo `jivtesh/jiv2027`, with the same key, and uses the same columns. Busy times, placed notes and the start of the day are shared with the app at the root: `availability.csv`, `when` with `slot_start`, and the `planner_*` settings.
- Its code is kept in `jivtesh/jiv2027` (`index.html`). The four files here are a published copy. To change it, change it there and run `tools/publish.sh`.
- Like the app at the root: no data, no names and no keys in here. The page talks to `api.github.com` and to nobody else.

To remove it, delete this folder.
