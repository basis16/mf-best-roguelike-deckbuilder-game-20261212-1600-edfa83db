// shots.js — staged scenes for screenshots (?shot=combat|map|reward|boss).
// Each scene is built with the real run/combat systems, then posed mid-action:
// a drafted deck, wounded enemies, telegraphed intents, a half-walked map.
import { makeCard } from './cards.js';
import { startCombat, float, log } from './combat.js';

function midRun(state) {
  const p = state.player;
  p.hp = 54; p.gold = 128;
  p.deck.push(makeCard('twin'), makeCard('expose'), makeCard('wave'), makeCard('furnace'), makeCard('ward'));
  p.deck[0].up = true;
  p.relics.push('bell');
  p.potions = ['fire', 'tonic'];
  // Walk a plausible path so the route dots and map show progress.
  let node = state.map[0][1];
  for (let floor = 0; floor < 3; floor++) {
    node.visited = true;
    state.currentNodeId = node.id;
    const nextId = node.next[0];
    node = state.map.flat().find((n) => n.id === nextId) || node;
  }
  state.floor = 3;
  state.stats = { kills: 7, cardsPlayed: 31, turns: 12, rooms: 3 };
  return state;
}

function poseCombat(state, handIds) {
  const c = state.combat;
  const byId = (id) => state.player.deck.find((d) => d.id === id) || makeCard(id);
  c.hand = handIds.map(byId);
  c.discard = [makeCard('guard'), makeCard('strike'), makeCard('kindle')];
  c.drawPile = state.player.deck.filter((d) => !c.hand.includes(d));
  return c;
}

export function stageShot(state, kind) {
  midRun(state);
  if (kind === 'map') {
    state.screen = 'map';
    state.message = 'Floor 3 cleared — HP, gold and deck intact. The glowing rooms are reachable; every road ends at the Bellmother. Choose.';
    return state;
  }
  if (kind === 'reward') {
    state.screen = 'reward';
    state.player.deck.push(makeCard('heavy'));
    state.reward = {
      gold: 27, relic: null, potion: 'draught', nodeType: 'battle',
      cards: [makeCard('barrage'), makeCard('phoenix'), makeCard('bulwark')],
    };
    return state;
  }
  if (kind === 'boss') {
    state.floor = 8;
    state.player.hp = 41;
    state.player.deck.push(makeCard('cataclysm'), makeCard('ignite'), makeCard('study'));
    startCombat(state, ['bellmother'], 'boss');
    const c = poseCombat(state, ['cataclysm', 'guard', 'ignite', 'study', 'jab']);
    c.turn = 6; c.energy = 3; c.block = 11; c.strength = 2;
    c.powers = ['Furnace Heart'];
    const boss = c.enemies[0];
    boss.hp = 118; boss.status.burn = 5; boss.status.vulnerable = 2;
    boss.intent = { kind: 'attack', dmg: 18, label: 'Great Toll' };
    state.selectedUid = c.hand[0].uid;
    float(state, boss.uid, '-14', 'dmg');
    float(state, 'player', '+11 🛡️', 'block');
    state.log = ['🔥 The Bellmother burns for 5.', '⚔️ Great Toll is coming — Block or finish her first.',
      '❤️‍🔥 Furnace Heart: +2 Strength.', '— Your turn 6: 3 Energy, fresh hand. —'];
    state.screen = 'combat';
    return state;
  }
  // Default: cover combat — two enemies, clear intents, a combo in hand.
  startCombat(state, ['golem', 'acolyte'], 'battle');
  const c = poseCombat(state, ['expose', 'twin', 'guard', 'wave', 'furnace']);
  c.turn = 3; c.energy = 3; c.block = 7;
  const [golem, acolyte] = c.enemies;
  golem.hp = 39; golem.status.burn = 3;
  golem.intent = { kind: 'attack', dmg: 13, label: 'Slag Fist' };
  acolyte.hp = 28; acolyte.status.weak = 1;
  acolyte.intent = { kind: 'debuff', vulnerable: 1, label: 'Mark' };
  state.selectedUid = c.hand[1].uid; // Twin Sparks, choosing a target
  float(state, golem.uid, '-9', 'dmg');
  float(state, 'player', '+7 🛡️', 'block');
  state.log = ['🔥 Kiln Golem burns for 3.', '🛡️ You play Lantern Guard.',
    '🎯 Expose Seam first, then Twin Sparks hits 50% harder.', '— Your turn 3: 3 Energy, fresh hand. —'];
  log(state, '⚔️ Slag Fist (13) is coming — your 7 Block will not cover it all.');
  state.screen = 'combat';
  return state;
}
