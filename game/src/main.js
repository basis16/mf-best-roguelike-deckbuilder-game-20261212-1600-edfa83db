// main.js — boot, input wiring and screen flow for Emberfall Reliquary.
// Rendering is render.js, rules are combat.js/run.js; this file only connects them.
import { newRun, enterNode, resolveCombatEnd, claimRewardCard, toMap,
  buyShopItem, removeCardAtShop, restHeal, restUpgrade, chooseEvent } from './run.js';
import { playCard, endTurn, usePotion, log } from './combat.js';
import { cardDef } from './cards.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { seedFromText } from './rng.js';

const params = new URLSearchParams(location.search);
const seed = params.has('seed') ? seedFromText(params.get('seed')) : (Math.random() * 2 ** 31) | 0;
let state = newRun(seed);
const shot = params.get('shot');
if (shot) { stageShot(state, shot); document.body.classList.add('shot'); }

const app = document.getElementById('app');
const status = document.getElementById('status');
let resolving = false;

function draw() {
  app.innerHTML = render(state);
  status.textContent = state.log[0] || state.message || state.screen;
}
// Floating damage numbers fade via CSS; clear them so re-renders stay clean.
function scheduleFloaterClear() {
  if (shot || !state.floaters.length) return;
  setTimeout(() => { state.floaters = []; if (!resolving) draw(); }, 1550);
}
// Let the killing blow / death land visually before the screen changes.
function afterAction() {
  draw();
  scheduleFloaterClear();
  if (state.combat?.over && !resolving) {
    resolving = true;
    setTimeout(() => { resolving = false; resolveCombatEnd(state); draw(); }, shot ? 0 : 750);
  }
}

// Tiny WebAudio blips, created on first user gesture; no audio files needed.
let audio = null;
function blip(freq = 520, dur = 0.07, type = 'triangle') {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.06, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    osc.connect(gain).connect(audio.destination);
    osc.start(); osc.stop(audio.currentTime + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}

function clickCard(uid) {
  const c = state.combat;
  const inst = c?.hand.find((h) => h.uid === uid);
  if (!inst || resolving) return;
  const def = cardDef(inst);
  if (def.cost > c.energy) {
    // Unplayable: shake the card and say why, instead of silently selecting it.
    state.shakeUid = uid;
    state.selectedUid = null; state.targetUid = null;
    log(state, `⚡ ${def.name} costs ${def.cost} — you only have ${c.energy} Energy.`);
    blip(140, 0.12, 'square');
    draw();
    return;
  }
  state.shakeUid = null;
  if (def.target === 'enemy') {
    if (state.selectedUid === uid) {
      // Second click: play it on the highlighted (or first living) enemy.
      const target = c.enemies.find((e) => e.uid === state.targetUid && e.hp > 0)
        || c.enemies.find((e) => e.hp > 0);
      if (target && playCard(state, uid, target.uid)) blip(300, 0.1, 'sawtooth');
    } else {
      state.selectedUid = uid;
      state.targetUid = c.enemies.find((e) => e.hp > 0)?.uid ?? null;
      blip(700, 0.05);
    }
  } else if (playCard(state, uid)) {
    blip(cardDef(inst).type === 'attack' ? 300 : 560, 0.09, cardDef(inst).type === 'attack' ? 'sawtooth' : 'triangle');
  }
  afterAction();
}

const actions = {
  start: () => { state.screen = 'map'; state.message = ''; blip(660, 0.12); draw(); },
  restart: () => { state = newRun((Math.random() * 2 ** 31) | 0); state.screen = 'map'; draw(); },
  deck: () => { state.deckView = !state.deckView; draw(); },
  node: (el) => { if (enterNode(state, el.dataset.uid)) { blip(440, 0.09); afterAction(); } },
  card: (el) => clickCard(Number(el.dataset.uid)),
  enemy: (el) => {
    if (state.selectedUid && !resolving && playCard(state, state.selectedUid, Number(el.dataset.uid))) {
      blip(280, 0.11, 'sawtooth');
    }
    afterAction();
  },
  endturn: () => { if (!resolving) { endTurn(state); blip(220, 0.12, 'sine'); afterAction(); } },
  potion: (el) => { if (usePotion(state, Number(el.dataset.index))) blip(880, 0.1); afterAction(); },
  'reward-card': (el) => { claimRewardCard(state, Number(el.dataset.uid)); blip(760, 0.12); draw(); },
  'reward-skip': () => { claimRewardCard(state, -1); draw(); },
  'buy-card': (el) => { if (buyShopItem(state, 'card', Number(el.dataset.index))) blip(980, 0.09); draw(); },
  'buy-potion': () => { if (buyShopItem(state, 'potion')) blip(980, 0.09); draw(); },
  'buy-relic': () => { if (buyShopItem(state, 'relic')) blip(1040, 0.14); draw(); },
  'start-remove': () => { state.shop.removing = true; draw(); },
  'cancel-remove': () => { state.shop.removing = false; draw(); },
  'remove-card': (el) => { if (removeCardAtShop(state, Number(el.dataset.uid))) blip(180, 0.14, 'sawtooth'); draw(); },
  leave: () => { toMap(state, 'Onward and upward. Pick your next room.'); draw(); },
  'rest-heal': () => { restHeal(state); blip(620, 0.14, 'sine'); draw(); },
  'rest-upgrade': () => { state.restMode = 'upgrade'; draw(); },
  'rest-back': () => { state.restMode = null; draw(); },
  'upgrade-card': (el) => { if (restUpgrade(state, Number(el.dataset.uid))) blip(840, 0.14); draw(); },
  'event-choice': (el) => { chooseEvent(state, Number(el.dataset.index)); blip(540, 0.1); draw(); },
};

app.addEventListener('click', (event) => {
  const el = event.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el);
});

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'escape') {
    if (state.deckView) state.deckView = false;
    else { state.selectedUid = null; state.targetUid = null; }
    draw();
    return;
  }
  if (state.screen === 'title' && (key === 'enter' || key === ' ')) { actions.start(); return; }
  if (state.screen !== 'combat' || resolving) return;
  if (key === 'e' || key === ' ') { event.preventDefault(); actions.endturn(); return; }
  // With a targeted card selected: ←/→ (or A/D) choose the enemy, Enter plays.
  if (state.selectedUid && ['arrowleft', 'arrowright', 'a', 'd', 'enter'].includes(key)) {
    event.preventDefault();
    const aliveEnemies = state.combat.enemies.filter((e) => e.hp > 0);
    if (!aliveEnemies.length) return;
    if (key === 'enter') { clickCard(state.selectedUid); return; }
    const dir = (key === 'arrowright' || key === 'd') ? 1 : -1;
    const cur = Math.max(0, aliveEnemies.findIndex((e) => e.uid === state.targetUid));
    state.targetUid = aliveEnemies[(cur + dir + aliveEnemies.length) % aliveEnemies.length].uid;
    blip(760, 0.04);
    draw();
    return;
  }
  const n = Number(key);
  if (key !== '' && n >= 0 && n <= 9) {
    const inst = state.combat.hand[n === 0 ? 9 : n - 1];
    if (inst) clickCard(inst.uid);
  }
});

draw();
