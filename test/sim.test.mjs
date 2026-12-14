import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSchedule, scoreLog, judge, multiplierFor, RULES, ENVS } from '../public/js/sim.js';

// Build a log by tapping every step at a chosen offset from the ideal moment.
function play(seed, env, touches, offset = () => 0, kind = () => 0) {
  const s = makeSchedule(seed, env);
  const log = [];
  let ideal = s.step(0).T;
  for (let i = 0; i < touches; i++) {
    const st = s.step(i);
    const t = ideal + offset(i, st);
    log.push({ t, x: st.x, k: kind(i, st) });
    ideal = t + s.step(i + 1).T;
  }
  return log;
}

test('same seed gives the same ball; different seeds differ', () => {
  const a = makeSchedule('abc', 'mtaani');
  const b = makeSchedule('abc', 'mtaani');
  const c = makeSchedule('abd', 'mtaani');
  const A = [], B = [], C = [];
  for (let i = 0; i < 200; i++) { A.push(a.step(i)); B.push(b.step(i)); C.push(c.step(i)); }
  assert.deepEqual(A, B);
  assert.notDeepEqual(A, C);
});

test('steps can be read in any order', () => {
  const a = makeSchedule('order', 'ufukweni');
  const late = a.step(40);
  const b = makeSchedule('order', 'ufukweni');
  for (let i = 0; i < 40; i++) b.step(i);
  assert.deepEqual(b.step(40), late);
});

test('speed rises to a cap and the window narrows', () => {
  const s = makeSchedule('speed', 'mtaani');
  assert.equal(s.step(0).T, RULES.firstDropMs);
  assert.equal(s.step(1).W, RULES.windowStartMs);
  assert.equal(s.step(150).W, RULES.windowEndMs);
  assert.equal(s.step(400).W, RULES.windowEndMs);
  const avg = (from) => { let t = 0; for (let i = from; i < from + 10; i++) t += s.step(i).T; return t / 10; };
  assert.ok(avg(150) < avg(1) * 0.65);
  assert.ok(Math.abs(avg(150) - avg(300)) < 60);
});

test('ball stays in the field; only the beach has wind', () => {
  for (const env of Object.keys(ENVS)) {
    const s = makeSchedule('field', env);
    let gusts = 0;
    for (let i = 0; i < 300; i++) {
      const st = s.step(i);
      assert.ok(st.x >= RULES.xMin && st.x <= RULES.xMax);
      if (st.gust) gusts++;
    }
    if (env === 'ufukweni') assert.ok(gusts > 50); else assert.equal(gusts, 0);
  }
});

test('perfect play: streak multipliers apply to following touches', () => {
  const r = scoreLog('p', 'mtaani', play('p', 'mtaani', 30));
  assert.equal(r.valid, true);
  assert.equal(r.touches, 30);
  assert.equal(r.perfects, 30);
  // 10 at x1, 15 at x1.5 (23 each, rounded), 5 at x2
  assert.equal(r.score, 10 * 15 + 15 * 23 + 5 * 30);
  assert.equal(r.end, 'drop');
});

test('stadium pays 20 for a perfect touch', () => {
  const r = scoreLog('s', 'uwanjani', play('s', 'uwanjani', 5));
  assert.equal(r.score, 100);
});

test('clean but not perfect scores 10 and resets the streak', () => {
  const s = makeSchedule('c', 'mtaani');
  const off = (i, st) => Math.round(st.W * 0.8);
  const r = scoreLog('c', 'mtaani', play('c', 'mtaani', 12, off));
  assert.equal(r.perfects, 0);
  assert.equal(r.score, 120);
  assert.equal(r.bestStreak, 0);
  assert.ok(s);
});

