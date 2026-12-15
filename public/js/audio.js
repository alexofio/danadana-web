// Sound: short touch sounds and one looping background per scene (made in ElevenLabs, 15 Dec 2026).
// Web Audio, started by the player's first tap (phones refuse sound before that). Everything fails silent: a missing
// file or a phone without Web Audio just means no sound. The player's choice is kept in dd_sound.
const KEY = 'dd_sound';
const SFX = {
  kick: 'audio/kick.mp3', head: 'audio/head.mp3', bounce: 'audio/bounce.mp3', trick: 'audio/trick.mp3', whistle: 'audio/whistle.mp3',
  // Four marimba chimes, lowest to highest: a run of perfect touches climbs through them.
  perfect: ['audio/perfect-1.mp3', 'audio/perfect-2.mp3', 'audio/perfect-3.mp3', 'audio/perfect-4.mp3'],
};
// Four takes of each scene's background. A round gets a take it did not have last time, started at a random point.
// `loop` is the exact loop length in seconds: each file is the loop plus its own first 0.6 s again, and we loop
// from LEAD to LEAD + loop, so the join never touches the silence an MP3 carries at its edges.
const LEAD = 0.15;
const LONG = 28, SHORT = 23.000249;
const AMBIENT = {
  mtaani: [LONG, LONG, SHORT, LONG].map((loop, i) => ({ url: `audio/amb-mtaani-${i + 1}.mp3`, loop })),
  ufukweni: [SHORT, LONG, SHORT, LONG].map((loop, i) => ({ url: `audio/amb-ufukweni-${i + 1}.mp3`, loop })),
  uwanjani: [LONG, LONG, LONG, LONG].map((loop, i) => ({ url: `audio/amb-uwanjani-${i + 1}.mp3`, loop })),
};
const LEVEL = { kick: 0.9, head: 0.75, bounce: 0.8, perfect: 0.4, trick: 0.5, whistle: 0.45, ambient: 0.55 };

let ctx = null;
let hush = null; // the silent <audio> element that keeps an iPhone's sound on (see unlock)
const SILENCE = 'data:audio/wav;base64,UklGRvQHAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YdAHAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
let master = null;
const buffers = new Map(); // url → AudioBuffer, or a promise of one
const lead = new Map(); // url → seconds of silence before the sound starts (skipped, so a touch is heard at once)
const lastTake = {}; // scene → the take its last round had
let amb = null; // { url, src, gain }

export function soundWanted() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setSound(on) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
  if (master) master.gain.value = on ? 1 : 0;
  if (!on) { stopAmbient(); if (hush) hush.pause(); }
}

// Call from a tap. Makes the audio context (once) and fetches the touch sounds.
// Phones only let sound start inside a tap, and an iPhone can put it back to sleep (a call, the lock screen,
// another app), so this runs on every tap anywhere on the page (see the listeners below), not just at round start.
// A full-page advert is up: all game sound stops dead and stays stopped (taps on the advert must not wake it)
// until the advert is closed.
let held = false;
export function hold(on) {
  held = !!on;
  if (!ctx) return;
  if (held) { ctx.suspend().catch(() => {}); if (hush) hush.pause(); } else if (soundWanted()) unlock();
}
export function unlock() {
  if (held) return;
  if (!soundWanted()) return;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // iPhone: treat this as media, so the ring/silent switch does not mute the game (the Sauti switch still does).
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    try { ctx = new AC(); } catch { return; }
    // iPhone browsers without that setting (Opera, Chrome and others are all built on Safari's engine): a silent
    // looping <audio> element, started in this tap, has the same effect.
    if (!navigator.audioSession && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
      try {
        hush = new Audio(SILENCE);
        hush.loop = true;
        hush.setAttribute('playsinline', '');
        const p = hush.play();
        if (p && p.catch) p.catch(() => {});
      } catch {}
    }
    master = ctx.createGain();
    master.connect(ctx.destination);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { ctx.suspend().catch(() => {}); if (hush) hush.pause(); } });
    Object.values(SFX).flat().forEach(load);
  }
  if (hush && hush.paused) { const p = hush.play(); if (p && p.catch) p.catch(() => {}); }
  if (ctx.state !== 'running') {
    const p = ctx.resume();
    if (p && p.catch) p.catch(() => {});
    // older iPhones only wake once a sound is actually started inside the tap: one silent sample
    try {
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, 22050);
      src.connect(ctx.destination);
      src.start(0);
    } catch {}
  }
}
if (typeof document !== 'undefined') {
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, unlock, { capture: true, passive: true });
}

