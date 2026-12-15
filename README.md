# danadana-web

Player site for Danadana, the football kick-up game. Back end and admin live in
`alexofio/bluetrain-portal`. Design: Claude Doc "Danadana — Game Design Document".

Status: stages 1 and 2. Practice mode, sign-up and sign-in by SMS code, display name, campaigns (a Draft campaign
shows "coming soon"; `?c=TEST` opens the test campaign for listed test numbers). No tokens or ranked rounds yet.

- `public/js/sim.js` — the round rules. Pure functions, shared with the server
  later so a score can be recomputed from seed + touch log.
- `public/js/game.js` — canvas game loop, input, touch log.
- `public/js/fx.js` — looks only: the football as a spinning sphere, dust, sand, grass and sparks, each scene's light and shadows.
- `public/js/scenes.js` — the three scenes (still in `public/img`, 10-second loop in `public/video`), advert slot positions, when moving scenes play, and the first player character (four pose pictures in `public/img/player-*.webp`).
- `public/js/i18n.js` — Kiswahili and English strings.
- `public/js/api.js` — calls to `/danadana/api/*`; the sign-in token stays on the device.
- `worker/index.js` — https and apex redirects, HSTS, and `/danadana/*` forwarded to the portal (PORTAL binding).
- `test/sim.test.mjs` — rules tests: `npm test`.

Run locally: copy `wrangler.jsonc` to `wrangler.local.jsonc` without `routes`, start the portal with `wrangler dev`
(port 8799), then `wrangler dev -c wrangler.local.jsonc --port 8798` here. Add `http://127.0.0.1:8798` to the
local `dd_settings.allowed_origins`. Practice mode alone runs from any static server on `public/`.
Local test hook: `?bot=25` plays 25 perfect touches (localhost only).

Deploy: connect this repo in Cloudflare Workers Builds once the zone danadana.co.tz is active in the account;
the custom domains in `wrangler.jsonc` then get their DNS records and certificates. Hidden from search engines
(`noindex` and `robots.txt`) until launch.

## Sound

`public/js/audio.js` plays the sounds in `public/audio/` (made in ElevenLabs, 15 Dec 2026) with Web Audio, started by the player's first tap.

- Touch sounds: `kick`, `head`, `bounce`, `trick`, `whistle`, and four marimba chimes `perfect-1..4` (lowest to highest) that a run of perfect touches climbs through.
- Background: four takes per scene, `amb-{mtaani,ufukweni,uwanjani}-{1..4}.mp3`. A round plays a take it did not have last time, from a random point. Each file is the loop plus its first 0.6 s again; the loop length lives in `audio.js`. Skipped on data-saver and 2G.
- The "Sauti" switch on the home screen turns it all off (`dd_sound`). Sound never touches the rules or the score.

## Player movement

`public/js/player.js` (looks only) moves the player: he waits in the `ready` stance, steps to where the ball will come down, picks a move for the touch and the nearer leg (pictures are mirrored), sinks before the touch and springs out of it.

- Pictures and their anchor points are in `scenes.js` `POSES` (`cx` body centre, `ax`/`sy` where the ball meets him). Moves per kind of touch are in `player.js` `MOVES` and `TRICKS`.
- The chosen move sets how high the ball is met (`Game.setUp`), so the ball always lands on the limb. Scoring never sees it.
- On data-saver or 2G only the four core pictures are fetched.

## Your player (skin tone and jersey colour)

The pictures are drawn once (tone 4, gold jersey). `scenes.js` recolours them on the phone for any other choice, using a mask per picture in `public/img/mask/` (0 nothing, 128 skin, 255 jersey; made by `tools` outside this repo from the pictures). Masks are fetched only when a player picks a non-default look. The choice is kept in `dd_avatar` and, when signed in, sent to `/me`.

Characters: `scenes.js` `SETS` holds four full sets of 18 pose pictures: the man (`img/player-*.webp`) and three women (`img/f-bun-*`, `img/f-afro-*`, `img/f-braids-*`), each with its masks. `setLook` switches the set; a phone fetches only the chosen character. Saved as `gender` + `hair` (`fade`, `cornrows`, `afro`, `braids`) with `tone` and `topColour`.

## Challenges between friends (free)

Home → "Changamoto na marafiki". A host starts a challenge and shares `/?ch=CODE`; up to five phones get the same ball
on the street. Live: the host starts everyone together and the last one juggling wins. Own time: one turn each within
24 hours, best score wins. No sign-in and no tokens: a player is this phone's device key with a nickname, as on the
free board. The page polls the portal (`/danadana/api/ch/*`); scores are counted there from the touch log.
