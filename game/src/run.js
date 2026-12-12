// run.js — one run up the tower: map travel, rewards, shop, rest, events.
// Combat itself lives in combat.js; this file decides what a room gives you.
import { makeRng } from './rng.js';
import { starterDeck, rollRewardCards, makeCard, RELICS, RELIC_POOL, POTIONS, cardDef } from './cards.js';
import { generateMap, nodeById, reachableNodes } from './map.js';
import { rollEncounter } from './enemies.js';
import { startCombat, healPlayer, log, hasRelic } from './combat.js';

export function newRun(seed) {
  const rng = makeRng(seed);
  const state = {
    seed, rng, screen: 'title', message: '',
    player: { hp: 72, maxHp: 72, gold: 60, deck: starterDeck(), potions: ['fire'], relics: ['lantern'] },
    map: generateMap(rng), currentNodeId: null, floor: 0,
    combat: null, reward: null, shop: null, event: null, restMode: null,
    selectedUid: null, targetUid: null, shakeUid: null, log: [], floaters: [], deckView: false,
    stats: { kills: 0, cardsPlayed: 0, turns: 1, rooms: 0 },
  };
  return state;
}

export function toMap(state, message = '') {
  state.screen = 'map';
  state.combat = null; state.reward = null; state.shop = null; state.event = null;
  state.restMode = null; state.selectedUid = null; state.targetUid = null; state.shakeUid = null; state.floaters = [];
  state.message = message;
}

export function enterNode(state, nodeId) {
  const node = nodeById(state.map, nodeId);
  if (!node || !reachableNodes(state.map, state.currentNodeId).some((n) => n.id === nodeId)) return false;
  node.visited = true;
  state.currentNodeId = nodeId;
  state.floor = node.floor + 1;
  state.stats.rooms++;
  state.floaters = [];
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
    startCombat(state, rollEncounter(state.rng, node.floor, node.type), node.type);
    state.screen = 'combat';
  } else if (node.type === 'shop') {
    state.shop = makeShop(state);
    state.screen = 'shop';
  } else if (node.type === 'rest') {
    state.restMode = null;
    state.screen = 'rest';
  } else if (node.type === 'treasure') {
    const gold = gainGold(state, state.rng.int(35, 60));
    const relic = grantRelic(state);
    state.event = { title: '💎 A Reliquary Cache', text: `Behind a loose brick: ${gold} gold${relic ? ` and the ${RELICS[relic].name}` : ''}. The tower provides — this time.`, choices: [{ label: 'Take it and climb on', done: true }] };
    state.screen = 'event';
  } else {
    state.event = rollEvent(state);
    state.screen = 'event';
  }
  return true;
}

export function gainGold(state, amount) {
  const total = Math.round(amount * (hasRelic(state, 'coin') ? 1.25 : 1));
  state.player.gold += total;
  return total;
}
export function grantRelic(state, specific = null) {
  const pool = RELIC_POOL.filter((id) => !state.player.relics.includes(id));
  const id = specific && pool.includes(specific) ? specific : (pool.length ? state.rng.pick(pool) : null);
  if (!id) return null;
  state.player.relics.push(id);
  if (id === 'heart') { state.player.maxHp += 12; healPlayer(state, 12); }
  return id;
}
export function grantPotion(state) {
  if (state.player.potions.length >= 3) return null;
  const id = state.rng.pick(Object.keys(POTIONS));
  state.player.potions.push(id);
  return id;
}

