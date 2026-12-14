// The three places to play. Each is a still picture with a short looping clip of the same view
// (made in Higgsfield, 15 Dec 2026). The page shows them behind a see-through canvas: the still at once,
// the clip faded in over it when the phone and connection allow. Nothing here touches the rules.

export const GROUND = 0.9; // where the player stands, as a share of the canvas height

// slots: the blank advert boards painted into each scene, as shares of the picture (x, y, width, height),
// measured by eye from the stills. A sponsor's artwork is laid over these later.
export const SCENES = {
  mtaani: {
    still: 'img/mtaani.webp',
    video: 'video/mtaani.mp4',
    slots: [
      { id: 'billboard', x: 0.033, y: 0.562, w: 0.173, h: 0.06 },
      { id: 'wall', x: 0.795, y: 0.743, w: 0.189, h: 0.048 },
    ],
  },
  ufukweni: {
    still: 'img/ufukweni.webp',
    video: 'video/ufukweni.mp4',
    slots: [
      { id: 'billboard', x: 0.037, y: 0.701, w: 0.238, h: 0.067 },
      { id: 'kiosk', x: 0.729, y: 0.655, w: 0.215, h: 0.039 },
    ],
  },
  uwanjani: {
    still: 'img/uwanjani.webp',
    video: 'video/uwanjani.mp4',
    slots: [
      { id: 'screen', x: 0.779, y: 0.448, w: 0.192, h: 0.067 },
      { id: 'boards', x: 0, y: 0.83, w: 1, h: 0.033 },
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

export function mountScene(stage, env) {
  const s = SCENES[env] || SCENES.mtaani;
  const img = stage.querySelector('img');
  const v = stage.querySelector('video');
  stage.classList.remove('live');
  if (img.getAttribute('src') !== s.still) img.src = s.still;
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
const STAND_H = 560;
const POSES = {
  stand: { src: 'img/player-stand.webp', w: 181, h: 562, ax: 90 },
  foot: { src: 'img/player-foot.webp', w: 319, h: 515, ax: 201 },
  knee: { src: 'img/player-knee.webp', w: 347, h: 555, ax: 217 },
  head: { src: 'img/player-head.webp', w: 244, h: 552, ax: 104 },
};
const POSE_KEY = ['foot', 'knee', 'head', 'stand']; // by the game's pose number: 0 foot, 1 knee, 2 header, 3 standing
for (const p of Object.values(POSES)) {
  p.img = new Image();
  p.img.decoding = 'async';
  p.img.src = p.src;
}
const ready = (p) => p.img.complete && p.img.naturalWidth > 0;

const poseFor = (pose) => {
  let p = POSES[POSE_KEY[pose]] || POSES.stand;
  if (!ready(p)) p = POSES.stand;
  return ready(p) ? p : null;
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
export function drawPlayerShadow(ctx, x, h, pose, shadows) {
  const p = poseFor(pose);
  if (!p) return;
  const gy = h * GROUND;
  const k = (h * 0.3) / STAND_H;
  for (const s of shadows) {
    ctx.save();
    ctx.globalAlpha = s.a;
    ctx.translate(x, gy);
    ctx.transform(1, 0, -s.lean * s.len, s.len, 0, 0); // laid flat: squashed to len, slanted by lean
    ctx.drawImage(shapeOf(p), -p.ax * k, -p.h * k, p.w * k, p.h * k);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// Draw the player standing on the ground line at x. pose: see POSE_KEY; kick: 1 at the touch, fading to 0.
export function drawPlayer(ctx, x, h, w, pose, kick) {
  const p = poseFor(pose);
  if (!p) return;
  const gy = h * GROUND;
  const u = h * 0.3; // height of the standing figure
  const k = u / STAND_H;
  // a soft dark patch right under the feet
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath();
  ctx.ellipse(x - (p.ax - p.w / 2) * k * 0.4, gy + u * 0.006, u * 0.13, u * 0.022, 0, 0, Math.PI * 2);
  ctx.fill();
  // a small lift at the moment of the touch gives the pose change some life
  const lift = pose === 3 ? 0 : kick * u * 0.015;
  ctx.drawImage(p.img, x - p.ax * k, gy - p.h * k - lift, p.w * k, p.h * k);
}
