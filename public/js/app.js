import { Game } from './game.js';
import { mountScene, unmountScene, warmScenes, motionWanted, setMotion, setLook, drawPose, TONES, KIT, PARTS, HAIR, charOf, standSrc } from './scenes.js';
import * as snd from './audio.js';
import { initAds, placeBoards, wearLogo, afterFreeRound, offerReward } from './ads.js';
import { STRINGS, getLang, setLang } from './i18n.js';
import { api, token, setToken } from './api.js';

const $ = (s) => document.querySelector(s);
let lang = getLang();
let env = 'mtaani';
let game = null;

const t = (k) => STRINGS[lang][k] ?? k;

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-ph]').forEach((el) => { el.placeholder = t(el.dataset.ph); });
  document.querySelectorAll('[data-t]').forEach((el) => {
    el.textContent = t(el.dataset.t);
  });
  document.querySelectorAll('[data-lang]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  });
  showBest();
  showMotion();
}

function showMotion() {
  for (const [id, on] of [['#btnMotion', motionWanted()], ['#btnSound', snd.soundWanted()]]) {
    const b = $(id);
    b.setAttribute('aria-checked', String(on));
    b.querySelector('small').textContent = t(on ? 'on' : 'off');
  }
}

function bestKey(e) {
  return `dd_best_${e}`;
}
function getBest(e) {
  try {
    return Number(localStorage.getItem(bestKey(e))) || 0;
  } catch {
    return 0;
  }
}
function saveBest(e, v) {
  try {
    localStorage.setItem(bestKey(e), String(v));
  } catch {}
}
function showBest() {
  $('#best').textContent = `${t('best')}: ${getBest(env)}`;
}

function show(id) {
  // Leaving the round by any road (back, an error, an advert, a refusal) ends its sound, its clip and its drawing loop.
  // Before 24 Dec 2026 only the back button did, so the scene's sound could carry on over the home screen.
  if (id !== 'game') quietGame();
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === id));
}
function quietGame() {
  snd.stopAmbient();
  unmountScene($('#stage'));
  if (game) { game.destroy(); game = null; }
}

function newSeed() {
  const a = new Uint32Array(2);
  crypto.getRandomValues(a);
  return a[0].toString(36) + a[1].toString(36);
}

// Test hook, local development only: ?bot=25 plays 25 perfect touches then stops.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname) || location.hostname.endsWith('.localhost');
function botOption() {
  const v = new URLSearchParams(location.search).get('bot');
  return isLocal && v ? { touches: Number(v) || 0 } : null;
}

// One round. Practice: a seed made here, the place the player chose, nothing sent anywhere.
// Ranked: the seed and the place of the day come from the server, and the touch log goes back to be scored there.
let last = null; // how the round on screen was started, for "play again"
function start(opts = {}) {
  const ranked = opts.round || null;
  const chal = opts.challenge || null; // a challenge between friends: the seed comes from the server, same for all
  const playEnv = ranked ? ranked.env : chal ? chal.env : 'mtaani'; // practice stays on the street; the place picked on home is for the challenge
  last = ranked ? 'ranked' : chal ? 'challenge' : 'practice';
  $('#btnRoom').hidden = !chal;
  $('#btnAgain').hidden = !!chal;
  $('#btnShareRes').hidden = !!chal;
  $('#rivals').hidden = !(chal && chal.live);
  $('#lastUp').hidden = true;
  stopBeat();
  let liveTouches = 0;
  if (chal && chal.live) startBeat(chal.code, () => liveTouches);
  show('game');
  mountScene($('#stage'), playEnv);
  wearLogo(); // a sponsor's logo on the jersey and artwork on the scene's boards, when any are live
  placeBoards($('#stage'), playEnv);
  snd.unlock(); // start() always follows a tap, which is when a phone allows sound
  snd.startAmbient(playEnv);
  $('#result').classList.remove('on');
  $('#resErr').textContent = '';
  $('#btnRetry').hidden = true;
  if (game) game.destroy();
  game = new Game($('#field'), {
    env: playEnv,
    seed: ranked ? ranked.seed : chal ? chal.seed : newSeed(),
    best: getBest(playEnv),
    bot: botOption(),
    labels: { perfect: t('perfect'), clean: t('clean'), trick: t('trick'), go: t('go') },
    onSound: snd.play,
    onHud: ({ score, touches, mult }) => {
      $('#hudScore').textContent = score;
      $('#hudTouches').textContent = touches;
      $('#hudMult').textContent = mult > 1 ? `×${mult}` : '';
      liveTouches = touches;
    },
    onEnd: (r) => {
      $('#resReason').textContent = t(`end_${r.end}`);
      $('#resScore').textContent = r.score;
      $('#resTouches').textContent = r.touches;
      $('#resPerfects').textContent = r.perfects;
      if (ranked) {
        $('#resRank').textContent = '';
        $('#resName').hidden = true;
        $('#resBest').textContent = t('res_checking');
        $('#btnAgain').disabled = true;
        handIn({ id: ranked.id, log: r.log });
      } else if (chal) {
        stopBeat();
        $('#lastUp').hidden = true;
        $('#resRank').textContent = '';
        $('#resName').hidden = true;
        $('#resBest').textContent = t('ch_sending');
        $('#btnRoom').disabled = true;
        handInCh({ code: chal.code, log: r.log });
      } else {
        const prev = getBest(playEnv);
        const isBest = r.score > prev;
        if (isBest) saveBest(playEnv, r.score);
        $('#resBest').textContent = isBest ? t('newBest') : `${t('best')}: ${prev}`;
        if (playEnv === 'mtaani') postFree(r);
      }
      lastScore = r.score;
      if (!ranked) afterFreeRound(); // ranked rounds are advert-free
      try { localStorage.setItem('dd_played', '1'); } catch {}
      $('#homeHow').hidden = true; // the steps stay under Menu → How to play
      $('#result').classList.add('on');
      if (isLocal) window.__lastRound = r; // read by the automated checks
    },
  });
  if (isLocal) { window.__game = game; window.__snd = snd; }
}

