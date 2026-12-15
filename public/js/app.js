import { Game } from './game.js';
import { mountScene, unmountScene, motionWanted, setMotion, setLook, drawPose, TONES, TOP_SWATCH, CHARACTERS, charOf, standSrc } from './scenes.js';
import * as snd from './audio.js';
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
  const on = motionWanted();
  const b = $('#btnMotion');
  b.setAttribute('aria-pressed', String(on));
  b.innerHTML = '';
  b.append(`${t('motion')}: `);
  const s = document.createElement('b');
  s.textContent = t(on ? 'on' : 'off');
  b.append(s);
  const so = snd.soundWanted();
  const sb = $('#btnSound');
  sb.setAttribute('aria-pressed', String(so));
  sb.innerHTML = '';
  sb.append(`${t('sound')}: `);
  const s2 = document.createElement('b');
  s2.textContent = t(so ? 'on' : 'off');
  sb.append(s2);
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
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === id));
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
  const playEnv = ranked ? ranked.env : env;
  last = ranked ? 'ranked' : 'practice';
  show('game');
  mountScene($('#stage'), playEnv);
  snd.unlock(); // start() always follows a tap, which is when a phone allows sound
  snd.startAmbient(playEnv);
  $('#result').classList.remove('on');
  $('#resErr').textContent = '';
  $('#btnRetry').hidden = true;
  if (game) game.destroy();
  game = new Game($('#field'), {
    env: playEnv,
    seed: ranked ? ranked.seed : newSeed(),
    bot: botOption(),
    labels: { perfect: t('perfect'), clean: t('clean'), trick: t('trick'), go: t('go') },
    onSound: snd.play,
    onHud: ({ score, touches, mult }) => {
      $('#hudScore').textContent = score;
      $('#hudTouches').textContent = touches;
      $('#hudMult').textContent = mult > 1 ? `×${mult}` : '';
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
      } else {
        const prev = getBest(playEnv);
        const isBest = r.score > prev;
        if (isBest) saveBest(playEnv, r.score);
        $('#resBest').textContent = isBest ? t('newBest') : `${t('best')}: ${prev}`;
        if (playEnv === 'mtaani') postFree(r);
      }
      lastScore = r.score;
      $('#result').classList.add('on');
      if (isLocal) window.__lastRound = r; // read by the automated checks
    },
  });
  if (isLocal) { window.__game = game; window.__snd = snd; }
}

