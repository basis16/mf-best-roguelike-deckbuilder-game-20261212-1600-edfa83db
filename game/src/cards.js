// cards.js — every card in Emberfall Reliquary: cost, type, rarity and effects.
// A card instance in a deck is { uid, id, up } where up means upgraded at a rest site.
let uidSeq = 1;
export const makeCard = (id, up = false) => ({ uid: uidSeq++, id, up });

const C = (id, name, cost, type, rarity, target, icon, hue, fx, upFx) =>
  ({ id, name, cost, type, rarity, target, icon, hue, fx, upFx: upFx || {} });

export const CARDS = Object.fromEntries([
  // --- starter deck ---
  C('strike', 'Ember Strike', 1, 'attack', 'starter', 'enemy', '🗡️', 18, { damage: 7 }, { damage: 10 }),
  C('guard', 'Lantern Guard', 1, 'skill', 'starter', 'self', '🛡️', 210, { block: 7 }, { block: 10 }),
  C('kindle', 'Kindle', 1, 'skill', 'starter', 'enemy', '🔥', 28, { burn: 4 }, { burn: 6 }),
  C('jab', 'Cinder Jab', 0, 'attack', 'starter', 'enemy', '✨', 40, { damage: 4 }, { damage: 6 }),
  // --- common rewards ---
  C('twin', 'Twin Sparks', 1, 'attack', 'common', 'enemy', '⚡', 45, { damage: 4, hits: 2 }, { damage: 5, hits: 2 }),
  C('wave', 'Flame Wave', 1, 'attack', 'common', 'all', '🌊', 12, { damage: 6 }, { damage: 9 }),
  C('expose', 'Expose Seam', 1, 'skill', 'common', 'enemy', '🎯', 330, { vulnerable: 2 }, { vulnerable: 3 }),
  C('ashveil', 'Ash Veil', 1, 'skill', 'common', 'enemy', '🌫️', 260, { weak: 2, block: 4 }, { weak: 3, block: 6 }),
  C('study', 'Quick Study', 1, 'skill', 'common', 'self', '📖', 190, { draw: 2 }, { draw: 3 }),
  C('ward', 'Ward Sigil', 1, 'skill', 'common', 'self', '🔷', 225, { block: 9 }, { block: 13 }),
  C('venom', 'Venom Wick', 1, 'skill', 'common', 'enemy', '🧪', 130, { poison: 5 }, { poison: 8 }),
  C('stoke', 'Stoke', 0, 'skill', 'common', 'self', '🪵', 32, { energy: 1, exhaust: true }, { energy: 2, exhaust: true }),
  C('sweep', 'Bell Sweep', 2, 'attack', 'common', 'all', '🔔', 48, { damage: 9, weak: 1 }, { damage: 12, weak: 1 }),
  C('mend', 'Warmth', 1, 'skill', 'common', 'self', '🕯️', 36, { heal: 5, exhaust: true }, { heal: 8, exhaust: true }),
  // --- uncommon ---
  C('heavy', 'Falling Beam', 2, 'attack', 'uncommon', 'enemy', '🪓', 8, { damage: 17 }, { damage: 23 }),
  C('flurry', 'Spark Flurry', 2, 'attack', 'uncommon', 'enemy', '🎆', 52, { damage: 3, hits: 4 }, { damage: 4, hits: 4 }),
  C('bulwark', 'Reliquary Wall', 2, 'skill', 'uncommon', 'self', '🧱', 215, { block: 16 }, { block: 22 }),
  C('ignite', 'Ignite', 1, 'skill', 'uncommon', 'enemy', '💥', 20, { burn: 3, vulnerable: 1 }, { burn: 5, vulnerable: 2 }),
  C('secondwind', 'Second Wind', 1, 'skill', 'uncommon', 'self', '🍃', 160, { block: 6, draw: 1 }, { block: 9, draw: 2 }),
  C('leech', 'Siphon Wick', 2, 'attack', 'uncommon', 'enemy', '🩸', 345, { damage: 10, heal: 4 }, { damage: 13, heal: 6 }),
  C('furnace', 'Furnace Heart', 1, 'power', 'uncommon', 'self', '❤️‍🔥', 14, { strength: 2 }, { strength: 3 }),
  C('ironlantern', 'Iron Lantern', 1, 'power', 'uncommon', 'self', '🏮', 200, { blockPerTurn: 4 }, { blockPerTurn: 6 }),
  C('barrage', 'Ember Barrage', 2, 'attack', 'uncommon', 'all', '☄️', 24, { damage: 8, burn: 2 }, { damage: 11, burn: 3 }),
  // --- rare ---
  C('cataclysm', 'Cataclysm', 3, 'attack', 'rare', 'all', '🌋', 4, { damage: 20, burn: 3 }, { damage: 27, burn: 4 }),
  C('phoenix', 'Phoenix Draft', 2, 'skill', 'rare', 'self', '🪶', 30, { draw: 3, energy: 1 }, { draw: 4, energy: 1 }),
  C('aegis', 'Aegis of Ash', 2, 'power', 'rare', 'self', '♾️', 240, { blockPerTurn: 3, strength: 1 }, { blockPerTurn: 5, strength: 2 }),
  C('execution', 'Last Bell', 2, 'attack', 'rare', 'enemy', '⏰', 280, { damage: 12, execute: 18 }, { damage: 16, execute: 24 }),
  C('wildfire', 'Wildfire', 2, 'skill', 'rare', 'all', '🔥', 16, { burn: 6 }, { burn: 9 }),
].map((c) => [c.id, c]));