function load(url) {
  if (!buffers.has(url)) {
    buffers.set(url, fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('missing'))))
      .then((d) => new Promise((ok, no) => { try { const r = ctx.decodeAudioData(d, ok, no); if (r && r.catch) r.catch(no); } catch (e) { no(e); } }))
      .then((b) => { buffers.set(url, b); lead.set(url, firstSound(b)); return b; })
      .catch(() => { buffers.delete(url); return null; })); // not kept as failed: the next round tries again
  }
  return Promise.resolve(buffers.get(url));
}

function firstSound(b) {
  const d = b.getChannelData(0), n = Math.min(d.length, Math.floor(b.sampleRate * 0.2));
  for (let i = 0; i < n; i++) if (d[i] > 0.01 || d[i] < -0.01) return Math.max(0, i / b.sampleRate - 0.002);
  return 0;
}

// The countdown: a short wooden note for 3, 2 and 1, and a higher, longer one for the start. Made here, not from a
// file, because the first of them sounds the moment a round opens, before any file could have arrived.
function tone(go) {
  const t0 = ctx.currentTime + 0.01, f = go ? 988 : 659, len = go ? 0.55 : 0.22;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(go ? 0.5 : 0.4, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  g.connect(master);
  for (const [mult, level] of [[1, 1], [2, 0.35], [4, 0.12]]) { // the note and two overtones, like a struck bar
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f * mult;
    og.gain.value = level;
    o.connect(og).connect(g);
    o.start(t0);
    o.stop(t0 + len + 0.05);
  }
}

// Play a touch sound now. vol 0..1 scales its level; kicks vary a little in pitch so they don't sound stamped out.
export function play(name, vol = 1, run = 1) {
  if (!ctx || !soundWanted()) return;
  if (name === 'count' || name === 'go') return tone(name === 'go');
  let url = SFX[name], rate = 1;
  if (Array.isArray(url)) {
    // run = perfect touches in a row: 1,2,3,4 play the four chimes in turn, then round again a little higher each time.
    const k = Math.max(0, run - 1);
    rate = 1 + Math.min(3, Math.floor(k / url.length)) * 0.06;
    url = url[k % url.length];
  } else if (name === 'kick' || name === 'head' || name === 'bounce') rate = 0.94 + Math.random() * 0.12;
  const b = buffers.get(url);
  if (!b || typeof b.then === 'function') return; // not loaded yet: skip, never late
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = Math.max(0, Math.min(1, vol)) * (LEVEL[name] ?? 0.7);
  src.connect(g).connect(master);
  src.start(0, lead.get(url) || 0);
}

// The scene's background sound, looping, faded in. Skipped on data-saver and 2G (the largest sound files).
export async function startAmbient(env) {
  if (!ctx || !soundWanted()) return;
  const c = navigator.connection;
  if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return;
  const takes = AMBIENT[env];
  if (!takes) return;
  let i = Math.floor(Math.random() * takes.length);
  if (i === lastTake[env]) i = (i + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length;
  lastTake[env] = i;
  const { url, loop } = takes[i];
  stopAmbient();
  for (const list of Object.values(AMBIENT)) for (const t of list) if (t.url !== url) buffers.delete(t.url); // keep one long sound in memory, not twelve
  const mine = (amb = { url, src: null, gain: null });
  const b = await load(url);
  if (!b || amb !== mine) return; // missing, or the player has moved on
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.loop = true;
  src.loopStart = LEAD;
  src.loopEnd = Math.min(LEAD + loop, b.duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, ctx.currentTime);
  g.gain.linearRampToValueAtTime(LEVEL.ambient, ctx.currentTime + 1.2);
  src.connect(g).connect(master);
  src.start(0, LEAD + Math.random() * (loop - 1));
  mine.src = src;
  mine.gain = g;
}
export function stopAmbient() {
  const a = amb;
  amb = null;
  if (!a || !a.src || !ctx) return;
  try {
    a.gain.gain.cancelScheduledValues(ctx.currentTime);
    a.gain.gain.setValueAtTime(a.gain.gain.value, ctx.currentTime);
    a.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
    a.src.stop(ctx.currentTime + 0.45);
  } catch {}
}
// For the automated checks only.
export const debugState = () => ({ ctx: ctx ? ctx.state : null, wanted: soundWanted(), session: (navigator.audioSession || {}).type || (hush ? (hush.paused ? 'hush paused' : 'hush on') : null), loaded: [...buffers].filter(([, b]) => b && typeof b.then !== 'function').map(([u]) => u), ambient: amb ? amb.url : null, playing: !!(amb && amb.src) });
