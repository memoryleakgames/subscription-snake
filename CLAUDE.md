# Subscription Snake

Studio-wide rules (stack, look, palette, tone, git) are in `../CLAUDE.md`. This file adds game-specific detail.
Repo `memoryleakgames/subscription-snake`, served by GitHub Pages at https://memoryleakgames.com/subscription-snake/.
`DESIGN.md` holds the design the owner approved on 4 Dec 2026; change it when the rules change.

## Layout
Classic scripts sharing `window.SubSnake`; load order audio, data, game, cancel, input, menus, main.
- `js/audio.js` – synthesized sound effects (`SubSnake.sound`), including looping hold music (`holdStart`/`holdStop`).
- `js/data.js` – the 15 subscriptions (`SUBS`: name, price, accent, icon), cancel-flow copy (`STEPS`, `REASONS`),
  LCD colours, 8x8 icons and the `sprite()` cache (whole-number scales only).
- `js/game.js` – rules, money, scoring and canvas drawing. Tuning constants at the top (`START_SPEED`, `MONTH`,
  `PAY`, `PRICE_UPDATE_EVERY` …). `subs[i]` rides on `snake[BASE + i]`; growth is a pending `grow` counter, so
  `snake.length + grow === BASE + subs.length`. `transpose()` mirrors the board when a phone rotates mid-run.
- `js/cancel.js` – the cancel window. Steps: "sure" first, then 1–3 of deal/hold/survey/link by price; time-based
  steps run off `update(dt)` so pausing pauses them.
- `js/main.js` – screens, HUD, layout, input, loop. Board is 24x14 on wide screens and 14x24 on tall ones; cell size
  `T` is the biggest whole px that fits. `body.side` = HUD in a side panel (phones held sideways), which also holds
  the cancel window; otherwise the HUD is on top and the cancel window covers the half of the board away from the head.
  Console helpers: `SubSnake.debug.month()` (billing day now), `SubSnake.debug.money(n)`, `.game`, `.cancel`.
- `js/input.js` (copy of `site/brand/input.js`) and `js/menus.js` (shared How to play and Settings dialogs): the same
  files in every game, so never edit them here alone. They own Esc, P, M, H, menus, focus, pausing on blur and
  controllers.
- `js/share.js` (copy of `site/brand/share.js`): the end-of-run "Share score" button. Same file in every game that has it.
- `tools/icon.html` → `icons/`, `social/card.html` → `images/social-card.png` (render with headless Edge; see each
  file's header; use a fresh `--user-data-dir`, Edge may write the PNG a few seconds after it returns).
  `social/card.html?shot` at 1200x675 = the home page picture.

## Notes
- Input is on `window`: a swipe anywhere outside buttons and the cancel window steers; a still tap (< 12 px) on the
  board cancels the subscription in or next to that cell. Touch screens get a 3-2-1 countdown on start and resume.
- The arcade link (corner mode) only shows on menus (`body.menu`), never over the board.
- Saved data: `localStorage` key `subsnake.best` (`{score, months}`), plus the studio-wide `ml.settings`. The old
  `subsnake.muted` is read once and carried over.
- Controller: the D-pad and stick always steer, even with the cancel window open. LB/RB (or Q/E, C) pick a
  subscription, then a button in the cancel window; the bottom button presses it; the right button closes the window.
- Large and TV text zoom the HUD and windows (`--ml-zoom`); `layoutNow()` sizes the board around them.
- Local server: launch config `subscription-snake` (port 8140) in `ClaudeCodeProjects/.claude/launch.json`.