// ---------- your player: name, gender, skin tone, kit colours, hairstyle ----------
// Kept on the phone (dd_avatar) so it works without signing in; a signed-in player's choice is also saved to the account.
function savedAvatar() {
  try { const a = JSON.parse(localStorage.getItem('dd_avatar') || 'null'); if (a && typeof a === 'object') return a; } catch {}
  return { tone: 4, topColour: 'gold' };
}
let avatar = savedAvatar();
let avDraft = { ...avatar };
let avTimer = 0;
setLook(avatar);
function drawAvatar() {
  const c = $('#avView'), x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  return drawPose(x, 'ready', c.width / 2, c.height - 14, c.height - 40);
}
function previewAvatar() {
  // the recoloured picture needs its mask, which may still be arriving: draw now and again until it is done
  clearInterval(avTimer);
  let tries = 0;
  const go = () => { if (drawAvatar() || ++tries > 40) clearInterval(avTimer); };
  avTimer = setInterval(go, 120);
  go();
}
function swatches(box, items, current, pick, label) {
  box.innerHTML = '';
  for (const [key, rgb] of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = `rgb(${rgb.join(',')})`;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(String(key) === String(current)));
    b.setAttribute('aria-label', label(key));
    b.addEventListener('click', () => pick(key));
    box.append(b);
  }
}
const AV_KEYS = ['topColour', 'bottomColour', 'sockColour', 'bootColour'];
let avPart = 'top'; // which piece of kit the colour row is showing
function showAvatar() {
  const g = avDraft.gender === 'f' ? 'f' : 'm';
  for (const b of $('#avGender').children) b.setAttribute('aria-checked', String(b.dataset.g === g));
  swatches($('#avTones'), Object.entries(TONES), avDraft.tone, (k) => { avDraft.tone = Number(k); setLook(avDraft, true); showAvatar(); }, (k) => t('av_tone_n').replace('{n}', k));
  for (const b of $('#avParts').children) b.setAttribute('aria-selected', String(b.dataset.part === avPart));
  const P = PARTS[avPart];
  swatches($('#avTops'), Object.entries(KIT), avDraft[P.field] || P.drawn, (k) => { avDraft[P.field] = k; setLook(avDraft, true); showAvatar(); }, (k) => `${t(`av_p_${avPart}`)}: ${k}`);
  const box = $('#avChars'), styles = HAIR[g];
  if (!styles.some(([h]) => h === avDraft.hair)) avDraft.hair = styles[0][0];
  box.innerHTML = '';
  for (const [hair, set] of styles) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'char';
    b.style.backgroundImage = `url(${standSrc(set)})`;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(hair === avDraft.hair));
    b.setAttribute('aria-label', t(`av_hair_${hair}`));
    b.addEventListener('click', () => { avDraft.hair = hair; setLook(avDraft, true); showAvatar(); });
    box.append(b);
  }
  $('#avHairNote').hidden = styles.length > 1;
  previewAvatar();
}
for (const b of $('#avGender').children) b.addEventListener('click', () => { avDraft.gender = b.dataset.g; avDraft.hair = HAIR[b.dataset.g][0][0]; setLook(avDraft, true); showAvatar(); });
for (const b of $('#avParts').children) b.addEventListener('click', () => { avPart = b.dataset.part; showAvatar(); });
$('#btnAvatar').addEventListener('click', () => {
  avDraft = { ...avatar };
  avPart = 'top';
  $('#errAv').textContent = '';
  $('#inAvName').value = player ? player.displayName || '' : myName();
  show('avatar');
  setLook(avDraft, true);
  showAvatar();
});
$('#avBack').addEventListener('click', () => { clearInterval(avTimer); setLook(avatar); show('menu'); drawMenu(); });
$('#avSave').addEventListener('click', async () => {
  // the name first: if it is refused the player stays here to fix it (it is the same name the boards show)
  $('#errAv').textContent = '';
  const name = $('#inAvName').value.trim(), had = player ? player.displayName || '' : myName();
  if (name && name !== had) {
    $('#avSave').disabled = true;
    try {
      if (player) player = (await api('/me', { method: 'POST', body: { displayName: name } })).player;
      else { const d = await api('/free/name', { method: 'POST', auth: false, body: { device: device(), name } }); chMe.name = d.name; showFree(d.board); }
    } catch (e) { $('#errAv').textContent = errText(e); return; } finally { $('#avSave').disabled = false; }
  }
  avatar = { gender: avDraft.gender === 'f' ? 'f' : 'm', hair: avDraft.hair || 'fade', tone: avDraft.tone };
  for (const k of AV_KEYS) if (avDraft[k]) avatar[k] = avDraft[k];
  try { localStorage.setItem('dd_avatar', JSON.stringify(avatar)); } catch {}
  setLook(avatar);
  clearInterval(avTimer);
  if (token()) api('/me', { method: 'POST', body: { avatar } }).catch(() => {}); // best effort: the phone's copy is what the game uses
  show('menu');
  drawMenu();
  drawChip();
});

