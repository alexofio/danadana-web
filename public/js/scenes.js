// The three places to play. Each is a still picture with a short looping clip of the same view
// (made in Higgsfield, 15 Dec 2026). The page shows them behind a see-through canvas: the still at once,
// the clip faded in over it when the phone and connection allow. Nothing here touches the rules.

export const GROUND = 0.9; // where the player stands, as a share of the canvas height

// slots: the blank advert boards painted into each scene. q = the board's four corners (top left, top right,
// bottom right, bottom left) as shares of the picture, measured from the stills; a sponsor's artwork is laid over
// them in perspective (ads.js). tile: the artwork repeats along the board instead of being cropped to it.
export const SCENES = {
  mtaani: {
    still: 'img/mtaani.webp',
    video: 'video/mtaani.mp4?v=2',
    slots: [
      { id: 'billboard', q: [[0.0412, 0.5625], [0.2008, 0.5759], [0.1995, 0.6198], [0.0412, 0.6109]] },
      { id: 'wall', q: [[0.8019, 0.7426], [0.9787, 0.7463], [0.9734, 0.7872], [0.7965, 0.7842]] },
    ],
  },
  ufukweni: {
    still: 'img/ufukweni.webp',
    video: 'video/ufukweni.mp4?v=2',
    slots: [
      { id: 'billboard', q: [[0.0452, 0.7031], [0.2686, 0.7054], [0.2686, 0.7649], [0.0452, 0.7649]] },
      { id: 'kiosk', q: [[0.7301, 0.6592], [0.9415, 0.6585], [0.9322, 0.6920], [0.7367, 0.6920]] },
    ],
  },
  uwanjani: {
    still: 'img/uwanjani.webp',
    video: 'video/uwanjani.mp4?v=2',
    slots: [
      { id: 'screen', q: [[0.7832, 0.4650], [0.9588, 0.4494], [0.9614, 0.5015], [0.7832, 0.5134]] },
      { id: 'boards', q: [[0.0000, 0.8311], [1.0000, 0.8311], [1.0000, 0.8624], [0.0000, 0.8624]], tile: true },
    ],
  },
};

const MOTION_KEY = 'dd_motion';

// Moving scenes cost data and battery. The player's own choice wins; otherwise they are off for
// data-saver mode, a 2G connection, or a phone set to reduce motion.
export function motionChoice() {
  try {
    const v = localStorage.getItem(MOTION_KEY);
    return v === 'on' || v === 'off' ? v : null;
  } catch {
    return null;
  }
}
export function motionWanted() {
  const choice = motionChoice();
  if (choice) return choice === 'on';
  const c = navigator.connection;
  if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return false;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}
export function setMotion(on) {
  try {
    localStorage.setItem(MOTION_KEY, on ? 'on' : 'off');
  } catch {}
}

// Scene pictures fetched ahead of the round (24 Dec 2026), so a round opens on its own place at once.
const warmed = new Set();
export function warmScenes(envs) {
  for (const e of envs) {
    const s = SCENES[e];
    if (!s || warmed.has(s.still)) continue;
    warmed.add(s.still);
    const i = new Image();
    i.decoding = 'async';
    i.src = s.still;
  }
}

export function mountScene(stage, env) {
  const s = SCENES[env] || SCENES.mtaani;
  const img = stage.querySelector('img');
  const v = stage.querySelector('video');
  stage.classList.remove('live');
  stage.dataset.scene = SCENES[env] ? env : 'mtaani'; // the place's own colours sit behind the picture
  if (img.getAttribute('src') !== s.still) {
    // Another place: the last place's picture and clip must not show for a moment. Both are hidden until the new
    // picture has arrived; the clip is emptied so its last frame can't return.
    stage.classList.add('swap');
    if (v.getAttribute('src')) { v.removeAttribute('src'); v.load(); }
    const shown = () => { if (img.getAttribute('src') === s.still) stage.classList.remove('swap'); };
    img.onload = shown;
    img.onerror = shown;
    img.src = s.still;
    if (img.complete && img.naturalWidth) shown();
  } else stage.classList.remove('swap');
  v.pause();
  if (!motionWanted()) {
    if (v.getAttribute('src')) {
      v.removeAttribute('src');
      v.load();
    }
    return;
  }
  if (v.getAttribute('src') !== s.video) v.src = s.video;
  v.muted = true;
  v.onplaying = () => {
    if (v.getAttribute('src') === s.video) stage.classList.add('live');
  };
  const p = v.play();
  if (p && p.catch) p.catch(() => {}); // the still stays if the phone refuses to play
}