// Called once combat.over is set: defeat, victory, or a reward draft.
export function resolveCombatEnd(state) {
  const c = state.combat;
  if (!c || !c.over) return false;
  if (c.over === 'lost') { state.screen = 'defeat'; return true; }
  if (c.nodeType === 'boss') { state.screen = 'victory'; return true; }
  if (hasRelic(state, 'kettle')) healPlayer(state, 4);
  const baseGold = c.nodeType === 'elite' ? state.rng.int(45, 70) : state.rng.int(18, 34);
  const gold = gainGold(state, baseGold);
  const relic = c.nodeType === 'elite' ? grantRelic(state) : null;
  const potion = state.rng.chance(0.4) ? grantPotion(state) : null;
  state.reward = {
    gold, relic, potion, nodeType: c.nodeType,
    cards: rollRewardCards(state.rng, 3, c.nodeType === 'elite' ? 0.08 : 0),
  };
  state.screen = 'reward';
  state.combat = null;
  state.floaters = [];
  log(state, `🏆 Victory! +${gold} gold. Choose a card for your deck.`);
  return true;
}

export function claimRewardCard(state, uid) {
  const card = state.reward?.cards.find((c) => c.uid === uid);
  if (card) {
    state.player.deck.push(card);
    toMap(state, `${cardDef(card).name} added to your deck (${state.player.deck.length} cards). Pick your next room.`);
  } else {
    toMap(state, 'You leave the cards behind and climb on.');
  }
}

// --- Shop ---
export function makeShop(state) {
  const price = (card) => ({ common: 45, uncommon: 70, rare: 110 }[cardDef(card).rarity] || 50) + state.rng.int(-5, 10);
  return {
    cards: rollRewardCards(state.rng, 3, 0.05).map((card) => ({ card, price: price(card), sold: false })),
    potion: { id: state.rng.pick(Object.keys(POTIONS)), price: 32, sold: false },
    relic: { id: RELIC_POOL.find((id) => !state.player.relics.includes(id)) || null, price: 125, sold: false },
    removePrice: 60, removed: false, removing: false,
  };
}
export function buyShopItem(state, kind, index = 0) {
  const shop = state.shop, p = state.player;
  if (!shop) return false;
  if (kind === 'card') {
    const item = shop.cards[index];
    if (!item || item.sold || p.gold < item.price) return false;
    p.gold -= item.price; item.sold = true; p.deck.push(item.card);
    state.message = `${cardDef(item.card).name} added to your deck.`;
  } else if (kind === 'potion') {
    if (shop.potion.sold || p.gold < shop.potion.price || p.potions.length >= 3) return false;
    p.gold -= shop.potion.price; shop.potion.sold = true; p.potions.push(shop.potion.id);
    state.message = `${POTIONS[shop.potion.id].name} tucked into your belt.`;
  } else if (kind === 'relic') {
    if (!shop.relic.id || shop.relic.sold || p.gold < shop.relic.price) return false;
    p.gold -= shop.relic.price; shop.relic.sold = true;
    const id = shop.relic.id; grantRelic(state, id);
    state.message = `You claim the ${RELICS[id].name}.`;
  }
  return true;
}
export const MIN_DECK = 5;
export function removeCardAtShop(state, uid) {
  const shop = state.shop;
  if (!shop?.removing || shop.removed || state.player.gold < shop.removePrice) return false;
  if (state.player.deck.length <= MIN_DECK) {
    state.message = 'The pedlar refuses: a deck thinner than 5 cards cannot climb.';
    return false;
  }
  const idx = state.player.deck.findIndex((c) => c.uid === uid);
  if (idx < 0) return false;
  const [gone] = state.player.deck.splice(idx, 1);
  state.player.gold -= shop.removePrice;
  shop.removed = true; shop.removing = false;
  state.message = `${cardDef(gone).name} is burned away. Your deck is leaner now.`;
  return true;
}

// --- Rest ---
export function restHeal(state) {
  const healed = healPlayer(state, Math.round(state.player.maxHp * 0.3));
  toMap(state, `You rest by the brazier and recover ${healed} HP.`);
}
export function restUpgrade(state, uid) {
  const card = state.player.deck.find((c) => c.uid === uid);
  if (!card || card.up) return false;
  card.up = true;
  toMap(state, `${cardDef(card).name}+ — reforged in the brazier, stronger forever.`);
  return true;
}

