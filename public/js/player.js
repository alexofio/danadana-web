// How the player moves. Looks only: nothing here touches the rules, the touch log or the score.
// The pictures are still poses (scenes.js POSES). This file makes them read as one body in motion: he waits on his
// toes, steps to where the ball is coming down, picks a move for the touch (several per kind of touch, either leg),
// sinks a little before it, springs out of it, and blends back to waiting instead of snapping.
import { POSES, STAND_H, GROUND, poseReady } from './scenes.js';

const HOLD_MS = 180; // the touch picture is held this long...
const BLEND_MS = 110; // ...then blends back to the waiting stance over this long
// The moves for each kind of touch (0 foot, 1 knee, 2 head), commonest first, and the showpieces for a trick.
// All of one kind score the same: which one he uses is for the eye only.
const MOVES = [
  ['foot', 'instep', 'low', 'outside'],
  ['knee', 'thigh'],
  ['head', 'jumphead', 'chest'],
];
const TRICKS = [
  ['atw', 'heel', 'rainbow'],
  ['atw', 'heel', 'rainbow'],
  ['neckstall', 'jumphead'],
];
const CORE = ['foot', 'knee', 'head'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (u) => u * u * (3 - 2 * u);
const have = (k) => poseReady(k);

export class Mover {
  constructor(x = 500) {
    this.x = x; // where his body is, across the field (0..1000)
    this.from = x;
    this.to = x;
    this.move = 'foot'; // the move chosen for the coming touch
    this.flip = 1; // and its side: 1 as drawn, -1 mirrored
    this.pose = null; // the touch picture on show
    this.poseFlip = 1;
    this.idleFlip = 1;
    this.touchAt = -1e9;
    this.started = false;
    this.last = '';
    this.sq = 0; // squash and stretch, on a spring: below 0 he is sunk, above 0 stretched
    this.sqV = 0;
    this.clock = Math.random() * 10;
    this.end = null;
    this.endAt = 0;
    this.speed = 0;
  }

  // The next ball comes down at ballX for a touch of kind `zone`: pick the move and the side, and where to stand.
  // Returns how high the ball will be met, as a share of the canvas height.
  plan(zone, trick, ballX, w, h, r) {
    const pool = (trick ? TRICKS[zone] : MOVES[zone]).filter(have);
    let key = CORE[zone];
    if (pool.length) {
      // the first of the list is the bread-and-butter move; never the same showy one twice running
      const fresh = pool.filter((k) => k !== this.last || pool.length === 1);
      key = !trick && Math.random() < 0.4 ? pool[0] : fresh[Math.floor(Math.random() * fresh.length)];
    }
    const p = POSES[key];
    const k = (h * 0.3) / STAND_H;
    const reach = (((p.ax - p.cx) * k) / w) * 1000; // from the middle of his body to the touching limb, in field units
    // Either side will do: take the one that asks for the shorter step, and swap legs when it is a toss-up.
    const a = ballX - reach, b = ballX + reach;
    let flip = Math.abs(a - this.x) <= Math.abs(b - this.x) ? 1 : -1;
    if (Math.abs(Math.abs(a - this.x) - Math.abs(b - this.x)) < 40) flip = -this.flip;
    this.move = key;
    this.last = key;
    this.flip = flip;
    this.from = this.x;
    this.to = clamp(ballX - flip * reach, 40, 960);
    this.idleFlip = ballX >= this.to ? 1 : -1; // he watches the ball
    return GROUND - (p.sy * k + r) / h;
  }

  touched(now, strong) {
    this.pose = this.move;
    this.poseFlip = this.flip;
    this.touchAt = now;
    this.sqV = strong ? 1.5 : 1.1; // spring out of the crouch
    this.x = this.to; // the touching limb is on the ball
  }

  finish(reason, now) {
    this.end = reason === 'drop' ? 'slump' : 'pump';
    this.endAt = now;
  }

  // One frame. u: how far the ball is along its flight (0 at the last touch, 1 at the next); toIdeal: ms until it should be touched.
  frame(dt, now, u, toIdeal, ballX, playing, started) {
    this.clock += dt;
    if (started) this.started = true;
    const before = this.x;
    const mv = ease(clamp((u - 0.2) / 0.4, 0, 1));
    if (playing && this.started) this.x = this.from + (this.to - this.from) * mv;
    this.speed = dt > 0 ? (this.x - before) / dt : 0;

    // squash: sink as the ball arrives, spring out at the touch
    const since = now - this.touchAt;
    let want = 0;
    if (playing && toIdeal < 240 && toIdeal > -200) want = -0.045 * ease(clamp(1 - toIdeal / 240, 0, 1));
    this.sqV += ((want - this.sq) * 260 - this.sqV * 22) * dt;
    this.sq = clamp(this.sq + this.sqV * dt, -0.09, 0.07);

    // which pictures, and how much of each
    const idle = this.started && have('ready') ? 'ready' : 'stand';
    const layers = [];
    const back = clamp((since - HOLD_MS) / BLEND_MS, 0, 1);
    const far = Math.abs(this.to - this.from) > 150 && mv > 0.02 && mv < 0.9 && have('lunge');
    let base = { pose: idle, a: 1, flip: idle === 'ready' ? this.idleFlip : 1 };
    if (far && playing) base = { pose: 'lunge', a: 1, flip: this.to < this.from ? 1 : -1 }; // a long step across
    if (this.end) {
      const e = ease(clamp((now - this.endAt - 120) / 220, 0, 1));
      const pic = have(this.end) ? this.end : null;
      if (pic && e > 0) {
        if (e < 1) layers.push(base);
        layers.push({ pose: pic, a: e, flip: 1 });
      } else layers.push(base);
    } else if (this.pose && back < 1) {
      if (back > 0) layers.push(base);
      layers.push({ pose: this.pose, a: 1 - ease(back), flip: this.poseFlip });
    } else {
      layers.push(base);
    }

    // lift: a hop on a header, a skip when he steps across, hops when he has done well
    let lift = 0;
    if ((this.pose === 'head' || this.pose === 'jumphead') && since < 320) lift += (this.pose === 'jumphead' ? 0.07 : 0.04) * Math.sin((Math.PI * since) / 320);
    const stepping = clamp(Math.abs(this.speed) / 900, 0, 1);
    lift += 0.012 * stepping * Math.abs(Math.sin(this.clock * 17));
    if (this.end === 'pump') {
      const e = (now - this.endAt) / 1000;
      if (e < 1.2) lift += 0.05 * Math.abs(Math.sin(e * Math.PI * 2.5)) * (1 - e / 1.2);
    }

    // lean: into a step, towards the ball, and a slow sway while he waits
    let rot = clamp(this.speed / 9000, -0.07, 0.07) + clamp((ballX - this.x) / 1000, -0.25, 0.25) * 0.08 + 0.008 * Math.sin(this.clock * 1.9);
    if (this.end) rot = 0;
    const breath = 0.006 * Math.sin(this.clock * 3.1);

    return { x: this.x, layers, sx: 1 - this.sq * 0.5, sy: 1 + this.sq + breath, rot, lift, stepping };
  }
}