export function unmountScene(stage) {
  const v = stage.querySelector('video');
  v.pause();
  stage.classList.remove('live');
}

// The first player character (Higgsfield, 15 Dec 2026): four pose pictures on see-through backgrounds, all at one
// scale. Sizes are in sprite pixels, where the standing figure is STAND_H tall; ax is the point across each picture
// that is drawn at the player's position (between body and the foot, knee or forehead that meets the ball).
// A fixed character for now: the avatar builder's parts (hair, kit, skin tone) come later as layered pieces.
export const STAND_H = 560;
// Sizes checked pose against pose (15 Dec): the men's basic foot touch was drawn about a tenth small and is scaled up
// here; the women's foot and knee touches sat 21 to 29 px off centre and are re-centred, so nobody shrinks or shifts sideways at a touch.
// The characters. Each is a full set of pose pictures of one person (Higgsfield, 14-15 Dec 2026), with:
// cx: the middle of the body across the picture (player.js leans and mirrors the picture about it);
// ax, sy: where the ball meets them: across the picture, and how high above the ground the touching surface is.
// The three women copy the man's poses one for one, so every move exists for every character.
const SETS = {
  m: {
    stand: { src: 'img/player-stand.webp', w: 181, h: 562, cx: 90 },
    foot: { src: 'img/player-foot.webp', w: 351, h: 566, cx: 165, ax: 221, sy: 205 },
    knee: { src: 'img/player-knee.webp', w: 347, h: 555, cx: 150, ax: 217, sy: 335 },
    head: { src: 'img/player-head.webp', w: 244, h: 552, cx: 100, ax: 104, sy: 550 },
    // drawn 15 Dec 2026 (Higgsfield, same character): the waiting stance, more touches, tricks and reactions
    ready: { src: 'img/player-ready.webp', w: 299, h: 559, cx: 150 },
    instep: { src: 'img/player-instep.webp', w: 397, h: 556, cx: 211, ax: 137, sy: 161 },
    low: { src: 'img/player-low.webp', w: 350, h: 563, cx: 195, ax: 40, sy: 110 },
    outside: { src: 'img/player-outside.webp', w: 419, h: 565, cx: 220, ax: 310, sy: 239 },
    heel: { src: 'img/player-heel.webp', w: 374, h: 564, cx: 198, ax: 95, sy: 338 },
    thigh: { src: 'img/player-thigh.webp', w: 350, h: 547, cx: 199, ax: 229, sy: 308 },
    chest: { src: 'img/player-chest.webp', w: 405, h: 542, cx: 217, ax: 199, sy: 356 },
    jumphead: { src: 'img/player-jumphead.webp', w: 256, h: 547, cx: 132, ax: 99, sy: 536 },
    atw: { src: 'img/player-atw.webp', w: 419, h: 525, cx: 180, ax: 334, sy: 251 },
    neckstall: { src: 'img/player-neckstall.webp', w: 430, h: 443, cx: 216, ax: 235, sy: 352 },
    rainbow: { src: 'img/player-rainbow.webp', w: 407, h: 555, cx: 222, ax: 358, sy: 300 },
    pump: { src: 'img/player-pump.webp', w: 260, h: 612, cx: 133 },
    slump: { src: 'img/player-slump.webp', w: 260, h: 575, cx: 122 },
    lunge: { src: 'img/player-lunge.webp', w: 427, h: 512, cx: 248 },
  },
  punk: {
    stand: { src: 'img/m-punk-stand.webp', w: 178, h: 572, cx: 90 },
    ready: { src: 'img/m-punk-ready.webp', w: 302, h: 571, cx: 151 },
    foot: { src: 'img/m-punk-foot.webp', w: 353, h: 574, cx: 167, ax: 223, sy: 205 },
    instep: { src: 'img/m-punk-instep.webp', w: 399, h: 557, cx: 211, ax: 137, sy: 161 },
    low: { src: 'img/m-punk-low.webp', w: 349, h: 564, cx: 195, ax: 40, sy: 110 },
    outside: { src: 'img/m-punk-outside.webp', w: 420, h: 569, cx: 221, ax: 311, sy: 239 },
    knee: { src: 'img/m-punk-knee.webp', w: 347, h: 561, cx: 150, ax: 217, sy: 335 },
    thigh: { src: 'img/m-punk-thigh.webp', w: 351, h: 550, cx: 200, ax: 230, sy: 308 },
    head: { src: 'img/m-punk-head.webp', w: 242, h: 561, cx: 100, ax: 104, sy: 557 },
    jumphead: { src: 'img/m-punk-jumphead.webp', w: 258, h: 556, cx: 132, ax: 99, sy: 543 },
    chest: { src: 'img/m-punk-chest.webp', w: 403, h: 547, cx: 217, ax: 199, sy: 356 },
    atw: { src: 'img/m-punk-atw.webp', w: 420, h: 528, cx: 180, ax: 334, sy: 251 },
    heel: { src: 'img/m-punk-heel.webp', w: 376, h: 575, cx: 199, ax: 96, sy: 338 },
    rainbow: { src: 'img/m-punk-rainbow.webp', w: 406, h: 564, cx: 221, ax: 357, sy: 300 },
    neckstall: { src: 'img/m-punk-neckstall.webp', w: 432, h: 444, cx: 217, ax: 236, sy: 352 },
    lunge: { src: 'img/m-punk-lunge.webp', w: 427, h: 521, cx: 248 },
    pump: { src: 'img/m-punk-pump.webp', w: 260, h: 613, cx: 134 },
    slump: { src: 'img/m-punk-slump.webp', w: 260, h: 574, cx: 121 },
  },
  locs: {
    stand: { src: 'img/m-locs-stand.webp', w: 179, h: 568, cx: 90 },
    ready: { src: 'img/m-locs-ready.webp', w: 301, h: 569, cx: 151 },
    foot: { src: 'img/m-locs-foot.webp', w: 352, h: 572, cx: 167, ax: 223, sy: 205 },
    instep: { src: 'img/m-locs-instep.webp', w: 398, h: 557, cx: 211, ax: 137, sy: 161 },
    low: { src: 'img/m-locs-low.webp', w: 352, h: 563, cx: 197, ax: 42, sy: 110 },
    outside: { src: 'img/m-locs-outside.webp', w: 420, h: 569, cx: 219, ax: 309, sy: 239 },
    knee: { src: 'img/m-locs-knee.webp', w: 348, h: 560, cx: 151, ax: 218, sy: 335 },
    thigh: { src: 'img/m-locs-thigh.webp', w: 351, h: 548, cx: 200, ax: 230, sy: 308 },
    head: { src: 'img/m-locs-head.webp', w: 244, h: 570, cx: 101, ax: 105, sy: 564 },
    jumphead: { src: 'img/m-locs-jumphead.webp', w: 258, h: 563, cx: 131, ax: 98, sy: 549 },
    chest: { src: 'img/m-locs-chest.webp', w: 404, h: 544, cx: 217, ax: 199, sy: 356 },
    atw: { src: 'img/m-locs-atw.webp', w: 417, h: 531, cx: 178, ax: 332, sy: 251 },
    heel: { src: 'img/m-locs-heel.webp', w: 377, h: 573, cx: 199, ax: 96, sy: 338 },
    rainbow: { src: 'img/m-locs-rainbow.webp', w: 406, h: 565, cx: 221, ax: 357, sy: 300 },
    neckstall: { src: 'img/m-locs-neckstall.webp', w: 440, h: 446, cx: 220, ax: 239, sy: 352 },
    lunge: { src: 'img/m-locs-lunge.webp', w: 429, h: 519, cx: 249 },
    pump: { src: 'img/m-locs-pump.webp', w: 261, h: 615, cx: 134 },
    slump: { src: 'img/m-locs-slump.webp', w: 259, h: 581, cx: 122 },
  },
  bun: {
    stand: { src: 'img/f-bun-stand.webp', w: 152, h: 544, cx: 79 },
    ready: { src: 'img/f-bun-ready.webp', w: 289, h: 534, cx: 145 },
    foot: { src: 'img/f-bun-foot.webp', w: 310, h: 501, cx: 146, ax: 217, sy: 180 },
    instep: { src: 'img/f-bun-instep.webp', w: 369, h: 502, cx: 194, ax: 122, sy: 156 },
    low: { src: 'img/f-bun-low.webp', w: 329, h: 532, cx: 182, ax: 32, sy: 107 },
    outside: { src: 'img/f-bun-outside.webp', w: 394, h: 531, cx: 204, ax: 291, sy: 232 },
    knee: { src: 'img/f-bun-knee.webp', w: 337, h: 540, cx: 146, ax: 240, sy: 325 },
    thigh: { src: 'img/f-bun-thigh.webp', w: 324, h: 503, cx: 186, ax: 215, sy: 299 },
    head: { src: 'img/f-bun-head.webp', w: 231, h: 536, cx: 94, ax: 98, sy: 534 },
    jumphead: { src: 'img/f-bun-jumphead.webp', w: 236, h: 504, cx: 112, ax: 80, sy: 520 },
    chest: { src: 'img/f-bun-chest.webp', w: 375, h: 503, cx: 201, ax: 184, sy: 345 },
    atw: { src: 'img/f-bun-atw.webp', w: 387, h: 487, cx: 166, ax: 315, sy: 243 },
    heel: { src: 'img/f-bun-heel.webp', w: 356, h: 538, cx: 188, ax: 88, sy: 328 },
    rainbow: { src: 'img/f-bun-rainbow.webp', w: 389, h: 533, cx: 213, ax: 345, sy: 291 },
    neckstall: { src: 'img/f-bun-neckstall.webp', w: 395, h: 408, cx: 198, ax: 216, sy: 341 },
    lunge: { src: 'img/f-bun-lunge.webp', w: 404, h: 471, cx: 239 },
    pump: { src: 'img/f-bun-pump.webp', w: 235, h: 555, cx: 121 },
    slump: { src: 'img/f-bun-slump.webp', w: 241, h: 539, cx: 114 },
  },
  afro: {
    stand: { src: 'img/f-afro-stand.webp', w: 153, h: 545, cx: 82 },
    ready: { src: 'img/f-afro-ready.webp', w: 288, h: 542, cx: 144 },
    foot: { src: 'img/f-afro-foot.webp', w: 308, h: 503, cx: 143, ax: 216, sy: 180 },
    instep: { src: 'img/f-afro-instep.webp', w: 368, h: 517, cx: 194, ax: 122, sy: 156 },
    low: { src: 'img/f-afro-low.webp', w: 329, h: 537, cx: 182, ax: 32, sy: 107 },
    outside: { src: 'img/f-afro-outside.webp', w: 392, h: 539, cx: 204, ax: 291, sy: 232 },
    knee: { src: 'img/f-afro-knee.webp', w: 331, h: 537, cx: 147, ax: 236, sy: 325 },
    thigh: { src: 'img/f-afro-thigh.webp', w: 323, h: 507, cx: 184, ax: 213, sy: 299 },
    head: { src: 'img/f-afro-head.webp', w: 231, h: 543, cx: 96, ax: 100, sy: 534 },
    jumphead: { src: 'img/f-afro-jumphead.webp', w: 235, h: 510, cx: 112, ax: 80, sy: 520 },
    chest: { src: 'img/f-afro-chest.webp', w: 373, h: 506, cx: 200, ax: 183, sy: 345 },
    atw: { src: 'img/f-afro-atw.webp', w: 388, h: 496, cx: 164, ax: 313, sy: 243 },
    heel: { src: 'img/f-afro-heel.webp', w: 361, h: 543, cx: 192, ax: 92, sy: 328 },
    rainbow: { src: 'img/f-afro-rainbow.webp', w: 388, h: 531, cx: 212, ax: 344, sy: 291 },
    neckstall: { src: 'img/f-afro-neckstall.webp', w: 397, h: 409, cx: 198, ax: 216, sy: 341 },
    lunge: { src: 'img/f-afro-lunge.webp', w: 396, h: 471, cx: 231 },
    pump: { src: 'img/f-afro-pump.webp', w: 232, h: 548, cx: 118 },
    slump: { src: 'img/f-afro-slump.webp', w: 238, h: 540, cx: 113 },
  },
  braids: {
    stand: { src: 'img/f-braids-stand.webp', w: 162, h: 546, cx: 92 },
    ready: { src: 'img/f-braids-ready.webp', w: 287, h: 535, cx: 144 },
    foot: { src: 'img/f-braids-foot.webp', w: 310, h: 505, cx: 147, ax: 217, sy: 180 },
    instep: { src: 'img/f-braids-instep.webp', w: 367, h: 512, cx: 196, ax: 124, sy: 156 },
    low: { src: 'img/f-braids-low.webp', w: 324, h: 535, cx: 180, ax: 30, sy: 107 },
    outside: { src: 'img/f-braids-outside.webp', w: 392, h: 544, cx: 202, ax: 289, sy: 232 },
    knee: { src: 'img/f-braids-knee.webp', w: 339, h: 542, cx: 152, ax: 241, sy: 325 },
    thigh: { src: 'img/f-braids-thigh.webp', w: 324, h: 510, cx: 185, ax: 214, sy: 299 },
    head: { src: 'img/f-braids-head.webp', w: 252, h: 532, cx: 113, ax: 117, sy: 534 },
    jumphead: { src: 'img/f-braids-jumphead.webp', w: 244, h: 508, cx: 121, ax: 89, sy: 520 },
    chest: { src: 'img/f-braids-chest.webp', w: 369, h: 504, cx: 198, ax: 181, sy: 345 },
    atw: { src: 'img/f-braids-atw.webp', w: 386, h: 498, cx: 166, ax: 315, sy: 243 },
    heel: { src: 'img/f-braids-heel.webp', w: 356, h: 543, cx: 189, ax: 89, sy: 328 },
    rainbow: { src: 'img/f-braids-rainbow.webp', w: 386, h: 525, cx: 210, ax: 342, sy: 291 },
    neckstall: { src: 'img/f-braids-neckstall.webp', w: 396, h: 408, cx: 198, ax: 216, sy: 341 },
    lunge: { src: 'img/f-braids-lunge.webp', w: 395, h: 479, cx: 230 },
    pump: { src: 'img/f-braids-pump.webp', w: 234, h: 559, cx: 121 },
    slump: { src: 'img/f-braids-slump.webp', w: 242, h: 551, cx: 117 },
  },
};
export const CHARACTERS = ['m', 'punk', 'locs', 'bun', 'afro', 'braids'];
// hairstyles on offer for each gender: the avatar's hair value and the picture set that draws it
export const HAIR = { m: [['fade', 'm'], ['punk', 'punk'], ['locs', 'locs']], f: [['cornrows', 'bun'], ['afro', 'afro'], ['braids', 'braids']] };
export const charOf = (av) => { const list = HAIR[av && av.gender === 'f' ? 'f' : 'm']; return (list.find(([h]) => av && h === av.hair) || list[0])[1]; };
export const standSrc = (ch) => SETS[ch].stand.src;
export let POSES = SETS.m; // the set in play; setLook switches it
const CORE = ['stand', 'foot', 'knee', 'head', 'slump', 'pump'];
// On data-saver or 2G only the four core pictures are fetched; player.js falls back to them.
const conn = typeof navigator !== 'undefined' ? navigator.connection : null;
const lite = !!(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')));
function fetchSet(set, only) {
  // a character's pictures are fetched the first time that character is chosen
  for (const [key, p] of Object.entries(set)) {
    if (p.img || (lite && !CORE.includes(key)) || (only && !only.includes(key))) continue;
    p.key = key;
    p.img = new Image();
    p.img.decoding = 'async';
    p.img.src = p.src;
  }
}
// Nothing is fetched until app.js calls setLook with the player's saved choice, so a phone only downloads its own character.
const ready = (p) => !!p && !!p.img && p.img.complete && p.img.naturalWidth > 0;

// ----- the player's look: skin tone, and the colours of jersey, shorts, socks and boots -----
// The pictures are drawn once, in tone 4 with a gold jersey, navy shorts, white socks and gold boots. Any other choice
// is made on the phone by recolouring them: a small mask per picture (img/mask/: 0 nothing, 40 boots, 70 shorts,
// 128 skin, 170 socks, 255 jersey) says which pixels to change, and the shading of the drawing is kept. Masks are
// only fetched when a player picks something other than the default.
export const TONES = { 1: [214, 160, 118], 2: [186, 128, 88], 3: [154, 98, 64], 4: [121, 68, 46], 5: [96, 54, 38], 6: [72, 41, 31] };
export const KIT = { gold: [253, 188, 2], navy: [31, 52, 110], red: [206, 42, 48], green: [26, 150, 84], white: [240, 240, 236], sky: [96, 178, 232], orange: [240, 122, 26], black: [38, 38, 44] };
export const TOP_SWATCH = KIT;
// the kit parts a player can colour: the avatar field, the colour as drawn, and how bright that colour is in the art
export const PARTS = {
  top: { field: 'topColour', drawn: 'gold', lum: 0.299 * 235 + 0.587 * 195 + 0.114 * 10, lo: 0.35, hi: 1.12 },
  bottom: { field: 'bottomColour', drawn: 'navy', lum: 48, lo: 0.45, hi: 1.08 },
  socks: { field: 'sockColour', drawn: 'white', lum: 232, lo: 0.4, hi: 1.06 },
  boots: { field: 'bootColour', drawn: 'gold', lum: 0.299 * 235 + 0.587 * 195 + 0.114 * 10, lo: 0.35, hi: 1.12 },
};
const partOf = (m) => (m > 210 ? 'top' : m > 150 ? 'socks' : m > 99 ? 'skin' : m > 55 ? 'bottom' : m > 20 ? 'boots' : null);
let look = { tone: 4, top: 'gold', bottom: 'navy', socks: 'white', boots: 'gold' };
let lookKey = '4:gold:navy:white:gold';
const plain = () => lookKey === '4:gold:navy:white:gold' && !logo;
// A sponsor's logo on the chest of the jersey (advertising). Drawn into each picture where the jersey is, so arms and
// the ball's side of the body cover it as they should. Poses that show the back carry none.
let logo = null, logoId = '';
const NO_LOGO = ['neckstall'];
export function setJerseyLogo(img, id) { logo = img || null; logoId = img ? String(id) : ''; warm(); }
function stamp(c, x, m, p, flipped) {
  // where the chest is: the jersey's box, and the middle of its upper part
  const w = p.w, h = p.h;
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y += 2) for (let i = (y * w) * 4, xx = 0; xx < w; xx += 2, i += 8) if (m[i] > 210) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return;
  const bh = y1 - y0, ya = Math.round(y0 + bh * 0.2), yb = Math.round(y0 + bh * 0.5);
  let sum = 0, n = 0;
  for (let y = ya; y < yb; y += 2) for (let i = (y * w + x0) * 4, xx = x0; xx <= x1; xx += 2, i += 8) if (m[i] > 210) { sum += xx; n++; }
  if (n < 40) return;
  const cx = sum / n, rowW = (n * 2) / ((yb - ya) / 2), cy = y0 + bh * 0.34;
  const lw = Math.max(16, Math.min(64, rowW * 0.4)), lh = Math.min(lw * 1.2, lw * (logo.naturalHeight / logo.naturalWidth));
  const L = document.createElement('canvas');
  L.width = w; L.height = h;
  const lx = L.getContext('2d', { willReadFrequently: true });
  lx.save();
  lx.translate(cx, cy);
  if (flipped) lx.scale(-1, 1); // the picture is drawn mirrored for the other leg: keep the logo readable
  lx.drawImage(logo, -lw / 2, -lh / 2, lw, lh);
  lx.restore();
  const bx = Math.max(0, Math.floor(cx - lw / 2 - 1)), by = Math.max(0, Math.floor(cy - lh / 2 - 1)), bw = Math.min(w - bx, Math.ceil(lw + 3)), bhh = Math.min(h - by, Math.ceil(lh + 3));
  const d = lx.getImageData(bx, by, bw, bhh);
  for (let y = 0; y < bhh; y++) for (let xx = 0; xx < bw; xx++) if (m[((by + y) * w + bx + xx) * 4] <= 210) d.data[(y * bw + xx) * 4 + 3] = 0;
  lx.putImageData(d, bx, by);
  x.globalAlpha = 0.93;
  x.drawImage(L, 0, 0);
  x.globalAlpha = 1;
}

