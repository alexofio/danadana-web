// Danadana — adverts on the player site. Four places: a 320 × 100 banner at the bottom of the screens outside a round,
// a full-page advert after every few free rounds (held a few seconds before it can be closed), the boards painted
// into each scene, and a logo on the player's jersey. What is live comes from the portal; with nothing live, nothing
// shows and no space is taken. Adverts never touch the rules or the score.
import { api } from './api.js';
import { SCENES, setJerseyLogo } from './scenes.js';

const $ = (s) => document.querySelector(s);
const PIC = 752 / 1344; // the scene pictures' shape (width / height)
let live = null; // what the portal says is live
let device = () => '';
let queue = new Set(); // adverts shown since the last report
let bannerAd = null;
let interTimer = 0;
const pick = (list) => (list && list.length ? list[Math.floor(Math.random() * list.length)] : null);
const count = (ad) => { if (ad) queue.add(ad.id); };
async function flush() {
  if (!queue.size) return;
  const ids = [...queue];
  queue = new Set();
  try { await api('/ads/seen', { method: 'POST', auth: false, body: { device: device(), ids } }); } catch { /* a missed count is fine */ }
}
async function open(ad) {
  if (!ad || !ad.link) return;
  const w = window.open('', '_blank'); // opened in the tap itself, so the phone allows it
  try {
    const r = await api('/ads/click', { method: 'POST', auth: false, body: { device: device(), id: ad.id } });
    if (w) { w.opener = null; w.location = r.url; } else location.href = r.url;
  } catch { if (w) w.close(); }
}

// ----- banner -----
function bannerWanted() {
  if (!live || !live.banner.length) return false;
  const on = document.querySelector('.screen.on');
  if (!on) return false;
  if (on.id === 'game') return $('#result').classList.contains('on'); // never while the ball is in play
  return !['account', 'wallet', 'avatar'].includes(on.id); // forms and payments stay clear
}
// The banner is not always on: it slides up from the bottom, stays a while, eases back down out of sight, rests,
// and comes back with the next advert.
const BANNER_ON = 12000, BANNER_OFF = 60000;
let bannerUp = false, bannerFlip = 0; // is it up, and when it next changes
function drawBanner(force) {
  const box = $('#adBanner'), want = bannerWanted(), now = Date.now();
  $('#app').classList.toggle('has-ad', want);
  if (!want) {
    if (!box.hidden) { box.hidden = true; box.classList.add('out'); }
    bannerUp = false; bannerFlip = 0;
    return;
  }
  if (bannerFlip && !force && now < bannerFlip) return;
  if (bannerUp && !force) { // time to go: ease down and out
    box.classList.add('out');
    bannerUp = false; bannerFlip = now + BANNER_OFF;
    return;
  }
  if (!bannerUp) { // (back) in, with the next advert
    const others = live.banner.filter((a) => !bannerAd || a.id !== bannerAd.id);
    bannerAd = pick(others.length ? others : live.banner);
    box.querySelector('img').src = bannerAd.src;
    box.classList.toggle('link', !!bannerAd.link);
    count(bannerAd);
    box.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (bannerUp) box.classList.remove('out'); })); // a frame below the edge first, so it slides
  }
  bannerUp = true; bannerFlip = now + BANNER_ON;
}

