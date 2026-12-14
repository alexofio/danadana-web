// Danadana round rules. Pure functions, no browser APIs.
// The same file runs in the browser (to play) and on the server (to verify a
// touch log), so a score can always be recomputed from seed + log.

export const RULES = {
  version: 1,
  baseFlightMs: 1100, // time between touches at level 0
  firstDropMs: 1500, // time from start to the first touch
  speedStep: 0.96, // flight time multiplier per level
  touchesPerLevel: 10,
  maxLevel: 15, // speed stops rising at touch 150
  windowStartMs: 170, // half-width of the timing window at level 0
  windowEndMs: 95, // half-width at max level
  perfectShare: 0.4, // inner share of the window that counts as perfect
  trickWindowShare: 0.6, // a trick narrows the window to this share
  trickChance: 0.12,
  xTolerance: 170, // how far from the ball a tap may land (field is 0..1000)
  xMin: 150,
  xMax: 850,
  driftMax: 60,
  capMs: 300000, // a round ends at 5 minutes
  points: { clean: 10, trick: 30 },
  streaks: [
    { from: 25, mult: 2 },
    { from: 10, mult: 1.5 },
  ],
};

export const ENVS = {
  mtaani: { tempo: 1, perfect: 15, wind: false },
  ufukweni: { tempo: 1, perfect: 15, wind: true },
  uwanjani: { tempo: 0.85, perfect: 20, wind: false },
};

export const ZONES = ['foot', 'knee', 'head'];

export function hashSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(a) {
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The ball's behaviour for a round: one step per touch, fixed by the seed.
// step(n) = { T, W, zone, x, trick, gust }
//   T     flight time in ms from the previous touch to this one
//   W     half-width of the timing window in ms
//   zone  0 foot, 1 knee, 2 head
//   x     where the ball comes down (0..1000)
//   trick true when a swipe earns a trick here
//   gust  -1, 0 or 1: wind direction on this touch
export function makeSchedule(seed, envKey) {
  const env = ENVS[envKey];
  if (!env) throw new Error('unknown environment');
  const base = hashSeed(`${seed}:${envKey}:v${RULES.version}`);
  const rnd = mulberry32(base);
  const windRnd = mulberry32(base ^ 0x9e3779b9);
  const steps = [];
  const gusts = [];
  let x = 500;

  function gustFor(n) {
    const block = Math.floor(n / 5);
    while (gusts.length <= block) {
      const a = windRnd();
      const b = windRnd();
      gusts.push(env.wind && a < 0.55 ? { dir: b < 0.5 ? -1 : 1, force: 90 + Math.round(b * 80) } : null);
    }
    return gusts[block];
  }

  function build(n) {
    const r1 = rnd();
    const r2 = rnd();
    const r3 = rnd();
    const r4 = rnd();
    const level = Math.min(Math.floor(n / RULES.touchesPerLevel), RULES.maxLevel);
    const speed = Math.pow(RULES.speedStep, level);
    const T =
      n === 0
        ? RULES.firstDropMs
        : Math.round(RULES.baseFlightMs * env.tempo * speed * (0.88 + 0.24 * r1));
    const W = Math.round(
      RULES.windowStartMs - ((RULES.windowStartMs - RULES.windowEndMs) * level) / RULES.maxLevel,
    );
    const zone = n === 0 ? 0 : r2 < 0.6 ? 0 : r2 < 0.85 ? 1 : 2;
    const g = n === 0 ? null : gustFor(n);
    let dx = n === 0 ? 0 : Math.round((r3 - 0.5) * 2 * RULES.driftMax);
    if (g) dx += g.dir * g.force;
    x = Math.max(RULES.xMin, Math.min(RULES.xMax, x + dx));
    const trick = n > 0 && r4 < RULES.trickChance;
    return { T, W, zone, x, trick, gust: g ? g.dir : 0 };
  }

  return {
    env,
    step(n) {
      while (steps.length <= n) steps.push(build(steps.length));
      return steps[n];
    },
  };
}

export function multiplierFor(streak) {
  for (const s of RULES.streaks) if (streak >= s.from) return s.mult;
  return 1;
}

// Judge one tap against the step it was aimed at.
//   ideal  the moment the ball reaches the contact point (ms since round start)
//   tap    { t, x, k } time in ms, position 0..1000, k = 1 for a swipe
//   streak perfect touches in a row before this tap
export function judge(step, env, ideal, tap, streak) {
  const isTrick = tap.k === 1 && step.trick;
  const w = isTrick ? Math.round(step.W * RULES.trickWindowShare) : step.W;
  const d = tap.t - ideal;
  if (d < -w) return { ok: false, end: 'early' };
  if (d > w) return { ok: false, end: 'drop' };
  if (Math.abs(tap.x - step.x) > RULES.xTolerance) return { ok: false, end: 'wide' };
  const perfect = Math.abs(d) <= RULES.perfectShare * w;
  const base = isTrick ? RULES.points.trick : perfect ? env.perfect : RULES.points.clean;
  const points = Math.round(base * multiplierFor(streak));
  return { ok: true, perfect, trick: isTrick, points, streak: perfect ? streak + 1 : 0 };
}

// Replay a touch log against the seed. The score returned here is the only
// one that counts; whatever the client displayed is ignored.
export function scoreLog(seed, envKey, log) {
  const sched = makeSchedule(seed, envKey);
  const out = { valid: true, score: 0, touches: 0, perfects: 0, tricks: 0, bestStreak: 0, end: 'drop', endAt: 0 };
  if (!Array.isArray(log)) return { ...out, valid: false, end: 'bad_log' };
  let ideal = sched.step(0).T;
  let streak = 0;
  let last = -1;
  for (let i = 0; i < log.length; i++) {
    const tap = log[i];
    if (
      !tap ||
      !Number.isFinite(tap.t) ||
      !Number.isFinite(tap.x) ||
      tap.t <= last ||
      tap.x < 0 ||
      tap.x > 1000
    ) {
      return { ...out, valid: false, end: 'bad_log' };
    }
    last = tap.t;
    if (tap.t > RULES.capMs) {
      out.end = 'cap';
      out.endAt = RULES.capMs;
      if (i !== log.length - 1) out.valid = false;
      return out;
    }
    const res = judge(sched.step(i), sched.env, ideal, tap, streak);
    if (!res.ok) {
      out.end = res.end;
      out.endAt = tap.t;
      // A failed tap ends the round, so nothing may follow it.
      if (i !== log.length - 1) out.valid = false;
      return out;
    }
    out.score += res.points;
    out.touches += 1;
    if (res.perfect) out.perfects += 1;
    if (res.trick) out.tricks += 1;
    streak = res.streak;
    if (streak > out.bestStreak) out.bestStreak = streak;
    ideal = tap.t + sched.step(i + 1).T;
  }
  out.endAt = Math.min(ideal + sched.step(out.touches).W, RULES.capMs);
  if (ideal > RULES.capMs) out.end = 'cap';
  return out;
}
