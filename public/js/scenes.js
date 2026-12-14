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

// Placeholder player figure. Replaced by the cut-out avatar puppet later.
export function drawPlayer(ctx, x, h, w, pose, kick, skin, kit) {
  const gy = h * GROUND;
  const u = h * 0.3; // figure height
  const headR = u * 0.11;
  const hipY = gy - u * 0.46;
  const shoulderY = gy - u * 0.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(x, gy + u * 0.015, u * 0.2, u * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  // legs
  const legW = u * 0.075;
  ctx.strokeStyle = skin;
  ctx.lineWidth = legW;
  const lift = kick; // 0..1
  const standX = x - u * 0.07;
  ctx.beginPath();
  ctx.moveTo(x - u * 0.05, hipY);
  ctx.lineTo(standX, gy - u * 0.03);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + u * 0.05, hipY);
  if (pose === 1) {
    // knee up
    ctx.lineTo(x + u * 0.17, hipY - u * 0.05 * lift + u * 0.2 * (1 - lift));
    ctx.lineTo(x + u * 0.16, hipY + u * 0.22 + u * 0.2 * (1 - lift));
  } else if (pose === 0) {
    // foot out in front
    ctx.lineTo(x + u * 0.1 + u * 0.06 * lift, hipY + u * 0.22);
    ctx.lineTo(x + u * 0.1 + u * 0.14 * lift, gy - u * 0.03 - u * 0.14 * lift);
  } else {
    ctx.lineTo(x + u * 0.08, gy - u * 0.03);
  }
  ctx.stroke();
  // shorts
  ctx.fillStyle = '#0b1228';
  ctx.fillRect(x - u * 0.11, hipY - u * 0.06, u * 0.22, u * 0.15);
  // jersey
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.roundRect(x - u * 0.12, shoulderY, u * 0.24, u * 0.32, u * 0.05);
  ctx.fill();
  // arms
  ctx.strokeStyle = skin;
  ctx.lineWidth = u * 0.055;
  ctx.beginPath();
  ctx.moveTo(x - u * 0.12, shoulderY + u * 0.04);
  ctx.lineTo(x - u * 0.24, shoulderY + u * 0.2);
  ctx.moveTo(x + u * 0.12, shoulderY + u * 0.04);
  ctx.lineTo(x + u * 0.24, shoulderY + u * 0.18);
  ctx.stroke();
  // head (nods up for a header)
  const hy = shoulderY - headR * 0.9 - (pose === 2 ? u * 0.03 * lift : 0);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(x, hy, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b1210';
  ctx.beginPath();
  ctx.arc(x, hy - headR * 0.25, headR * 1.02, Math.PI, 0);
  ctx.fill();
}

export function drawBall(ctx, x, y, r, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#14141c';
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#14141c';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38);
  }
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
}