// --- Events: a choice, a consequence, no take-backs ---
const EVENTS = [
  {
    title: '🕯️ The Shrine of Small Hours',
    text: 'A shrine of melted candles. An inscription: “Give warmth, receive warmth.” Your lantern flickers, eager.',
    choices: [
      { label: 'Offer 25 gold — gain a random relic', apply(s) {
        if (s.player.gold < 25) return 'You cannot afford the offering.';
        s.player.gold -= 25; const r = grantRelic(s);
        return r ? `The candles flare: you receive the ${RELICS[r].name}.` : 'The shrine is spent; nothing happens.';
      } },
      { label: 'Pray — heal 14 HP', apply(s) { return `Quiet warmth mends you for ${healPlayer(s, 14)} HP.`; } },
      { label: 'Walk away', apply() { return 'You climb on, lantern held high.'; } },
    ],
  },
  {
    title: '📚 The Drowned Library',
    text: 'Soggy tomes lean like drunkards. One page still glows with a half-remembered technique.',
    choices: [
      { label: 'Study the glowing page — gain a random card', apply(s) {
        const [card] = rollRewardCards(s.rng, 1, 0.1); s.player.deck.push(card);
        return `${cardDef(card).name} is added to your deck.`;
      } },
      { label: 'Tear out a page — remove a random card, lose 6 HP', apply(s) {
        if (s.player.deck.length <= MIN_DECK) return 'Your deck is already too thin to tear from.';
        s.player.hp = Math.max(1, s.player.hp - 6);
        const idx = s.rng.int(0, s.player.deck.length - 1);
        const [gone] = s.player.deck.splice(idx, 1);
        return `${cardDef(gone).name} is gone from your deck. The paper cut stings.`;
      } },
      { label: 'Leave the books to the damp', apply() { return 'Some knowledge is better drowned.'; } },
    ],
  },
  {
    title: '🎲 The Gambler’s Landing',
    text: 'A masked figure shuffles a deck of bone tiles. “Double or nothing, keeper. The tower loves a wager.”',
    choices: [
      { label: 'Wager 30 gold — 50% to win 75', apply(s) {
        if (s.player.gold < 30) return 'You cannot cover the wager.';
        s.player.gold -= 30;
        if (s.rng.chance(0.5)) { s.player.gold += 75; return 'The tiles fall your way: +75 gold!'; }
        return 'The mask smiles. Your 30 gold is gone.';
      } },
      { label: 'Trade a potion for 40 gold', apply(s) {
        if (!s.player.potions.length) return 'You have no potion to trade.';
        s.player.potions.pop(); s.player.gold += 40;
        return 'A fair trade: +40 gold.';
      } },
      { label: 'Refuse the game', apply() { return 'The figure shrugs and reshuffles.'; } },
    ],
  },
  {
    title: '🌱 The Garden in the Wall',
    text: 'Impossibly, a garden grows from the tower wall — ember-berries, warm to the touch.',
    choices: [
      { label: 'Eat your fill — heal 18 HP', apply(s) { return `Sweet and smoky. You recover ${healPlayer(s, 18)} HP.`; } },
      { label: 'Bottle the berries — gain a potion', apply(s) {
        const p = grantPotion(s);
        return p ? `You brew a ${POTIONS[p].name}.` : 'Your belt is already full of potions.';
      } },
      { label: 'Pick berries to sell — gain 35 gold', apply(s) { return `A merchant below will pay well: +${gainGold(s, 35)} gold.`; } },
    ],
  },
];
export function rollEvent(state) {
  const ev = state.rng.pick(EVENTS);
  return { title: ev.title, text: ev.text, choices: ev.choices, result: null };
}
export function chooseEvent(state, index) {
  const ev = state.event;
  if (!ev || ev.result) return;
  const choice = ev.choices[index];
  if (!choice) return;
  if (choice.done) { toMap(state, 'Onward and upward.'); return; }
  ev.result = choice.apply(state);
  if (state.player.hp <= 0) state.screen = 'defeat';
}
export { makeCard };
