# The game, built by Claude

A second look at the same lists. It is the house with rooms, plus a Plan tab where every open to-do is a block.

Open it: https://jivtesh.github.io/jiv2027-app/claude/

- It lives in this folder only. It does not touch the app at the root.
- It reads and writes the same files in the private repo `jivtesh/jiv2027`, with the same key, and uses the same columns.
- Its code is kept in `jivtesh/jiv2027` (`index.html`). The four files here are a published copy. To change it, change it there and run `tools/publish.sh`.
- Like the app at the root: no data, no names and no keys in here. The page talks to `api.github.com` and to nobody else.

To remove it, delete this folder.
