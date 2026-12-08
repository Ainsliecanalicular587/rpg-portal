# RPG Portal

A personal real-life progression tracker with an RPG interface. It's an offline-first phone web app (PWA) for iPhone and Android. All data stays on the device; nothing is uploaded.

## Folders
- `docs/`: the website itself (GitHub Pages publishes this folder). These are the files that get published.
- `tests/`: automated checks for the logic (saving, XP, quests, inventory, backups).
- `tools/stamp.mjs`: stamps the offline version so phones get the "New version ready" prompt.
- `original/`: the old V0.3 files, kept for reference only.

## Releasing a change
1. `node --test tests/core.test.mjs` (every test must pass)
2. `node tools/stamp.mjs`
3. Commit and push. GitHub Pages republishes `docs/` automatically.

## XP rules (v1)
Routine +10 (auto-approved if enabled), Notable +30 (needs a note), Milestone +100 (needs evidence and your approval).
Practice level comes from XP. Proven level only comes from evidence. Every rules change gets a new version and a changelog entry in `docs/core.js`.