// ---------- your player: skin tone and jersey colour ----------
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
const CHAR_AV = { m: { gender: 'm', hair: 'fade' }, bun: { gender: 'f', hair: 'cornrows' }, afro: { gender: 'f', hair: 'afro' }, braids: { gender: 'f', hair: 'braids' } };
function showAvatar() {
  const box = $('#avChars'), cur = charOf(avDraft);
  box.innerHTML = '';
  for (const ch of CHARACTERS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'char';
    b.style.backgroundImage = `url(${standSrc(ch)})`;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(ch === cur));
    b.setAttribute('aria-label', t(`av_char_${ch}`));
    b.addEventListener('click', () => { Object.assign(avDraft, CHAR_AV[ch]); setLook(avDraft); showAvatar(); });
    box.append(b);
  }
  swatches($('#avTones'), Object.entries(TONES), avDraft.tone, (k) => { avDraft.tone = Number(k); setLook(avDraft); showAvatar(); }, (k) => t('av_tone_n').replace('{n}', k));
  swatches($('#avTops'), Object.entries(TOP_SWATCH), avDraft.topColour, (k) => { avDraft.topColour = k; setLook(avDraft); showAvatar(); }, (k) => k);
  previewAvatar();
}
$('#btnAvatar').addEventListener('click', () => { avDraft = { ...avatar }; $('#errAv').textContent = ''; show('avatar'); showAvatar(); });
$('#avBack').addEventListener('click', () => { clearInterval(avTimer); setLook(avatar); show('home'); });
$('#avSave').addEventListener('click', () => {
  avatar = { gender: avDraft.gender === 'f' ? 'f' : 'm', hair: avDraft.hair || 'fade', tone: avDraft.tone, topColour: avDraft.topColour };
  try { localStorage.setItem('dd_avatar', JSON.stringify(avatar)); } catch {}
  setLook(avatar);
  clearInterval(avTimer);
  if (token()) api('/me', { method: 'POST', body: { avatar } }).catch(() => {}); // best effort: the phone's copy is what the game uses
  show('home');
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
async function startRanked() {
  $('#errHome').textContent = '';
  if (!campaign) return;
  if (!player) { $('#btnSignin').click(); return; }
  const b = $('#btnRanked');
  b.disabled = true;
  try {
    const r = await api('/rounds', { method: 'POST', body: { campaign: campaign.code } });
    $('#walBal').textContent = Number(r.balance).toLocaleString('en');
    start({ round: r.round });
  } catch (e) {
    if (e.code === 'no_tokens') { $('#btnWallet').click(); setTimeout(() => { $('#errWallet').textContent = errText(e); }, 600); } else { show('home'); $('#errHome').textContent = errText(e); }
  } finally {
    b.disabled = false;
  }
}

// ---------- leaderboard ----------
function prizeText(p) {
  return [p.tzs ? `TZS ${Number(p.tzs).toLocaleString('en')}` : '', p.tokens ? `${p.tokens} ${t('tokens').toLowerCase()}` : ''].filter(Boolean).join(' + ');
}
async function openBoard() {
  show('board');
  $('#errBoard').textContent = '';
  $('#brdCamp').textContent = campaign.name;
  $('#brdList').innerHTML = '';
  $('#brdPrizes').innerHTML = '';
  $('#brdMe').textContent = '…';
  let b;
  try { b = (await api(`/leaderboard?campaign=${encodeURIComponent(campaign.code)}`)).board; } catch (e) { $('#brdMe').textContent = ''; $('#errBoard').textContent = errText(e); return; }
  $('#brdMeta').textContent = `${t('env_today')}: ${t(b.env)}. ${b.closed ? t('board_closed') : t('board_rule')}`;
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
    if (b.disabled) return; // free practice is on the street only; the other places are played in ranked rounds
    env = b.dataset.env;
    document.querySelectorAll('[data-env]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    showBest();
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
$('#brdBack').addEventListener('click', () => { show('home'); showAccount(); });
$('#btnBack').addEventListener('click', () => {
  unmountScene($('#stage'));
  snd.stopAmbient();
  if (game) game.destroy();
  game = null;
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
    return (q || sessionStorage.getItem('dd_campaign') || 'DANADANA').toUpperCase();
  } catch {
    return (q || 'DANADANA').toUpperCase();
  }
}
const errText = (e) => t(`err_${e.code}`) === `err_${e.code}` ? t('err_server') : t(`err_${e.code}`);

function showAccount() {
  $('#testBanner').hidden = !(campaign && campaign.test);
  $('#who').hidden = !player;
  if (player) $('#whoName').textContent = `${t('hello')}, ${player.displayName || player.phone}`;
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
  if (player && campaign) refreshWallet().catch(() => {});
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
  campaign = await api(`/campaigns/${encodeURIComponent(campaignCode())}`, { auth: false }).then((r) => r.campaign).catch(() => null);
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
  drawWallet();
  return wal;
}
function drawWallet() {
  if (!wal) return;
  $('#walCamp').textContent = campaign.name;
  $('#walBig').textContent = num(wal.balance);
  $('#walRounds').textContent = `${num(wal.rounds)} ${t('rounds_left')}`;
  $('#walFree').hidden = wal.collecting;
  $('#walBuy').hidden = !wal.collecting;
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
    waiting(`${t('wal_wait')} TZS ${num(amount)}.`);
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
$('#walBack').addEventListener('click', () => { clearTimeout(poll); show('home'); showAccount(); });
$('#packs').addEventListener('click', async (ev) => {
  const b = ev.target.closest('.pack');
  if (!b || b.disabled) return;
  $('#errWallet').textContent = '';
  const packs = Number(b.dataset.packs);
  waiting(`${t('wal_wait')} TZS ${num(wal.pack.priceTzs * packs)}.`);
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
