import { Game } from './game.js';
import { STRINGS, getLang, setLang } from './i18n.js';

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
