import { Game } from './game.js';
import { STRINGS, getLang, setLang } from './i18n.js';
import { api, token, setToken } from './api.js';

const $ = (s) => document.querySelector(s);
let lang = getLang();
let env = 'mtaani';
let game = null;

const t = (k) => STRINGS[lang][k] ?? k;

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach((el) => {
    el.textContent = t(el.dataset.t);
  });
  document.querySelectorAll('[data-lang]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  });
  showBest();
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

function start() {
  show('game');
  $('#result').classList.remove('on');
  if (game) game.destroy();
  game = new Game($('#field'), {
    env,
    seed: newSeed(),
    bot: botOption(),
    labels: { perfect: t('perfect'), clean: t('clean'), trick: t('trick') },
    onHud: ({ score, touches, mult }) => {
      $('#hudScore').textContent = score;
      $('#hudTouches').textContent = touches;
      $('#hudMult').textContent = mult > 1 ? `×${mult}` : '';
    },
    onEnd: (r) => {
      const prev = getBest(env);
      const isBest = r.score > prev;
      if (isBest) saveBest(env, r.score);
      $('#resReason').textContent = t(`end_${r.end}`);
      $('#resScore').textContent = r.score;
      $('#resTouches').textContent = r.touches;
      $('#resPerfects').textContent = r.perfects;
      $('#resBest').textContent = isBest ? t('newBest') : `${t('best')}: ${prev}`;
      $('#result').classList.add('on');
      if (isLocal) window.__lastRound = r; // read by the automated checks
    },
  });
  if (isLocal) window.__game = game;
}

document.querySelectorAll('[data-env]').forEach((b) =>
  b.addEventListener('click', () => {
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
  }),
);
$('#btnPractice').addEventListener('click', start);
$('#btnAgain').addEventListener('click', start);
$('#btnBack').addEventListener('click', () => {
  if (game) game.destroy();
  game = null;
  show('home');
  showBest();
});

applyLang();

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
})();