// ----- the boards in the scene -----
let boardsAt = null; // the stage and scene on screen, to place the boards again when the screen turns or resizes
export function placeBoards(stage, env) {
  boardsAt = { stage, env, picks: {} };
  layBoards(true);
}
function layBoards(counted) {
  if (!boardsAt) return;
  const { stage, env, picks } = boardsAt;
  stage.querySelectorAll('.adboard').forEach((e) => e.remove());
  const s = SCENES[env];
  if (!live || !s) return;
  const W = stage.clientWidth, H = stage.clientHeight;
  if (!W || !H) return;
  // the picture covers the stage, pinned to the bottom and centred
  const dh = Math.max(H, W / PIC), dw = dh * PIC, left = (W - dw) / 2, top = H - dh;
  for (const slot of s.slots) {
    const ad = picks[slot.id] || (picks[slot.id] = pick(live.scene[`${env}:${slot.id}`]));
    if (!ad) continue;
    const c = slot.q.map(([x, y]) => [left + x * dw, top + y * dh]);
    // a flat box the size of the board, then bent onto its four corners
    const bw = (Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) + Math.hypot(c[2][0] - c[3][0], c[2][1] - c[3][1])) / 2;
    const bh = (Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]) + Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1])) / 2;
    const el = document.createElement('div');
    el.className = 'adboard';
    el.style.cssText = `width:${bw}px;height:${bh}px;background-image:url("${ad.src}");transform:${bend(bw, bh, c)}`;
    if (slot.tile) el.classList.add('tile');
    stage.append(el);
    if (counted) count(ad);
  }
}
// The CSS transform that carries a w × h box onto four corners (top left, top right, bottom right, bottom left).
function bend(w, h, c) {
  const src = [[0, 0], [w, 0], [w, h], [0, h]], A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = c[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gaussian elimination on the 8 × 8 system
  for (let i = 0; i < 8; i++) {
    let m = i;
    for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
    for (let r = i + 1; r < 8; r++) {
      const f = A[r][i] / A[i][i];
      for (let k = i; k < 8; k++) A[r][k] -= f * A[i][k];
      b[r] -= f * b[i];
    }
  }
  const hh = new Array(8);
  for (let i = 7; i >= 0; i--) {
    let sum = b[i];
    for (let k = i + 1; k < 8; k++) sum -= A[i][k] * hh[k];
    hh[i] = sum / A[i][i];
  }
  const [a, b2, c2, d, e, f, g, k2] = hh;
  return `matrix3d(${a},${d},0,${g},${b2},${e},0,${k2},0,0,1,0,${c2},${f},0,1)`;
}
// ----- the logo on the jersey -----
let jerseyAd = null;
export function wearLogo() {
  const ad = live ? pick(live.jersey) : null;
  if (!ad) { jerseyAd = null; setJerseyLogo(null, null); return; }
  if (jerseyAd && jerseyAd.id === ad.id) { count(ad); return; }
  jerseyAd = ad;
  const im = new Image();
  im.decoding = 'async';
  im.onload = () => { if (jerseyAd === ad) setJerseyLogo(im, ad.id); };
  im.src = ad.src;
  count(ad);
}

// ----- the full-page advert after every few free rounds -----
// Who is looking: { signedIn, balance, left, tokens, campaign } from the app. A signed-in player with tokens sees no
// full-page advert; one with an empty wallet earns tokens for each advert watched (up to the day's limit).
let who = () => ({ signedIn: false }), onReward = () => {}, say = (k) => k, onInter = () => {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function showInter(rewarded, delay) {
  const ad = pick(live.interstitial), box = $('#adInter'), close = $('#adClose'), note = $('#adNote'), me = who();
  clearTimeout(interTimer);
  interTimer = setTimeout(() => {
    const im = box.querySelector('img'), vd = box.querySelector('video');
    im.hidden = !!ad.video; vd.hidden = !ad.video;
    if (ad.video) { im.removeAttribute('src'); vd.src = ad.src; vd.play().catch(() => {}); } else im.src = ad.src;
    box.dataset.id = ad.id;
    box.classList.toggle('link', !!ad.link);
    note.className = 'adnote';
    note.textContent = rewarded ? say('ad_earn').replace('{n}', me.tokens) : !me.signedIn && live.reward ? say('ad_guest').replace('{n}', live.reward) : '';
    box.hidden = false;
    onInter(true); // the game behind stands still and goes silent
    count(ad);
    flush();
    // the hold is timed by the server from this call
    const opened = rewarded ? api('/ads/reward', { method: 'POST', body: { campaign: me.campaign, ad: ad.id } }).catch(() => null) : Promise.resolve(null);
    let left = live.seconds;
    close.disabled = true;
    const done = async () => {
      const rw = await opened;
      if (rw) {
        let res = null;
        for (let k = 0; k < 3 && !res; k++) {
          try { res = await api(`/ads/reward/${rw.id}/claim`, { method: 'POST', body: {} }); } catch (e) { if (e.code !== 'reward_early' && e.code !== 'offline') break; await sleep(1200); }
        }
        if (res && !box.hidden) { note.textContent = say('ad_earned').replace('{n}', res.tokens); note.className = 'adnote won'; }
        if (res) onReward(res);
      } else if (rewarded) note.textContent = '';
      close.disabled = false;
      close.textContent = say('ad_close');
    };
    const tick = () => {
      if (box.hidden) return;
      if (left <= 0) { done(); return; }
      close.textContent = say('ad_wait').replace('{n}', left);
      left -= 1;
      interTimer = setTimeout(tick, 1000);
    };
    tick();
  }, delay);
}
const N_KEY = 'dd_ad_n';
// A free round (practice or a free challenge) has just ended. Returns true when an advert is on its way.
export function afterFreeRound() {
  if (!live || !live.interstitial.length) return false;
  const me = who();
  if (me.signedIn && me.balance > 0) return false; // players with tokens see no full-page advert
  let n = 0;
  try { n = Number(sessionStorage.getItem(N_KEY) || 0) + 1; sessionStorage.setItem(N_KEY, String(n)); } catch { return false; }
  if (n % live.every !== 0) return false;
  showInter(me.signedIn && me.balance === 0 && me.left > 0 && me.tokens > 0, 900);
  return true;
}
// The Ranked button with an empty wallet: watch an advert now for free tokens. False when there is none to offer.
export function offerReward() {
  const me = who();
  if (!live || !live.interstitial.length || !(me.signedIn && me.balance === 0 && me.left > 0 && me.tokens > 0)) return false;
  showInter(true, 0);
  return true;
}

export async function initAds(getDevice, hooks = {}) {
  device = getDevice;
  if (hooks.who) who = hooks.who;
  if (hooks.onReward) onReward = hooks.onReward;
  if (hooks.say) say = hooks.say;
  if (hooks.onInter) onInter = hooks.onInter;
  try { live = await api('/ads', { auth: false }); } catch { live = null; }
  if (!live || !live.on) { live = null; return; }
  $('#adBanner').addEventListener('click', () => open(bannerAd));
  for (const el of $('#adInter').querySelectorAll('img, video')) el.addEventListener('click', () => open(live.interstitial.find((a) => a.id === $('#adInter').dataset.id)));
  $('#adClose').addEventListener('click', () => { const v = $('#adInter video'); v.pause(); v.removeAttribute('src'); v.load(); $('#adInter').hidden = true; clearTimeout(interTimer); onInter(false); drawBanner(true); });
  // the banner follows the screens: watch which one is on, and the result card
  new MutationObserver(() => drawBanner(false)).observe($('#app'), { attributes: true, attributeFilter: ['class'], subtree: true });
  setInterval(() => drawBanner(false), 1000);
  setInterval(flush, 5000);
  addEventListener('pagehide', flush);
  addEventListener('resize', () => layBoards(false));
  wearLogo();
  drawBanner(true);
}