// ---------- free play: the open score board, and sharing ----------
// No sign-in: this phone has a random key of its own, and the board knows it only by that key.
function device() {
  let d = '';
  try { d = localStorage.getItem('dd_dev') || ''; } catch {}
  if (!/^[a-f0-9]{64}$/.test(d)) {
    const a = new Uint8Array(32);
    crypto.getRandomValues(a);
    d = [...a].map((x) => x.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem('dd_dev', d); } catch {}
  }
  return d;
}
let freeBoard = null;
function fillRank(ol, b) {
  ol.innerHTML = '';
  if (!b.top.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = t('fb_empty');
    ol.append(li);
    return;
  }
  for (const r of b.top) {
    const li = document.createElement('li');
    if (r.me) li.className = 'me';
    const n = document.createElement('span');
    n.className = 'n';
    n.textContent = r.place;
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = r.name || t('fb_anon');
    if (r.me) { const sm = document.createElement('small'); sm.textContent = t('fb_you'); who.append(sm); }
    const sc = document.createElement('span');
    sc.className = 'sc';
    sc.textContent = r.score;
    li.append(n, who, sc);
    ol.append(li);
  }
}
function showFree(b) {
  if (b) freeBoard = b;
  if (!freeBoard) return;
  $('#fbCount').textContent = t('fb_count').replace('{n}', freeBoard.players);
  drawChip();
  fillRank($('#fbList'), freeBoard);
}
async function loadFree() {
  try { showFree((await api(`/free/board?device=${device()}&limit=5`, { auth: false })).board); } catch { /* the home screen works without it */ }
}
async function openFree() {
  show('fboard');
  $('#errFb').textContent = '';
  $('#fbMe').textContent = '…';
  let b;
  try { b = (await api(`/free/board?device=${device()}&limit=50`, { auth: false })).board; } catch (e) { $('#fbMe').textContent = ''; $('#errFb').textContent = errText(e); return; }
  $('#fbCount2').textContent = t('fb_count').replace('{n}', b.players);
  $('#fbMe').textContent = b.me.place ? `${t('fb_rank').replace('{r}', b.me.place)} · ${b.me.name || t('fb_anon')} · ${b.me.score}` : t('fb_none');
  fillRank($('#fbFull'), b);
}
// A finished practice round goes to the board. If the phone is offline the round simply isn't counted.
async function postFree(r) {
  $('#resRank').textContent = '';
  $('#resName').hidden = true;
  $('#resNameErr').textContent = '';
  try {
    const d = await api('/free/rounds', { method: 'POST', auth: false, body: { device: device(), seed: r.seed, log: r.log } });
    showFree(d.board);
    $('#resRank').textContent = d.board.me.place ? `${t('fb_rank').replace('{r}', d.board.me.place)} · ${t('fb_count').replace('{n}', d.board.players)}` : t('fb_count').replace('{n}', d.board.players);
    $('#resName').hidden = !!d.board.me.name || !d.board.me.place;
  } catch { /* no board this time */ }
}
$('#resName').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  $('#resNameErr').textContent = '';
  try {
    const d = await api('/free/name', { method: 'POST', auth: false, body: { device: device(), name: $('#inNick').value } });
    showFree(d.board);
    $('#resName').hidden = true;
    $('#resRank').textContent = `${d.name} · ${t('fb_rank').replace('{r}', d.board.me.place || '-')}`;
  } catch (e) { $('#resNameErr').textContent = errText(e); }
});
// Send the game to a friend or a group: the phone's own share sheet, or WhatsApp where there is none.
let lastScore = 0;
async function share(withScore) {
  const url = `${location.origin}/`;
  const text = withScore && lastScore > 0 ? t('share_text_score').replace('{s}', lastScore) : t('share_text');
  if (navigator.share) {
    try { await navigator.share({ title: 'Danadana', text, url }); } catch { /* closed without sharing */ }
    return;
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener');
}
$('#btnShare').addEventListener('click', () => share(false));
$('#btnShareRes').addEventListener('click', () => share(true));
$('#btnFreeAll').addEventListener('click', openFree);
$('#fbBack').addEventListener('click', () => { show('home'); loadFree(); });

// ---------- ranked rounds ----------
const PENDING = 'dd_pending';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function keepPending(v) {
  try { if (v) localStorage.setItem(PENDING, JSON.stringify({ ...v, at: Date.now() })); else localStorage.removeItem(PENDING); } catch {}
}
// Send the touch log for scoring. Tries three times; the log is kept on the phone until the server has it.
async function handIn(p, quiet = false) {
  keepPending(p);
  let res = null;
  let err = null;
  for (let i = 0; i < 3 && !res; i++) {
    try { res = await api(`/rounds/${p.id}/finish`, { method: 'POST', body: { log: p.log } }); } catch (e) { err = e; if (e.status && e.status < 500) break; await wait(1500); }
  }
  if (quiet) { if (res || (err && err.status && err.status < 500)) keepPending(null); return; }
  $('#btnAgain').disabled = false;
  if (!res) {
    if (err && err.status && err.status < 500) { keepPending(null); $('#resBest').textContent = ''; $('#resErr').textContent = errText(err); return; }
    $('#resBest').textContent = '';
    $('#resErr').textContent = t('res_send_fail');
    $('#btnRetry').hidden = false;
    $('#btnRetry').onclick = () => { $('#btnRetry').hidden = true; $('#resErr').textContent = ''; $('#resBest').textContent = t('res_checking'); handIn(p); };
    return;
  }
  keepPending(null);
  const r = res.result;
  // The server's score is the one that counts.
  $('#resScore').textContent = r.score;
  $('#resTouches').textContent = r.touches;
  $('#resPerfects').textContent = r.perfects;
  if (r.status !== 'done') { $('#resBest').textContent = t('res_void'); return; }
  $('#resBest').textContent = res.rank ? `${t('place')} ${res.rank} ${t('of')} ${res.players} · ${t('best_today')}: ${res.best}` : '';
  if (isLocal) window.__lastRanked = res;
}
let starting = false; // one round request at a time: a second tap while the first is on its way must not open another round
async function startRanked() {
  if (starting) return;
  $('#errHome').textContent = '';
  if (!campaign) return;
  if (!player) { $('#btnSignin').click(); return; }
  const b = $('#btnRanked');
  starting = true;
  b.disabled = true;
  $('#xcPlay').disabled = true;
  $('#btnAgain').disabled = true;
  try {
    const r = await api('/rounds', { method: 'POST', body: { campaign: campaign.code, env: canPick() ? env : undefined } });
    $('#walBal').textContent = Number(r.balance).toLocaleString('en');
    if (wal) wal.balance = Number(r.balance);
    refreshWallet().catch(() => {}); // the balance decides whether full-page adverts show
    start({ round: r.round });
  } catch (e) {
    if (e.code === 'no_tokens' && offerReward()) { show('home'); } else if (e.code === 'no_tokens' && campaign.sell === false) { show('home'); $('#errHome').textContent = t('err_no_tokens_free'); } else if (e.code === 'no_tokens') { $('#btnWallet').click(); setTimeout(() => { $('#errWallet').textContent = errText(e); }, 600); } else { show('home'); $('#errHome').textContent = errText(e); }
  } finally {
    starting = false;
    b.disabled = false;
    $('#btnAgain').disabled = false;
    if (isChallenge()) drawChallenge(); else $('#xcPlay').disabled = false;
  }
}

// ---------- leaderboard ----------
function prizeText(p) {
  return [p.tzs ? `TZS ${Number(p.tzs).toLocaleString('en')}` : '', p.tokens ? `${p.tokens} ${t('tokens').toLowerCase()}` : ''].filter(Boolean).join(' + ');
}
// A free daily challenge (Christmas Challenge) shows three boards: the challenge today, today's free-play board, and
// the best of the whole campaign. Any other campaign shows its day board alone, as before.
let brdTab = 'ch';
// May this visitor pick the place for a challenge round? Only where the campaign says so and it is open to them.
const canPick = () => !!(campaign && campaign.pickEnv && campaign.available !== false && campaign.status === 'live');
function drawPlaces() {
  const open = canPick() ? campaign.envs || [] : [];
  document.querySelectorAll('[data-env]').forEach((b) => {
    const e = b.dataset.env;
    if (e === 'mtaani') return;
    b.disabled = !open.includes(e);
    const tag = b.querySelector('.tag'); tag.dataset.t = b.disabled ? 'tag_ranked' : 'tag_ch'; tag.textContent = t(tag.dataset.t);
  });
  if (!open.includes(env) && env !== 'mtaani') { env = 'mtaani'; document.querySelectorAll('[data-env]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.env === env))); }
  $('#pickHint').hidden = !open.length;
  warmScenes(['mtaani', ...open]); // fetched ahead, so a round opens on its own place at once
}
const isChallenge = () => !!(campaign && campaign.dailyTokens);
function boardShell(tab) {
  brdTab = tab;
  show('board');
  $('#errBoard').textContent = '';
  $('#brdCamp').textContent = campaign ? campaign.name : '';
  $('#brdTabs').hidden = !isChallenge();
  document.querySelector('#board .boardh').textContent = isChallenge() ? t('boards_h') : t('board_h');
  document.querySelectorAll('#brdTabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $('#brdList').innerHTML = '';
  $('#brdPrizes').innerHTML = '';
  $('#brdPrizesH').hidden = tab !== 'ch';
  $('#brdMeta').textContent = '';
  $('#brdMe').textContent = '…';
}
function rankRow(place, name, score, me, small) {
  const li = document.createElement('li');
  if (me) li.className = 'me';
  const n = document.createElement('span'); n.className = 'n'; n.textContent = place;
  const who = document.createElement('span'); who.className = 'who'; who.textContent = name;
  if (small) { const s = document.createElement('small'); s.textContent = small; who.append(s); }
  const sc = document.createElement('span'); sc.className = 'sc'; sc.textContent = Number(score).toLocaleString('en');
  li.append(n, who, sc);
  return li;
}
async function openDayBoard() {
  boardShell('day');
  let b;
  try { b = (await api(`/free/board?device=${device()}&limit=50`, { auth: false })).board; } catch (e) { if (brdTab === 'day') { $('#brdMe').textContent = ''; $('#errBoard').textContent = errText(e); } return; }
  if (brdTab !== 'day') return;
  $('#brdMeta').textContent = `${t('tab_day_d')} ${t('fb_count').replace('{n}', b.players)}`;
  $('#brdMe').textContent = b.me.place ? `${t('fb_rank').replace('{r}', b.me.place)} · ${b.me.name || t('fb_anon')} · ${b.me.score}` : t('fb_none');
  fillRank($('#brdList'), b);
}
async function openAllBoard() {
  boardShell('all');
  if (!player) { $('#brdMe').textContent = t('signin_first'); return; }
  let b;
  try { b = (await api(`/leaderboard?campaign=${encodeURIComponent(campaign.code)}&scope=all`)).board; } catch (e) { if (brdTab === 'all') { $('#brdMe').textContent = ''; $('#errBoard').textContent = errText(e); } return; }
  if (brdTab !== 'all') return;
  $('#brdMeta').textContent = t('tab_all_d');
  $('#brdMe').textContent = b.me && b.me.rank ? `${t('all_me')}: ${b.me.rank} · ${t('all_best')}: ${Number(b.me.best).toLocaleString('en')}` : t('board_me_none');
  if (!b.top.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = t('board_empty'); $('#brdList').append(li); }
  b.top.forEach((r) => $('#brdList').append(rankRow(r.rank, r.name, r.score, r.me, r.wins ? t('all_wins').replace('{n}', r.wins) : '')));
}
document.querySelectorAll('#brdTabs [data-tab]').forEach((b) => b.addEventListener('click', () => ({ ch: openBoard, day: openDayBoard, all: openAllBoard })[b.dataset.tab]()));
async function openBoard() {
  boardShell('ch');
  if (!player) { $('#brdMe').textContent = t('signin_first'); return; }
  let b;
  try { b = (await api(`/leaderboard?campaign=${encodeURIComponent(campaign.code)}`)).board; } catch (e) { if (brdTab === 'ch') { $('#brdMe').textContent = ''; $('#errBoard').textContent = errText(e); } return; }
  if (brdTab !== 'ch') return;
  $('#brdMeta').textContent = `${campaign.pickEnv ? t('board_any') : `${t('env_today')}: ${t(b.env)}.`} ${b.closed ? t('board_closed') : t('board_rule')}`;
  $('#brdMe').textContent = b.me && b.me.rank ? `${t('board_me')}: ${b.me.rank} ${t('of')} ${b.me.players} · ${t('best_today')}: ${b.me.best}` : t('board_me_none');
  const ol = $('#brdList');
  if (!b.top.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = t('board_empty');
    ol.append(li);
  }
  b.top.forEach((r) => {
    const li = document.createElement('li');
    if (r.me) li.className = 'me';
    const n = document.createElement('span');
    n.className = 'n';
    n.textContent = r.rank;
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = r.name;
    if (r.prize) { const s = document.createElement('small'); s.textContent = prizeText(r.prize); who.append(s); }
    const sc = document.createElement('span');
    sc.className = 'sc';
    sc.textContent = Number(r.score).toLocaleString('en');
    li.append(n, who, sc);
    ol.append(li);
  });
  b.prizes.forEach((p) => {
    const li = document.createElement('li');
    const a = document.createElement('span');
    a.textContent = `${t('place')} ${p.rank ? p.rank : `${p.from}–${p.to}`}`;
    const v = document.createElement('span');
    v.className = 'plus';
    v.textContent = prizeText(p);
    li.append(a, v);
    $('#brdPrizes').append(li);
  });
}

document.querySelectorAll('[data-env]').forEach((b) =>
  b.addEventListener('click', () => {
    if (b.disabled) return; // free practice is on the street only; the other places open when the challenge lets the player pick
    env = b.dataset.env;
    document.querySelectorAll('[data-env]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    showBest();
    if (isChallenge()) drawChallenge();
  }),
);
document.querySelectorAll('[data-lang]').forEach((b) =>
  b.addEventListener('click', () => {
    lang = b.dataset.lang;
    setLang(lang);
    applyLang();
    showFree();
  }),
);
$('#btnPractice').addEventListener('click', () => start());
$('#btnAgain').addEventListener('click', () => (last === 'ranked' ? startRanked() : start()));
$('#btnRanked').addEventListener('click', startRanked);
$('#btnBoard').addEventListener('click', openBoard);

// ---------- the challenge card on the home screen (a free daily competition such as the Christmas Challenge) ----------
// It sits above the places. Whether this visitor may play is the server's answer (campaign.available), never the phone's.
let xcTick = 0;
function untilMidnight() {
  const EAT = 3 * 3600_000, now = Date.now(), end = Math.floor((now + EAT) / 86400_000 + 1) * 86400_000 - EAT;
  const m = Math.max(0, Math.floor((end - now) / 60000));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}
function drawChallenge() {
  const on = isChallenge();
  $('#xc').hidden = !on;
  clearInterval(xcTick);
  if (!on) return;
  const live = campaign.status === 'live', ok = campaign.available !== false;
  const first = (campaign.prizes || []).find((p) => p.rank === 1 && p.tzs);
  $('#xcName').textContent = campaign.name;
  $('#xcPrize').textContent = first && ok ? t('xc_prize').replace('{tzs}', Number(first.tzs).toLocaleString('en')) : '';
  const time = () => { $('#xcTime').textContent = live && ok ? t('xc_ends').replace('{t}', untilMidnight()) : ''; };
  time(); xcTick = setInterval(time, 30000);
  const lead = campaign.today && campaign.today.leader;
  $('#xcLine').textContent = !ok ? '' : lead ? t('xc_leader').replace('{name}', lead.name).replace('{score}', Number(lead.score).toLocaleString('en')) : live ? t('xc_first') : '';
  const btn = $('#xcPlay');
  btn.hidden = !ok;
  btn.disabled = !live;
  btn.textContent = !player ? t('xc_join') : canPick() ? `${t('xc_play')} · ${t(env)}` : t('xc_play');
  drawPlaces();
  const rounds = player && wal ? Math.floor(wal.balance / campaign.roundTokens) : null;
  const adLeft = wal && wal.adReward ? wal.adReward.left : 0;
  $('#xcSub').textContent = !ok ? t('xc_country') : !live ? t(campaign.status === 'closed' ? 'xc_over' : 'not_open')
    : !player ? t('xc_free').replace('{n}', campaign.dailyTokens)
    : rounds === null ? '' : rounds > 0 ? t('xc_left').replace('{tok}', num(wal.balance)).replace('{r}', rounds)
    : adLeft > 0 ? t('xc_out_ad').replace('{n}', wal.adReward.tokens) : t('xc_out');
  if (player && live && ok && rounds === 0) btn.textContent = adLeft > 0 ? t('xc_watch') : t('xc_play');
  $('#xcBoard').hidden = !ok;
  // The card is the way into the challenge: the plain ranked button and its board button step aside.
  $('#btnRanked').hidden = true;
  $('#btnBoard').hidden = true;
  $('#btnWallet').hidden = true;
  $('#btnSignin').hidden = true;   // the card's own button signs people in; the menu has it too
}
$('#xcPlay').addEventListener('click', startRanked);
$('#xcBoard').addEventListener('click', openBoard);
$('#brdBack').addEventListener('click', () => { show('home'); showAccount(); });
function leaveGame() {
  stopBeat();
  unmountScene($('#stage'));
  snd.stopAmbient();
  if (game) game.destroy();
  game = null;
}
$('#btnBack').addEventListener('click', () => {
  leaveGame();
  if (last === 'challenge' && room) { enterRoom({ challenge: room }); return; }
  show('home');
  showBest();
  showFree();
});
$('#btnMotion').addEventListener('click', () => {
  setMotion(!motionWanted());
  showMotion();
});
$('#btnSound').addEventListener('click', () => {
  snd.setSound(!snd.soundWanted());
  if (snd.soundWanted()) snd.unlock();
  showMotion();
});

applyLang();
loadFree();

// ---------- account: campaign, sign-in by SMS code, display name ----------

let campaign = null; // the public campaign, or null while none is open ("coming soon")
let player = null;
let otp = null; // { id, phone, isNew }

function campaignCode() {
  const q = new URLSearchParams(location.search).get('c');
  try {
    if (q) sessionStorage.setItem('dd_campaign', q.toUpperCase());
    return (q || sessionStorage.getItem('dd_campaign') || '').toUpperCase();
  } catch {
    return (q || '').toUpperCase();
  }
}
const errText = (e) => t(`err_${e.code}`) === `err_${e.code}` ? t('err_server') : t(`err_${e.code}`);

function showAccount() {
  $('#testBanner').hidden = !(campaign && campaign.test);
  drawChip();
  drawMenu();
  // Sign-up opens only when a campaign is open to this site; until then the site is practice only.
  $('#btnSignin').hidden = !!player || !campaign;
  $('#soonNote').hidden = !!campaign;
  $('#btnWallet').hidden = !(player && campaign);
  // Ranked play: open when a campaign is live. The place is the same for everyone that day.
  const live = campaign && campaign.status === 'live';
  $('#btnRanked').disabled = !live;
  $('#rankedLabel').textContent = campaign ? `${t('ranked')} · ${t('tokens').toLowerCase()} ${campaign.roundTokens}` : t('ranked');
  $('#rankedSub').textContent = !campaign ? t('soon') : !live ? t('not_open') : !player ? t('signin_first') : `${t('env_today')}: ${t(campaign.envOfDay)}`;
  $('#btnBoard').hidden = !(player && campaign);
  drawChallenge();
  drawPlaces();
  if (player && campaign && campaign.available !== false) refreshWallet().catch(() => {});
}
function step(id) {
  ['stepPhone', 'stepCode', 'stepName'].forEach((s) => { $(`#${s}`).hidden = s !== id; });
  document.querySelectorAll('#account .err').forEach((e) => { e.textContent = ''; });
  const first = $(`#${id} input`);
  if (first) setTimeout(() => first.focus(), 50);
}
async function busy(form, fn, errEl) {
  const b = form.querySelector('button.primary');
  b.disabled = true;
  errEl.textContent = '';
  try { await fn(); } catch (e) { errEl.textContent = errText(e); } finally { b.disabled = false; }
}
async function sendCode() {
  const phone = $('#inPhone').value.trim();
  const r = await api('/auth/start', { method: 'POST', auth: false, body: { phone, locale: lang, campaign: campaign ? campaign.code : undefined } });
  otp = { id: r.otpId, phone, isNew: r.newPlayer };
  $('#codeHint').textContent = `${t('acc_code_p')} ${phone}.`;
  $('#newBits').hidden = !otp.isNew;
  $('#inCode').value = '';
  step('stepCode');
}

$('#btnSignin').addEventListener('click', () => { $('#accCamp').textContent = campaign ? campaign.name : ''; show('account'); step('stepPhone'); });
$('#accBack').addEventListener('click', () => { show('home'); showAccount(); });
$('#stepPhone').addEventListener('submit', (ev) => { ev.preventDefault(); busy(ev.target, sendCode, $('#errPhone')); });
$('#btnResend').addEventListener('click', () => busy($('#stepCode'), sendCode, $('#errCode')));
$('#stepCode').addEventListener('submit', (ev) => {
  ev.preventDefault();
  busy(ev.target, async () => {
    const r = await api('/auth/verify', { method: 'POST', auth: false, body: {
      phone: otp.phone, otpId: otp.id, code: $('#inCode').value.trim(), locale: lang, campaign: campaign ? campaign.code : undefined,
      adult: $('#ckAdult').checked, terms: $('#ckTerms').checked, marketing: $('#ckMarketing').checked } });
    setToken(r.token);
    player = r.player;
    if (!player.displayName) return step('stepName');
    show('home'); showAccount();
  }, $('#errCode'));
});
$('#stepName').addEventListener('submit', (ev) => {
  ev.preventDefault();
  busy(ev.target, async () => {
    player = (await api('/me', { method: 'POST', body: { displayName: $('#inName').value } })).player;
    show('home'); showAccount();
  }, $('#errName'));
});
$('#btnLogout').addEventListener('click', async () => {
  await api('/auth/logout', { method: 'POST', body: {} }).catch(() => {});
  setToken(''); player = null; showAccount();
});
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', showAccount));

(async () => {
  // A campaign named in the link wins. Otherwise the open ones in turn: the Christmas Challenge, then the main campaign.
  for (const code of campaignCode() ? [campaignCode()] : ['XMAS', 'DANADANA']) {
    campaign = await api(`/campaigns/${encodeURIComponent(code)}`, { auth: false }).then((r) => r.campaign).catch(() => null);
    if (campaign) break;
  }
  if (token()) player = await api('/me').then((r) => r.player).catch(() => null);
  showAccount();
  if (player && !player.displayName) { show('account'); step('stepName'); }
  // A ranked round whose score never reached the server (the page was closed): send it now, quietly.
  try {
    const p = JSON.parse(localStorage.getItem(PENDING) || 'null');
    if (p && player && Date.now() - p.at < 8 * 60000) handIn(p, true); else if (p) keepPending(null);
  } catch {}
})();

// ---------- wallet: tokens and buying packs with mobile money ----------
let wal = null;
let poll = 0;
const num = (n) => Number(n || 0).toLocaleString('en');
const PACKS = [1, 3, 5, 10];

async function refreshWallet() {
  wal = (await api(`/wallet?campaign=${encodeURIComponent(campaign.code)}`)).wallet;
  $('#walBal').textContent = num(wal.balance);
  if (isChallenge()) drawChallenge();
  drawChip();
  drawMenu();
  drawWallet();
  return wal;
}
function drawWallet() {
  if (!wal) return;
  $('#walCamp').textContent = campaign.name;
  $('#walBig').textContent = num(wal.balance);
  $('#walRounds').textContent = `${num(wal.rounds)} ${t('rounds_left')}`;
  const selling = wal.sell !== false;
  $('#walFree').hidden = wal.collecting || !selling;
  $('#walBuy').hidden = !wal.collecting || !selling;
  $('#walDaily').hidden = !wal.dailyTokens;
  $('#walDaily').textContent = wal.dailyTokens ? t('wal_daily').replace('{n}', num(wal.dailyTokens)) : '';
  document.querySelector('#btnWallet .buy').hidden = !selling;
  const left = wal.spendCapTzs ? Math.max(0, wal.spendCapTzs - wal.spentTodayTzs) : Infinity;
  $('#packs').innerHTML = '';
  PACKS.filter((n) => n <= wal.pack.max).forEach((n) => {
    const b = document.createElement('button');
    b.className = 'pack';
    b.dataset.packs = n;
    b.disabled = wal.pack.priceTzs * n > left || campaign.status !== 'live';
    const big = document.createElement('b');
    big.textContent = `${num(wal.pack.tokens * n)} ${t('tokens').toLowerCase()}`;
    const small = document.createElement('small');
    small.textContent = `TZS ${num(wal.pack.priceTzs * n)}`;
    b.append(big, small);
    $('#packs').append(b);
  });
  if (campaign.status !== 'live' && wal.collecting) $('#errWallet').textContent = t('err_campaign_closed');
  $('#walCap').textContent = wal.spendCapTzs ? `${t('wal_cap')}: TZS ${num(wal.spendCapTzs)}. ${t('wal_left')}: TZS ${num(left)}.` : '';
  const ul = $('#walHist');
  ul.innerHTML = '';
  if (!wal.history.length) {
    const li = document.createElement('li');
    li.textContent = t('wal_none');
    ul.append(li);
  }
  wal.history.forEach((h) => {
    const li = document.createElement('li');
    const a = document.createElement('span');
    a.textContent = t(`k_${h.kind}`);
    const d = document.createElement('small');
    d.textContent = ` ${new Date(h.at).toLocaleString(lang === 'sw' ? 'sw-TZ' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
    a.append(d);
    const b = document.createElement('span');
    b.className = h.tokens > 0 ? 'plus' : 'minus';
    b.textContent = `${h.tokens > 0 ? '+' : ''}${num(h.tokens)}`;
    li.append(a, b);
    ul.append(li);
  });
}
function waiting(text) {
  $('#walWait').hidden = !text;
  $('#walWaitText').textContent = text || '';
  document.querySelectorAll('.pack').forEach((b) => { if (text) b.disabled = true; });
}
async function follow(id, amount) {
  clearTimeout(poll);
  const started = Date.now();
  const tick = async () => {
    let r = null;
    try { r = await api(`/purchases/${id}`); } catch {}
    const st = r && r.purchase.status;
    if (st === 'paid') { await refreshWallet(); waiting(''); $('#errWallet').textContent = ''; $('#walWait').hidden = false; $('#walWaitText').textContent = t('wal_paid'); return; }
    if (st === 'failed' || st === 'expired') { await refreshWallet(); waiting(''); $('#errWallet').textContent = t('wal_failed'); return; }
    if (Date.now() - started > 150000) { await refreshWallet().catch(() => {}); waiting(''); $('#errWallet').textContent = t('wal_slow'); return; }
    waiting(`${t('wal_wait')} TZS ${num(amount)} ${t('wal_from')}.`);
    poll = setTimeout(tick, 4000);
  };
  tick();
}

$('#btnWallet').addEventListener('click', async () => {
  show('wallet');
  $('#errWallet').textContent = '';
  $('#walWait').hidden = true;
  await refreshWallet().catch((e) => { $('#errWallet').textContent = errText(e); });
  // A prompt that is still out: keep following it.
  const open = wal && wal.purchases.find((u) => u.status === 'pending');
  if (open) follow(open.id, open.amountTzs);
});
$('#walBack').addEventListener('click', () => { clearTimeout(poll); show(navBack); navBack = 'home'; showAccount(); });
$('#packs').addEventListener('click', async (ev) => {
  const b = ev.target.closest('.pack');
  if (!b || b.disabled) return;
  $('#errWallet').textContent = '';
  const packs = Number(b.dataset.packs);
  waiting(`${t('wal_wait')} TZS ${num(wal.pack.priceTzs * packs)} ${t('wal_from')}.`);
  try {
    const r = await api('/purchases', { method: 'POST', body: { campaign: campaign.code, packs } });
    follow(r.purchase.id, r.purchase.amountTzs);
  } catch (e) {
    waiting('');
    drawWallet();
    $('#errWallet').textContent = errText(e);
  }
});
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', drawWallet));

// ---------- menu: the player's picture, top left, opens the account page ----------
// Profile, player, wallet, how to play, sound and scene switches, language, help, terms and sign-out live here.
let navBack = 'home'; // where the wallet's back button returns to
const faceTimers = new WeakMap();
function paintFace(c) {
  // head and shoulders of the chosen player; the picture may still be arriving, so try until it is drawn
  clearInterval(faceTimers.get(c));
  let tries = 0;
  const go = () => {
    const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    if (drawPose(x, 'stand', c.width / 2, c.height * 2.62, c.height * 2.5) || ++tries > 40) clearInterval(faceTimers.get(c));
  };
  faceTimers.set(c, setInterval(go, 150));
  go();
}
const myName = () => (player ? player.displayName || player.phone : chMe.name || (freeBoard && freeBoard.me.name) || '');
function drawChip() {
  $('#chipName').textContent = myName() || t('menu');
  const tok = player && campaign && wal ? wal.balance : null;
  $('#chipTok').hidden = tok === null;
  $('#chipTok').textContent = tok === null ? '' : num(tok);
  paintFace($('#chipAv'));
}
function drawMenu() {
  $('#mnName').textContent = myName() || t('guest');
  $('#mnSub').textContent = player ? player.phone || '' : t('mn_guest_sub');
  $('#mnWalletT').textContent = player && wal ? `${t('mn_wallet')} · ${num(wal.balance)}` : t('mn_wallet');
  $('#mnWallet').disabled = !campaign;
  $('#mnSignin').hidden = !!player || !campaign;
  $('#btnLogout').hidden = !player;
  showMotion();
  if ($('#menu').classList.contains('on')) paintFace($('#mnAv'));
}
$('#btnMenu').addEventListener('click', async () => {
  show('menu');
  drawMenu();
  if (!player && !chMe.name) { const m = await chGet('/mine').catch(() => null); if (m) { chMe = { name: m.name, wins: m.wins }; drawMenu(); drawChip(); } }
});
$('#mnBack').addEventListener('click', () => { show('home'); drawChip(); showFree(); });
$('#mnWallet').addEventListener('click', () => { if (!player) { $('#btnSignin').click(); return; } navBack = 'menu'; $('#btnWallet').click(); });
$('#mnSignin').addEventListener('click', () => $('#btnSignin').click());
$('#btnLogout').addEventListener('click', () => { show('home'); });
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { drawChip(); drawMenu(); }));

// My profile: the name others see, and this player's numbers.
function pfRow(label, value) {
  const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
  a.textContent = label; b.textContent = value; li.append(a, b);
  return li;
}
function drawProfile() {
  const ul = $('#pfRows');
  ul.innerHTML = '';
  if (player && player.phone) ul.append(pfRow(t('pf_phone'), player.phone));
  if (player && wal) ul.append(pfRow(t('pf_tokens'), num(wal.balance)));
  ul.append(pfRow(t('pf_best'), num(getBest('mtaani'))));
  ul.append(pfRow(t('pf_place'), freeBoard && freeBoard.me.place ? `#${freeBoard.me.place}` : '-'));
  ul.append(pfRow(t('pf_wins'), num(chMe.wins)));
}
$('#mnProfile').addEventListener('click', async () => {
  show('profile');
  $('#errPf').textContent = '';
  $('#pfOk').textContent = '';
  $('#inPfName').value = player ? player.displayName || '' : myName();
  drawProfile();
  const m = await chGet('/mine').catch(() => null);
  if (m) { chMe = { name: m.name, wins: m.wins }; if (!player && !$('#inPfName').value) $('#inPfName').value = m.name || ''; drawProfile(); }
});
$('#pfForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  $('#errPf').textContent = '';
  $('#pfOk').textContent = '';
  const name = $('#inPfName').value;
  try {
    if (player) player = (await api('/me', { method: 'POST', body: { displayName: name } })).player;
    else { const d = await api('/free/name', { method: 'POST', auth: false, body: { device: device(), name } }); chMe.name = d.name; showFree(d.board); }
    $('#inPfName').value = myName();
    $('#pfOk').textContent = t('pf_saved');
    drawChip();
  } catch (e) { $('#errPf').textContent = errText(e); }
});
$('#pfBack').addEventListener('click', () => { show('menu'); drawMenu(); });

// How to play, help, terms and privacy, play responsibly: short pages of text.
const INFO = {
  how: { h: 'how', shots: [['how1', 'tap'], ['how2', 'trick'], ['how4', 'streak'], ['how3', 'drop']], p: ['how5', 'how6'] },
  help: { h: 'mn_help', qa: [1, 2, 3, 4, 5] },
  terms: { h: 'mn_terms', p: ['terms_p1', 'terms_p2', 'terms_p3'] },
  play: { h: 'play', p: ['play_p1', 'play_p2', 'play_p3'] },
};
function openInfo(key) {
  const d = INFO[key], box = $('#infBody');
  $('#infH').textContent = t(d.h);
  box.innerHTML = '';
  const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
  if (d.shots) { // pictures taken from the game itself, one per step, in the player's language
    const grid = document.createElement('div');
    grid.className = 'shots';
    d.shots.forEach(([k, img], i) => {
      const fig = document.createElement('figure'), im = new Image(), cap = el('figcaption', t(k)), n = el('b', String(i + 1));
      im.src = `img/how/${img}-${lang === 'en' ? 'en' : 'sw'}.webp`;
      im.width = 360; im.height = 360; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
      fig.append(im, n, cap);
      grid.append(fig);
    });
    box.append(grid);
  }
  if (d.qa) d.qa.forEach((n) => box.append(el('h3', t(`help_q${n}`)), el('p', t(`help_a${n}`))));
  if (d.p) d.p.forEach((k) => box.append(el('p', t(k))));
  show('info');
}
document.querySelectorAll('[data-info]').forEach((b) => b.addEventListener('click', () => openInfo(b.dataset.info)));
$('#infBack').addEventListener('click', () => { show('menu'); drawMenu(); });
$('#btnWallet').addEventListener('click', (ev) => { if (ev.isTrusted) navBack = 'home'; });

// ---------- challenges between friends (free: no sign-in, no tokens) ----------
// Up to five phones get the same ball. Live: all start together and the last one juggling wins. Own time: each plays
// once before the deadline and the best score wins. The phone asks the server how things stand every second or so;
// scores are counted on the server from the touch log, as everywhere else.
const CH_PENDING = 'dd_ch_pending';
let chMe = { name: null, wins: 0 };
let room = null; // the challenge on screen, as the server last described it
let roomTimer = 0;
let launching = false;
let beatTimer = 0;
const chGet = (path) => api(`/ch${path}${path.includes('?') ? '&' : '?'}device=${device()}`, { auth: false });
const chPost = (path, body = {}) => api(`/ch${path}`, { method: 'POST', auth: false, body: { device: device(), ...body } });
const onScreen = (id) => $(`#${id}`).classList.contains('on');
function timeLeft(ms) {
  const m = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(m / 60);
  if (lang === 'sw') return h ? `${t('ch_h_short')} ${h} ${t('ch_m_short')} ${m % 60}` : `${t('ch_m_short')} ${m}`;
  return h ? `${h} ${t('ch_h_short')} ${m % 60} ${t('ch_m_short')}` : `${m} ${t('ch_m_short')}`;
}

function drawMine(d) {
  chMe = { name: d.name, wins: d.wins };
  $('#chWins').textContent = t('ch_wins').replace('{n}', d.wins);
  $('#chName').hidden = !!d.name;
  const ul = $('#chMine');
  ul.innerHTML = '';
  if (!d.list.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = t('ch_none'); ul.append(li); }
  for (const c of d.list) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    const code = document.createElement('span'); code.className = 'code'; code.textContent = c.code;
    const mid = document.createElement('span'); mid.textContent = t(c.mode === 'live' ? 'ch_live' : 'ch_open');
    const sm = document.createElement('small'); sm.textContent = ` ${c.players} ${t('ch_players')} · ${t(`ch_st_${c.status}`)}`; mid.append(sm);
    const end = document.createElement('small'); end.textContent = c.won ? t('ch_you_won') : c.winner ? t('ch_won').replace('{n}', c.winner) : '';
    b.append(code, mid, end);
    b.addEventListener('click', () => openRoom(c.code));
    li.append(b); ul.append(li);
  }
}
async function openChal(err) {
  stopRoom();
  show('chal');
  $('#errChal').textContent = err ? errText(err) : '';
  $('#errChName').textContent = '';
  $('#chWins').textContent = '';
  $('#chMine').innerHTML = '';
  try { drawMine(await chGet('/mine')); } catch (e) { if (!err) $('#errChal').textContent = errText(e); }
}
async function saveChName(input, errEl) {
  errEl.textContent = '';
  try {
    const d = await api('/free/name', { method: 'POST', auth: false, body: { device: device(), name: input.value } });
    chMe.name = d.name;
    showFree(d.board);
    return true;
  } catch (e) { errEl.textContent = errText(e); return false; }
}
function wantName(form, input, errEl) {
  if (chMe.name) return false;
  form.hidden = false;
  errEl.textContent = t('err_name_needed');
  input.focus();
  return true;
}
$('#chName').addEventListener('submit', async (ev) => { ev.preventDefault(); if (await saveChName($('#inChName'), $('#errChName'))) $('#chName').hidden = true; });
let chEnv = 'mtaani'; // the place the host picks for a new challenge
document.querySelectorAll('[data-chenv]').forEach((b) => b.addEventListener('click', () => {
  chEnv = b.dataset.chenv;
  document.querySelectorAll('[data-chenv]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
}));
async function newChallenge(mode, btn) {
  if (wantName($('#chName'), $('#inChName'), $('#errChName'))) return;
  $('#errChal').textContent = '';
  btn.disabled = true;
  try { enterRoom(await chPost('', { mode, env: chEnv })); } catch (e) { $('#errChal').textContent = errText(e); } finally { btn.disabled = false; }
}
$('#chLive').addEventListener('click', (ev) => newChallenge('live', ev.currentTarget));
$('#chOpen').addEventListener('click', (ev) => newChallenge('open', ev.currentTarget));
$('#chJoin').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const code = $('#inChCode').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) { $('#errChal').textContent = t('err_ch_not_found'); return; }
  openRoom(code);
});
$('#btnChal').addEventListener('click', () => openChal());
$('#chBack').addEventListener('click', () => { show('home'); showFree(); });

function stopRoom() { clearTimeout(roomTimer); roomTimer = 0; }
function stopBeat() { clearInterval(beatTimer); beatTimer = 0; }
function takeRoom(d) {
  room = d.challenge;
  if (d.wins !== undefined && d.wins !== 0) chMe.wins = d.wins;
}
function enterRoom(d) {
  takeRoom(d);
  launching = false;
  $('#rmReady').hidden = true;
  $('#errRoom').textContent = '';
  $('#rmCopied').textContent = '';
  show('room');
  drawRoom();
  watchRoom();
}
async function openRoom(code) {
  try {
    if (!chMe.name) { const m = await chGet('/mine').catch(() => null); if (m) chMe = { name: m.name, wins: m.wins }; }
    enterRoom(await chGet(`/${code}`));
  } catch (e) { openChal(e); }
}
// Ask again while there is something to wait for: often in a live challenge, now and then in an own-time one.
function watchRoom() {
  stopRoom();
  if (!room || room.status === 'done' || room.status === 'void') return;
  roomTimer = setTimeout(async () => {
    if (!onScreen('room')) return;
    if (!document.hidden) {
      try { takeRoom(await chGet(`/${room.code}`)); drawRoom(); } catch { /* try again next time */ }
    }
    watchRoom();
  }, room.mode === 'live' ? 1500 : 8000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && onScreen('room') && room) watchRoom(); });

function drawRoom() {
  const c = room, over = c.status === 'done' || c.status === 'void';
  $('#rmCode').textContent = c.code;
  $('#rmMode').textContent = `${t(c.mode === 'live' ? 'ch_live' : 'ch_open')} · ${t(c.env || 'mtaani')}`;
  const win = c.players.find((p) => p.winner);
  $('#rmWin').hidden = !over;
  $('#rmWin').textContent = c.status === 'void' ? t('ch_void') : win ? (win.me ? t('ch_you_won') : t('ch_won').replace('{n}', win.name || '')) : '';
  const here = c.players.filter((p) => p.here || p.me).length;
  let st = '';
  if (!over && c.mode === 'live') st = c.status === 'live' ? (c.myState === 'done' ? t('ch_played_wait') : t('ch_live_now')) : c.host ? (here < 2 ? t('ch_wait_players') : '') : c.joined ? t('ch_wait_host') : '';
  if (!over && c.mode === 'open') st = `${t('ch_ends_in').replace('{t}', timeLeft(c.endsMs - c.now))} ${c.myState === 'joined' ? t('ch_one_turn') : c.myState === 'done' ? t('ch_played_wait') : ''}`;
  $('#rmStatus').textContent = st;
  $('#rmName').hidden = !!chMe.name || c.joined || c.status !== 'open';

  const ol = $('#rmList');
  ol.innerHTML = '';
  for (const p of c.players) {
    const li = document.createElement('li');
    li.className = [p.me ? 'me' : '', p.out ? 'out' : ''].join(' ').trim();
    const n = document.createElement('span'); n.className = 'n'; n.textContent = p.place || '·';
    const who = document.createElement('span'); who.className = 'who'; who.textContent = p.name || t('fb_anon');
    const tags = [p.me ? t('fb_you') : '', p.host ? t('ch_host') : ''].filter(Boolean).join(' · ');
    if (tags) { const sm = document.createElement('small'); sm.textContent = tags; who.append(sm); }
    const sc = document.createElement('span'); sc.className = 'sc';
    const sub = document.createElement('small');
    if (p.state === 'done') { sc.textContent = p.out ? '0' : p.score; sub.textContent = p.out ? t('ch_out') : c.mode === 'live' ? `${(p.surviveMs / 1000).toFixed(1)} ${t('ch_secs')}` : `${p.touches} ${t('touches').toLowerCase()}`; }
    else if (p.state === 'playing') { sc.textContent = p.touches; sub.textContent = t('ch_playing'); }
    else { sc.textContent = ''; sub.textContent = c.mode === 'live' && c.status === 'open' ? t(p.here || p.me ? 'ch_here' : 'ch_away') : t('ch_not_yet'); }
    sc.append(sub);
    li.append(n, who, sc);
    ol.append(li);
  }

  const act = $('#rmAct');
  let label = '', run = null, off = false;
  if (over) { label = t('ch_again'); run = () => openChal(); }
  else if (!c.joined) { if (c.status === 'open' && !c.full) { label = t('ch_join'); run = joinRoom; } }
  else if (c.mode === 'live' && c.status === 'open' && c.host) { label = t('ch_start'); run = goRoom; off = here < 2; }
  else if (c.mode === 'open' && c.status === 'open' && c.myState === 'joined') { label = t('ch_play'); run = playTurn; }
  act.hidden = !label;
  act.textContent = label;
  act.disabled = off;
  act.onclick = run;
  $('#rmActs').hidden = over; // the code can be copied and sent while the challenge is running
  $('#rmSend').hidden = !(c.status === 'open' && !c.full);
  $('#rmShare').hidden = !(win && win.me);
  $('#rmShare').textContent = t('share_score');
  $('#rmEnd').hidden = !(c.mode === 'open' && c.status === 'open' && c.host && c.players.length > 1 && c.players.every((p) => p.state === 'done'));

  // Live: the host has said go. Take the round from the server, then start with everyone else at the same moment.
  if (c.mode === 'live' && c.status === 'live' && c.myState === 'joined' && !launching) goLive();
}
async function roomDo(fn) {
  $('#errRoom').textContent = '';
  $('#rmAct').disabled = true;
  try { const d = await fn(); if (d && d.challenge) { takeRoom(d); drawRoom(); watchRoom(); } } catch (e) { $('#rmAct').disabled = false; $('#errRoom').textContent = errText(e); }
}
function joinRoom() {
  if (wantName($('#rmName'), $('#inRmName'), $('#errRoom'))) return;
  roomDo(() => chPost(`/${room.code}/join`));
}
$('#rmName').addEventListener('submit', async (ev) => { ev.preventDefault(); if (await saveChName($('#inRmName'), $('#errRoom'))) { $('#rmName').hidden = true; joinRoom(); } });
const goRoom = () => roomDo(() => chPost(`/${room.code}/go`));
$('#rmEnd').addEventListener('click', () => roomDo(() => chPost(`/${room.code}/end`)));
async function playTurn() {
  $('#errRoom').textContent = '';
  $('#rmAct').disabled = true;
  try {
    const r = await chPost(`/${room.code}/start`);
    stopRoom();
    start({ challenge: { code: room.code, seed: r.seed, env: r.env, live: false } });
  } catch (e) { $('#rmAct').disabled = false; $('#errRoom').textContent = errText(e); }
}
async function goLive() {
  launching = true;
  $('#rmReady').hidden = false;
  snd.unlock();
  try {
    const code = room.code, r = await chPost(`/${code}/start`);
    await wait(Math.max(0, Math.min(8000, r.startMs - r.now))); // r.now is the server's clock at the answer
    $('#rmReady').hidden = true;
    if (!onScreen('room') || !room || room.code !== code) return; // the player walked away
    stopRoom();
    start({ challenge: { code, seed: r.seed, env: r.env, live: true } });
  } catch (e) {
    $('#rmReady').hidden = true;
    $('#errRoom').textContent = errText(e);
  }
}
$('#rmBack').addEventListener('click', () => { stopRoom(); room = null; openChal(); });
async function copyCode() {
  const code = room.code, note = $('#rmCopied');
  let ok = false;
  try { await navigator.clipboard.writeText(code); ok = true; } catch {
    // older phones, or a browser that refuses the clipboard: the long way round
    const ta = document.createElement('textarea');
    ta.value = code; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(ta); ta.select(); ta.setSelectionRange(0, code.length);
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
  }
  note.textContent = t(ok ? 'ch_copied' : 'ch_copy_fail');
  clearTimeout(copyCode.timer);
  copyCode.timer = setTimeout(() => { note.textContent = ''; }, 2500);
}
$('#rmCopy').addEventListener('click', copyCode);
$('#rmCode').addEventListener('click', copyCode);
$('#rmSend').addEventListener('click', () => $('#rmShare').onshare());
$('#rmShare').addEventListener('click', () => $('#rmShare').onshare());
$('#rmShare').onshare = (async () => {
  const won = room.players.find((p) => p.winner && p.me);
  const url = won ? `${location.origin}/` : `${location.origin}/?ch=${room.code}`;
  const text = won ? t('ch_share_won').replace('{s}', won.score) : t('ch_share').replace('{code}', room.code);
  if (navigator.share) { try { await navigator.share({ title: 'Danadana', text, url }); } catch { /* closed without sharing */ } return; }
  window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener');
});

// Live play: tell the server how far this phone has got, and show how the others are doing.
function drawRivals() {
  const box = $('#rivals'), others = room ? room.players.filter((p) => !p.me) : [];
  box.innerHTML = '';
  for (const p of others) {
    const s = document.createElement('span');
    if (p.state === 'done') s.className = 'out';
    s.textContent = p.name || t('fb_anon');
    const b = document.createElement('b'); b.textContent = p.touches; s.append(b);
    box.append(s);
  }
  const playing = game && onScreen('game') && !$('#result').classList.contains('on');
  $('#lastUp').hidden = !(playing && others.length > 0 && others.every((p) => p.state === 'done'));
}
function startBeat(code, touches) {
  drawRivals();
  beatTimer = setInterval(async () => {
    try { takeRoom(await chPost(`/${code}/beat`, { touches: touches() })); drawRivals(); } catch { /* a missed beat is fine */ }
  }, 1500);
}
function keepChPending(v) {
  try { if (v) localStorage.setItem(CH_PENDING, JSON.stringify({ ...v, at: Date.now() })); else localStorage.removeItem(CH_PENDING); } catch {}
}
// Send the touch log for scoring. Tries three times; the log is kept on the phone until the server has it.
async function handInCh(p, quiet = false) {
  keepChPending(p);
  let res = null, err = null;
  for (let i = 0; i < 3 && !res; i++) {
    try { res = await chPost(`/${p.code}/finish`, { log: p.log }); } catch (e) { err = e; if (e.status && e.status < 500) break; await wait(1500); }
  }
  if (quiet) { if (res || (err && err.status && err.status < 500)) keepChPending(null); return; }
  $('#btnRoom').disabled = false;
  if (!res) {
    $('#resBest').textContent = '';
    if (err && err.status && err.status < 500) { keepChPending(null); $('#resErr').textContent = errText(err); return; }
    $('#resErr').textContent = t('res_send_fail');
    $('#btnRetry').hidden = false;
    $('#btnRetry').onclick = () => { $('#btnRetry').hidden = true; $('#resErr').textContent = ''; $('#resBest').textContent = t('ch_sending'); $('#btnRoom').disabled = true; handInCh(p); };
    return;
  }
  keepChPending(null);
  takeRoom(res);
  const me = room.players.find((x) => x.me), win = room.players.find((x) => x.winner);
  if (me) { $('#resScore').textContent = me.score; $('#resTouches').textContent = me.touches; } // the server's score is the one that counts
  $('#resBest').textContent = room.status === 'void' ? t('ch_void') : win ? (win.me ? t('ch_you_won') : t('ch_won').replace('{n}', win.name || '')) : t('ch_played_wait');
  if (isLocal) window.__lastChallenge = res;
}
$('#btnRoom').addEventListener('click', () => { leaveGame(); if (room) enterRoom({ challenge: room }); else openChal(); });

// A link from a friend: danadana.co.tz/?ch=CODE opens that challenge. A score that never reached the server goes now.
(() => {
  try {
    const p = JSON.parse(localStorage.getItem(CH_PENDING) || 'null');
    if (p && Date.now() - p.at < 6 * 60000) handInCh(p, true); else if (p) keepChPending(null);
  } catch {}
  const code = (new URLSearchParams(location.search).get('ch') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length === 6) openRoom(code);
})();

try { if (localStorage.getItem('dd_played')) $('#homeHow').hidden = true; } catch {}
drawChip();

initAds(device, {
  say: (k) => t(k),
  // while a full-page advert is up the round screen is frozen: picture, moving scene and every sound
  onInter: (up) => {
    snd.hold(up);
    if (game) game.freeze(up);
    const v = $('#stage video');
    if (v) { if (up) v.pause(); else if ($('#stage').classList.contains('live') && onScreen('game')) v.play().catch(() => {}); }
  },
  // a signed-in player's wallet decides: tokens = no full-page advert; empty = an advert that pays tokens
  who: () => ({ signedIn: !!player, balance: player && wal ? Number(wal.balance) : null, left: wal?.adReward?.left || 0, tokens: wal?.adReward?.tokens || 0, campaign: campaign?.code }),
  onReward: () => { $('#errHome').textContent = ''; refreshWallet().catch(() => {}); },
});

// danadana.co.tz/?snd=1 shows what the sound system is doing, for checking a phone that stays silent.
if (new URLSearchParams(location.search).has('snd')) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;background:rgba(0,0,0,.75);color:#fff;font:11px/1.35 monospace;padding:6px 8px;border-radius:6px;pointer-events:none;max-width:92vw';
  document.body.append(box);
  setInterval(() => {
    const d = snd.debugState();
    box.textContent = `sauti: ${d.wanted ? 'on' : 'OFF'} | audio: ${d.ctx || 'not started'} | files: ${d.loaded.length} | bg: ${d.playing ? 'playing' : d.ambient ? 'loading' : 'none'} | session: ${d.session || '-'} | saver: ${navigator.connection ? (navigator.connection.saveData ? 'on' : 'off') + ' ' + (navigator.connection.effectiveType || '') : '-'}`;
  }, 500);
}