export function cardDef(inst) { return CARDS[inst.id]; }
export function cardFx(inst) {
  const d = CARDS[inst.id];
  return inst.up ? { ...d.fx, ...d.upFx } : d.fx;
}
export function cardName(inst) { return CARDS[inst.id].name + (inst.up ? '+' : ''); }

export function cardText(inst) {
  const fx = cardFx(inst);
  const parts = [];
  if (fx.damage) parts.push(`Deal ${fx.damage}${fx.hits ? ` × ${fx.hits}` : ''} damage${CARDS[inst.id].target === 'all' ? ' to ALL enemies' : ''}.`);
  if (fx.execute) parts.push(`+${fx.execute} if target is below half HP.`);
  if (fx.block) parts.push(`Gain ${fx.block} Block.`);
  if (fx.burn) parts.push(`Apply ${fx.burn} Burn${CARDS[inst.id].target === 'all' ? ' to ALL' : ''}.`);
  if (fx.poison) parts.push(`Apply ${fx.poison} Poison.`);
  if (fx.vulnerable) parts.push(`Apply ${fx.vulnerable} Vulnerable.`);
  if (fx.weak) parts.push(`Apply ${fx.weak} Weak.`);
  if (fx.draw) parts.push(`Draw ${fx.draw} card${fx.draw > 1 ? 's' : ''}.`);
  if (fx.energy) parts.push(`Gain ${fx.energy} Energy.`);
  if (fx.heal) parts.push(`Heal ${fx.heal} HP.`);
  if (fx.strength) parts.push(`Gain ${fx.strength} Strength.`);
  if (fx.blockPerTurn) parts.push(`Gain ${fx.blockPerTurn} Block each turn.`);
  if (fx.exhaust) parts.push('Exhaust.');
  return parts.join(' ');
}

export function starterDeck() {
  return ['strike', 'strike', 'strike', 'strike', 'guard', 'guard', 'guard', 'guard', 'kindle', 'jab']
    .map((id) => makeCard(id));
}

const REWARD_POOL = Object.values(CARDS).filter((c) => c.rarity !== 'starter');
// Weighted reward draft: mostly commons, uncommons often, rares as a treat.
export function rollRewardCards(rng, n = 3, rareBoost = 0) {
  const chosen = [];
  const used = new Set();
  while (chosen.length < n) {
    const roll = rng.next() + rareBoost;
    const rarity = roll > 0.93 ? 'rare' : roll > 0.58 ? 'uncommon' : 'common';
    const pool = REWARD_POOL.filter((c) => c.rarity === rarity && !used.has(c.id));
    if (!pool.length) continue;
    const card = rng.pick(pool);
    used.add(card.id);
    chosen.push(makeCard(card.id));
  }
  return chosen;
}

export const RELICS = {
  lantern: { name: 'Keeper’s Lantern', icon: '🏮', text: 'Start each combat with +1 Energy on turn 1.' },
  bell: { name: 'Copper Bell', icon: '🔔', text: 'Draw +1 card on turn 1 of each combat.' },
  coal: { name: 'Living Coal', icon: '🪨', text: 'Your Burn deals +1 damage per tick.' },
  kettle: { name: 'Iron Kettle', icon: '🫖', text: 'Heal 4 HP after every combat.' },
  coin: { name: 'Gilded Coin', icon: '🪙', text: 'Gain 25% more gold.' },
  thorn: { name: 'Thorn Wick', icon: '🌵', text: 'Attackers take 3 damage back.' },
  heart: { name: 'Ember Heart', icon: '❤️', text: '+12 Max HP, heal 12.' },
  boots: { name: 'Ash Boots', icon: '🥾', text: 'Start each combat with 8 Block.' },
};
export const RELIC_POOL = Object.keys(RELICS).filter((k) => k !== 'lantern');

export const POTIONS = {
  fire: { name: 'Fire Flask', icon: '🧴', text: 'Deal 14 damage to ALL enemies.' },
  tonic: { name: 'Stone Tonic', icon: '🍶', text: 'Gain 14 Block.' },
  draught: { name: 'Spark Draught', icon: '⚗️', text: 'Gain 2 Energy.' },
  balm: { name: 'Warm Balm', icon: '🧉', text: 'Heal 16 HP.' },
};
