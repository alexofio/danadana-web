# danadana-web

Player site for Danadana, the football kick-up game. Back end and admin live in
`alexofio/bluetrain-portal`. Design: Claude Doc "Danadana — Game Design Document".

Status: stage 1, playable core. Practice mode only. No accounts, tokens or API yet.

- `public/js/sim.js` — the round rules. Pure functions, shared with the server
  later so a score can be recomputed from seed + touch log.
- `public/js/game.js` — canvas game loop, input, touch log.
- `public/js/scenes.js` — placeholder art for the three environments and the player.
- `public/js/i18n.js` — Kiswahili and English strings.
- `test/sim.test.mjs` — rules tests: `npm test`.

Run locally: `npx wrangler dev`, or any static server on `public/`.
Local test hook: `?bot=25` plays 25 perfect touches (localhost only).

Not deployed. The site stays hidden from search engines (`noindex`).
