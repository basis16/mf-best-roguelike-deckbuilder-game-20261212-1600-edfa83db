// enemies.js — the tower's inhabitants and the intents they telegraph each turn.
// An intent is what an enemy WILL do when you end your turn: plan around it.
const E = (id, name, kind, hp, hue, moves) => ({ id, name, kind, hp, hue, moves });

export const ENEMIES = Object.fromEntries([
  E('wisp', 'Soot Wisp', 'wisp', 26, 265, [
    { kind: 'attack', dmg: 6, label: 'Poke' }, { kind: 'attack', dmg: 9, label: 'Flare' },
    { kind: 'debuff', weak: 1, label: 'Smother' }]),
  E('moth', 'Cinder Moth', 'moth', 34, 35, [
    { kind: 'attack', dmg: 5, hits: 2, label: 'Wingbeat' }, { kind: 'attack', dmg: 11, label: 'Dive' },
    { kind: 'block', block: 10, label: 'Cocoon' }]),
  E('acolyte', 'Ash Acolyte', 'acolyte', 40, 190, [
    { kind: 'attack', dmg: 8, label: 'Chant Bolt' }, { kind: 'buff', strength: 2, label: 'Kindle Rite' },
    { kind: 'debuff', vulnerable: 1, label: 'Mark' }]),
  E('golem', 'Kiln Golem', 'golem', 58, 16, [
    { kind: 'attack', dmg: 13, label: 'Slag Fist' }, { kind: 'block', block: 14, label: 'Harden' },
    { kind: 'attack', dmg: 7, hits: 2, label: 'Double Slam' }]),
  E('hound', 'Brazier Hound', 'hound', 44, 8, [
    { kind: 'attack', dmg: 10, label: 'Lunge' }, { kind: 'attack', dmg: 6, hits: 2, label: 'Snap Snap' },
    { kind: 'buff', strength: 1, label: 'Stoke' }]),
  E('sentry', 'Bell Sentry', 'sentry', 66, 48, [
    { kind: 'attack', dmg: 15, label: 'Toll Strike' }, { kind: 'block', block: 16, label: 'Brace' },
    { kind: 'debuff', weak: 2, label: 'Dull Chime' }]),
  E('weaver', 'Smoke Weaver', 'weaver', 52, 300, [
    { kind: 'attack', dmg: 9, label: 'Smoke Lash' }, { kind: 'debuff', vulnerable: 2, label: 'Unravel' },
    { kind: 'attack', dmg: 6, hits: 3, label: 'Threadstorm' }]),
  // Elites: bigger, meaner, drop a relic.
  E('knight', 'Charred Knight', 'knight', 92, 220, [
    { kind: 'attack', dmg: 16, label: 'Cleave' }, { kind: 'attack', dmg: 8, hits: 2, label: 'Twin Arc' },
    { kind: 'block', block: 18, label: 'Shield Wall' }, { kind: 'buff', strength: 2, label: 'Oath' }]),
  E('oracle', 'Ember Oracle', 'oracle', 80, 275, [
    { kind: 'attack', dmg: 12, label: 'Foreseen Bolt' }, { kind: 'debuff', weak: 2, label: 'Dimming' },
    { kind: 'attack', dmg: 20, label: 'Prophecy' }]),
  // The boss at the top of the tower.
  E('bellmother', 'The Bellmother', 'boss', 175, 350, [
    { kind: 'attack', dmg: 18, label: 'Great Toll' }, { kind: 'attack', dmg: 9, hits: 3, label: 'Peal of Three' },
    { kind: 'block', block: 22, label: 'Iron Skirt' }, { kind: 'buff', strength: 2, label: 'Wake the Tower' },
    { kind: 'debuff', vulnerable: 2, label: 'Crack the Bell' }]),
].map((e) => [e.id, e]));

const ENCOUNTERS = {
  early: [['wisp'], ['moth'], ['wisp', 'wisp'], ['acolyte'], ['moth', 'wisp']],
  mid: [['golem'], ['hound', 'wisp'], ['acolyte', 'moth'], ['sentry'], ['weaver'], ['hound', 'acolyte']],
  late: [['golem', 'moth'], ['weaver', 'acolyte'], ['sentry', 'hound'], ['golem', 'weaver'], ['sentry', 'sentry']],
  elite: [['knight'], ['oracle'], ['knight', 'wisp']],
  boss: [['bellmother']],
};

export function rollEncounter(rng, floor, kind) {
  if (kind === 'boss') return ENCOUNTERS.boss[0];
  if (kind === 'elite') return rng.pick(ENCOUNTERS.elite);
  const tier = floor <= 2 ? 'early' : floor <= 5 ? 'mid' : 'late';
  return rng.pick(ENCOUNTERS[tier]);
}

let enemySeq = 1;
export function spawnEnemy(id, rng, floorScale = 0) {
  const def = ENEMIES[id];
  const hp = Math.round(def.hp * (1 + floorScale) * rng.int(92, 108) / 100);
  return {
    uid: enemySeq++, id, name: def.name, kind: def.kind, hue: def.hue,
    hp, maxHp: hp, block: 0, strength: 0,
    status: { burn: 0, poison: 0, vulnerable: 0, weak: 0 },
    intent: null, flash: 0,
  };
}

// Pick the next telegraphed move; avoid repeating a buff/debuff twice in a row.
export function rollIntent(enemy, rng) {
  const moves = ENEMIES[enemy.id].moves;
  let move = rng.pick(moves);
  if (enemy.intent && move.kind !== 'attack' && move.kind === enemy.intent.kind) {
    move = moves.find((m) => m.kind === 'attack') || move;
  }
  enemy.intent = { ...move };
  return enemy.intent;
}

export function intentText(enemy) {
  const m = enemy.intent;
  if (!m) return '…';
  const str = enemy.strength || 0;
  if (m.kind === 'attack') return `⚔️ ${m.dmg + str}${m.hits ? `×${m.hits}` : ''}`;
  if (m.kind === 'block') return `🛡️ ${m.block}`;
  if (m.kind === 'buff') return `⬆️ +${m.strength} Str`;
  if (m.kind === 'debuff') return m.weak ? `🌫️ Weak ${m.weak}` : `🎯 Vuln ${m.vulnerable}`;
  return m.label;
}
export function intentTitle(enemy) {
  const m = enemy.intent;
  if (!m) return '';
  return `${m.label}: ${intentText(enemy)}`;
}