test('a swipe scores a trick only where one is offered', () => {
  const s = makeSchedule('t', 'mtaani');
  let n = 1; while (!s.step(n).trick) n++;
  const r = scoreLog('t', 'mtaani', play('t', 'mtaani', n + 1, () => 0, (i, st) => (st.trick ? 1 : 0)));
  assert.equal(r.tricks >= 1, true);
  const plain = scoreLog('t', 'mtaani', play('t', 'mtaani', n + 1));
  assert.ok(r.score > plain.score);
  // swiping everywhere earns nothing extra where no trick is offered
  const all = scoreLog('t', 'mtaani', play('t', 'mtaani', n + 1, () => 0, () => 1));
  assert.equal(all.score, r.score);
});

test('early tap, late tap and a tap away from the ball each end the round', () => {
  const s = makeSchedule('e', 'mtaani');
  const good = play('e', 'mtaani', 3);
  const ideal = good[2].t + s.step(3).T;
  const st = s.step(3);
  const early = scoreLog('e', 'mtaani', [...good, { t: ideal - st.W - 1, x: st.x, k: 0 }]);
  assert.deepEqual([early.end, early.touches, early.valid], ['early', 3, true]);
  const late = scoreLog('e', 'mtaani', [...good, { t: ideal + st.W + 1, x: st.x, k: 0 }]);
  assert.equal(late.end, 'drop');
  const wide = scoreLog('e', 'mtaani', [...good, { t: ideal, x: Math.min(1000, st.x + RULES.xTolerance + 1), k: 0 }]);
  assert.equal(wide.end, 'wide');
  assert.equal(wide.score, 45);
});

test('entries after a failed tap, or out of order, make the log invalid', () => {
  const good = play('v', 'mtaani', 3);
  const bad = [...good, { t: good[2].t + 1, x: 500, k: 0 }, { t: good[2].t + 5000, x: 500, k: 0 }];
  assert.equal(scoreLog('v', 'mtaani', bad).valid, false);
  assert.equal(scoreLog('v', 'mtaani', [good[1], good[0]]).valid, false);
  assert.equal(scoreLog('v', 'mtaani', 'nope').valid, false);
  assert.equal(scoreLog('v', 'mtaani', [{ t: NaN, x: 1, k: 0 }]).valid, false);
});

test('a log replayed against another seed or environment does not score the same', () => {
  const log = play('mine', 'mtaani', 60);
  const own = scoreLog('mine', 'mtaani', log);
  const other = scoreLog('theirs', 'mtaani', log);
  const otherEnv = scoreLog('mine', 'uwanjani', log);
  assert.equal(own.touches, 60);
  assert.ok(other.touches < 60);
  assert.ok(otherEnv.touches < 60);
});

test('a round stops at the 5 minute cap', () => {
  const s = makeSchedule('cap', 'mtaani');
  const log = []; let ideal = s.step(0).T; let i = 0;
  while (ideal <= RULES.capMs) { log.push({ t: ideal, x: s.step(i).x, k: 0 }); i++; ideal += s.step(i).T; }
  const r = scoreLog('cap', 'mtaani', log);
  assert.equal(r.end, 'cap');
  assert.equal(r.valid, true);
  const over = scoreLog('cap', 'mtaani', [...log, { t: ideal, x: s.step(i).x, k: 0 }]);
  assert.equal(over.end, 'cap');
  assert.equal(over.touches, r.touches);
});

test('judge and multiplier basics', () => {
  assert.equal(multiplierFor(0), 1);
  assert.equal(multiplierFor(10), 1.5);
  assert.equal(multiplierFor(25), 2);
  const st = { T: 1000, W: 100, zone: 0, x: 500, trick: true, gust: 0 };
  assert.equal(judge(st, ENVS.mtaani, 1000, { t: 1000, x: 500, k: 1 }, 0).points, 30);
  assert.equal(judge(st, ENVS.mtaani, 1000, { t: 1070, x: 500, k: 1 }, 0).ok, false); // trick window is 60
  assert.equal(judge(st, ENVS.mtaani, 1000, { t: 1070, x: 500, k: 0 }, 0).points, 10);
});