function paint(p, flipped = false) {
  // one picture, recoloured for the current look
  const c = document.createElement('canvas');
  c.width = p.w;
  c.height = p.h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(p.mask, 0, 0, p.w, p.h);
  const m = x.getImageData(0, 0, p.w, p.h).data;
  x.clearRect(0, 0, p.w, p.h);
  x.drawImage(p.img, 0, 0, p.w, p.h);
  const im = x.getImageData(0, 0, p.w, p.h), d = im.data;
  const t = TONES[look.tone], b = TONES[4];
  const kr = t[0] / b[0], kg = t[1] / b[1], kb = t[2] / b[2];
  for (let i = 0; i < d.length; i += 4) {
    if (m[i] < 21) continue;
    const part = partOf(m[i]);
    if (part === 'skin') {
      if (look.tone === 4) continue;
      d[i] = Math.min(255, d[i] * kr);
      d[i + 1] = Math.min(255, d[i + 1] * kg);
      d[i + 2] = Math.min(255, d[i + 2] * kb);
      continue;
    }
    const P = PARTS[part];
    if (look[part] === P.drawn) continue;
    const col = KIT[look[part]];
    const sh = Math.max(P.lo, Math.min(P.hi, (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / P.lum));
    d[i] = Math.min(255, col[0] * sh);
    d[i + 1] = Math.min(255, col[1] * sh);
    d[i + 2] = Math.min(255, col[2] * sh);
  }
  x.putImageData(im, 0, 0);
  if (logo && !NO_LOGO.includes(p.key)) { try { stamp(c, x, m, p, flipped); } catch { /* the picture stays without a logo */ } }
  return c;
}
// What to draw for a pose: the recoloured picture once it can be made, the drawn one until then.
const maskOf = (p) => {
  if (!p.mask) {
    p.mask = new Image();
    p.mask.decoding = 'async';
    p.mask.src = p.src.replace('img/', 'img/mask/').replace('.webp', '.png');
  }
  return p.mask.complete && p.mask.naturalWidth > 0;
};
const artKeyNow = () => `${lookKey}:${logoId}`;
function artOf(p, flipped = false) {
  if (plain()) return p.img;
  // a mirrored copy is kept only when there is a logo to keep readable
  const f = flipped && !!logo, key = artKeyNow(), slot = f ? 'artF' : 'art', kslot = f ? 'artKeyF' : 'artKey';
  if (p[kslot] === key) return p[slot];
  if (!maskOf(p)) {
    if (!p[slot] && !p.art) globalThis.__ddRaw = (globalThis.__ddRaw || 0) + 1; // counted so a test can prove it never happens
    return p[slot] || p.art || p.img; // the last painted look rather than the drawn colours
  }
  try { p[slot] = paint(p, f); } catch { p[slot] = p.img; }
  p[kslot] = key;
  return p[slot];
}
// A pose can be shown in the player's own colours: its picture is in, and its mask too when the look isn't the drawn one.
const usable = (p) => ready(p) && (plain() || p.artKey === artKeyNow() || maskOf(p) || (p.mask.complete && !p.mask.naturalWidth)); // a mask that failed to load: the drawn colours are better than no player
// Get every picture of the chosen player painted ahead of its first use, one per idle moment, so no pose ever
// shows the drawn gold kit (the end-of-round pictures used to, the first time the ball dropped).
let warming = 0;
function warm() {
  clearTimeout(warming);
  if (plain()) return;
  const todo = Object.values(POSES).filter((p) => p.img && (p.artKey !== artKeyNow() || (logo && p.artKeyF !== artKeyNow())));
  if (!todo.length) return;
  for (const p of todo) maskOf(p);
  const p = todo.find((q) => ready(q) && maskOf(q));
  if (p) { artOf(p); if (logo) artOf(p, true); }
  warming = setTimeout(warm, p ? 30 : 250);
}
// preview: the builder is only trying a look on, so fetch the one picture it shows and not the whole set
export function setLook(av, preview = false) {
  const tone = TONES[av && av.tone] ? Number(av.tone) : 4;
  look = { tone };
  for (const [part, P] of Object.entries(PARTS)) look[part] = av && Object.prototype.hasOwnProperty.call(KIT, av[P.field]) ? av[P.field] : P.drawn;
  lookKey = `${tone}:${look.top}:${look.bottom}:${look.socks}:${look.boots}`;
  POSES = SETS[charOf(av)] || SETS.m;
  fetchSet(POSES, preview ? ['ready'] : null);
  if (!preview) warm();
}
// For the builder's preview: one pose, standing height `u` px, feet at (x, y).
export function drawPose(ctx, key, x, y, u) {
  const p = POSES[key];
  if (!usable(p)) return false; // not yet in the player's colours: the caller tries again
  const k = u / STAND_H;
  ctx.drawImage(artOf(p), x - p.cx * k, y - p.h * k, p.w * k, p.h * k);
  return !plain() && p.artKey !== artKeyNow() ? false : true;
}
export const poseReady = (key) => usable(POSES[key]);

const poseFor = (key) => {
  let p = POSES[key] || POSES.stand;
  if (!usable(p)) p = usable(POSES.ready) ? POSES.ready : POSES.stand;
  return usable(p) ? p : null; // nothing for a moment rather than the wrong colours
};
// The pose as a flat black shape, made once, for casting shadows.
function shapeOf(p) {
  if (!p.shape) {
    const c = document.createElement('canvas');
    c.width = p.w;
    c.height = p.h;
    const x = c.getContext('2d');
    x.drawImage(p.img, 0, 0, p.w, p.h);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#000';
    x.fillRect(0, 0, p.w, p.h);
    p.shape = c;
  }
  return p.shape;
}

// The player's shadow lying on the ground behind them, one for each light in the scene (fx.js LOOK.shadows).
// fig comes from player.js: { x (0..1000), layers [{ pose, a, flip }], sx, sy, rot, lift }.
export function drawPlayerShadow(ctx, w, h, fig, shadows) {
  const top = fig.layers[fig.layers.length - 1];
  const lay = top.a >= 0.5 ? top : fig.layers[0];
  const p = poseFor(lay.pose);
  if (!p) return;
  const gy = h * GROUND;
  const k = (h * 0.3) / STAND_H;
  for (const s of shadows) {
    ctx.save();
    ctx.globalAlpha = s.a * (1 - Math.min(0.5, fig.lift * 6)); // fainter while he is off the ground
    ctx.translate((fig.x / 1000) * w, gy);
    ctx.transform(1, 0, -s.lean * s.len, s.len, 0, 0); // laid flat: squashed to len, slanted by lean
    ctx.scale(lay.flip * fig.sx, fig.sy);
    ctx.drawImage(shapeOf(p), -p.cx * k, -p.h * k, p.w * k, p.h * k);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// Draw the player on the ground line. Everything turns, leans and squashes about the point between his feet.
export function drawPlayer(ctx, w, h, fig) {
  const gy = h * GROUND;
  const u = h * 0.3; // height of the standing figure
  const k = u / STAND_H;
  const x = (fig.x / 1000) * w;
  // a soft dark patch right under the feet
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath();
  ctx.ellipse(x, gy + u * 0.006, u * 0.13 * (1 - fig.lift * 3), u * 0.022, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, gy - fig.lift * u);
  ctx.rotate(fig.rot);
  for (const l of fig.layers) {
    const p = poseFor(l.pose);
    if (!p) continue;
    ctx.save();
    ctx.scale(l.flip * fig.sx, fig.sy);
    ctx.globalAlpha = l.a;
    ctx.drawImage(artOf(p, l.flip * fig.sx < 0), -p.cx * k, -p.h * k, p.w * k, p.h * k);
    ctx.restore();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
