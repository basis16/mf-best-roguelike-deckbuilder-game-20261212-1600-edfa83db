// combat.js — turn-based card combat: energy, draw, block, statuses, intents.
// All functions mutate the run state and append to its log + floating numbers.
import { cardDef, cardFx, cardName } from './cards.js';
import { spawnEnemy, rollIntent, intentTotal } from './enemies.js';

let floaterSeq = 1;
export function float(state, target, text, cls = 'dmg') {
  state.floaters.push({ id: floaterSeq++, target, text, cls });
  if (state.floaters.length > 14) state.floaters.splice(0, state.floaters.length - 14);
}
export function log(state, text) {
  state.log.unshift(text);
  if (state.log.length > 30) state.log.length = 30;
}
const alive = (c) => c.enemies.filter((e) => e.hp > 0);
export const hasRelic = (state, id) => state.player.relics.includes(id);

export function startCombat(state, encounterIds, nodeType) {
  const rng = state.rng;
  const scale = nodeType === 'boss' ? 0 : Math.max(0, state.floor - 1) * 0.04;
  const combat = {
    nodeType, turn: 1, energy: 3, maxEnergy: 3, block: 0,
    strength: 0, blockPerTurn: 0, powers: [],
    playerStatus: { vulnerable: 0, weak: 0 },
    enemies: encounterIds.map((id) => spawnEnemy(id, rng, scale)),
    drawPile: rng.shuffle(state.player.deck),
    hand: [], discard: [], exhaust: [], over: null,
  };
  state.combat = combat;
  state.selectedUid = null; state.targetUid = null; state.shakeUid = null;
  if (hasRelic(state, 'lantern')) combat.energy += 1;
  if (hasRelic(state, 'boots')) combat.block += 8;
  for (const e of combat.enemies) rollIntent(e, rng);
  drawCards(state, 5 + (hasRelic(state, 'bell') ? 1 : 0));
  log(state, `⚔️ ${combat.enemies.map((e) => e.name).join(' + ')} — read their intents, then spend your Energy.`);
  return combat;
}

export function drawCards(state, n) {
  const c = state.combat;
  for (let i = 0; i < n; i++) {
    if (!c.drawPile.length) {
      if (!c.discard.length) return;
      c.drawPile = state.rng.shuffle(c.discard);
      c.discard = [];
      log(state, '🔀 Discard shuffled back into your deck.');
    }
    const drawn = c.drawPile.pop();
    if (c.hand.length < 10) c.hand.push(drawn);
    else { c.discard.push(drawn); log(state, `🂠 Hand full — ${cardName(drawn)} is discarded.`); }
  }
}

// Damage maths: Strength adds, Weak cuts the attacker by 25%, Vulnerable
// makes the defender take 50% more. Block absorbs before HP.
export function calcDamage(base, attackerStrength, attackerWeak, defenderVulnerable) {
  let dmg = base + attackerStrength;
  if (attackerWeak > 0) dmg = Math.floor(dmg * 0.75);
  if (defenderVulnerable > 0) dmg = Math.floor(dmg * 1.5);
  return Math.max(0, dmg);
}

export function damageEnemy(state, enemy, base, opts = {}) {
  const c = state.combat;
  if (enemy.hp <= 0) return 0;
  const dmg = opts.raw ? base
    : calcDamage(base, c.strength, c.playerStatus.weak, enemy.status.vulnerable);
  const blocked = opts.bypassBlock ? 0 : Math.min(enemy.block, dmg);
  enemy.block -= blocked;
  const dealt = dmg - blocked;
  enemy.hp = Math.max(0, enemy.hp - dealt);
  enemy.flash++;
  float(state, enemy.uid, dealt > 0 ? `-${dealt}` : 'Blocked', dealt > 0 ? 'dmg' : 'block');
  if (enemy.hp <= 0) { state.stats.kills++; log(state, `💀 ${enemy.name} crumbles to ash.`); }
  else if (enemy.id === 'bellmother' && !enemy.phase2 && enemy.hp <= enemy.maxHp / 2) {
    // Phase two: the bell cracks — she hits harder, but the crack is a window.
    enemy.phase2 = true;
    enemy.strength += 2;
    enemy.status.vulnerable += 2;
    enemy.block = 0;
    float(state, enemy.uid, '🔔 CRACKED!', 'debuff');
    log(state, '🔔 The Bellmother CRACKS: +2 Strength, but Vulnerable 2 — strike the crack!');
  }
  checkCombatEnd(state);
  return dealt;
}

export function damagePlayer(state, base, attacker) {
  const c = state.combat;
  const dmg = attacker
    ? calcDamage(base, attacker.strength, attacker.status.weak, c.playerStatus.vulnerable)
    : base;
  const blocked = Math.min(c.block, dmg);
  c.block -= blocked;
  const dealt = dmg - blocked;
  state.player.hp = Math.max(0, state.player.hp - dealt);
  float(state, 'player', dealt > 0 ? `-${dealt}` : 'Blocked!', dealt > 0 ? 'hurt' : 'block');
  if (attacker && hasRelic(state, 'thorn') && attacker.hp > 0) {
    attacker.hp = Math.max(0, attacker.hp - 3);
    attacker.flash++;
    float(state, attacker.uid, '-3 🌵', 'dmg');
    if (attacker.hp <= 0) { state.stats.kills++; log(state, `🌵 Thorn Wick finishes ${attacker.name}!`); }
  }
  checkCombatEnd(state);
  return dealt;
}

export function checkCombatEnd(state) {
  const c = state.combat;
  if (!c || c.over) return c?.over;
  if (state.player.hp <= 0) c.over = 'lost';
  else if (alive(c).length === 0) c.over = 'won';
  return c.over;
}


// Simulate a card's damage against one enemy (Strength/Weak/Vulnerable,
// Block absorption, multi-hit, execute bonus as HP drops) without playing
// it — the number the UI previews on a targetable enemy.
export function previewCardDamage(state, inst, enemy) {
  const c = state.combat, fx = cardFx(inst);
  if (!c || !fx.damage || enemy.hp <= 0) return 0;
  let hp = enemy.hp, block = enemy.block, loss = 0;
  // A card that also applies Vulnerable (Ignite) lands it before the damage.
  const vuln = enemy.status.vulnerable + (fx.vulnerable || 0);
  for (let h = 0; h < (fx.hits || 1) && hp > 0; h++) {
    const bonus = fx.execute && hp < enemy.maxHp / 2 ? fx.execute : 0;
    const dmg = calcDamage(fx.damage + bonus, c.strength, c.playerStatus.weak, vuln);
    const through = Math.max(0, dmg - block);
    block = Math.max(0, block - dmg);
    loss += Math.min(hp, through);
    hp -= through;
  }
  return loss;
}

// Total attack damage headed at the player when the turn ends, using the
// truthful intent maths. Enemies that Burn/Poison will finish first never
// get their attack off, so they are excluded.
export function incomingDamage(state) {
  const c = state.combat;
  if (!c || c.over) return 0;
  let total = 0;
  for (const e of alive(c)) {
    const ticks = (e.status.burn > 0 ? e.status.burn + (hasRelic(state, 'coal') ? 1 : 0) : 0)
      + (e.status.poison > 0 ? e.status.poison : 0);
    if (ticks >= e.hp) continue;
    total += intentTotal(e, c.playerStatus);
  }
  return total;
}

export function canPlay(state, inst) {
  const c = state.combat;
  return c && !c.over && cardDef(inst).cost <= c.energy;
}

// Play a card from hand. Returns true when it resolved.
export function playCard(state, uid, targetUid = null) {
  const c = state.combat;
  const idx = c.hand.findIndex((h) => h.uid === uid);
  if (idx < 0) return false;
  const inst = c.hand[idx];
  const def = cardDef(inst);
  const fx = cardFx(inst);
  if (!canPlay(state, inst)) { log(state, `⚡ Not enough Energy for ${def.name}.`); return false; }
  let targets = [];
  if (def.target === 'enemy') {
    const t = c.enemies.find((e) => e.uid === targetUid && e.hp > 0) || alive(c)[0];
    if (!t) return false;
    targets = [t];
  } else if (def.target === 'all') targets = alive(c);

  c.energy -= def.cost;
  c.hand.splice(idx, 1);
  state.selectedUid = null; state.targetUid = null; state.shakeUid = null;
  state.stats.cardsPlayed++;
  log(state, `${def.icon} You play ${cardName(inst)}.`);

  if (fx.strength) { c.strength += fx.strength; float(state, 'player', `+${fx.strength} Str`, 'buff'); }
  if (fx.blockPerTurn) { c.blockPerTurn += fx.blockPerTurn; float(state, 'player', `+${fx.blockPerTurn} Block/turn`, 'buff'); }
  if (def.type === 'power') c.powers.push(cardName(inst));
  if (fx.block) { c.block += fx.block; float(state, 'player', `+${fx.block} 🛡️`, 'block'); }
  if (fx.heal) healPlayer(state, fx.heal);
  if (fx.energy) { c.energy += fx.energy; float(state, 'player', `+${fx.energy} ⚡`, 'buff'); }

  for (const t of targets) {
    if (fx.vulnerable) { t.status.vulnerable += fx.vulnerable; float(state, t.uid, `Vuln ${fx.vulnerable}`, 'debuff'); }
    if (fx.weak) { t.status.weak += fx.weak; float(state, t.uid, `Weak ${fx.weak}`, 'debuff'); }
    if (fx.burn) { t.status.burn += fx.burn; float(state, t.uid, `🔥${fx.burn}`, 'burn'); }
    if (fx.poison) { t.status.poison += fx.poison; float(state, t.uid, `🧪${fx.poison}`, 'poison'); }
    if (fx.damage) {
      const hits = fx.hits || 1;
      for (let h = 0; h < hits && t.hp > 0; h++) {
        const bonus = fx.execute && t.hp < t.maxHp / 2 ? fx.execute : 0;
        damageEnemy(state, t, fx.damage + bonus);
      }
    }
  }
  if (fx.draw) drawCards(state, fx.draw);
  (fx.exhaust || def.type === 'power' ? c.exhaust : c.discard).push(inst);
  checkCombatEnd(state);
  return true;
}

export function healPlayer(state, amount) {
  const before = state.player.hp;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + amount);
  const healed = state.player.hp - before;
  if (healed > 0) float(state, 'player', `+${healed} ❤️`, 'heal');
  return healed;
}

export function usePotion(state, index) {
  const id = state.player.potions[index];
  if (!id) return false;
  const c = state.combat;
  if (id !== 'balm' && (!c || c.over)) return false;
  state.player.potions.splice(index, 1);
  if (id === 'fire') { log(state, '🧴 Fire Flask shatters over every enemy!'); for (const e of alive(c)) damageEnemy(state, e, 14, { raw: true }); }
  if (id === 'tonic') { c.block += 14; float(state, 'player', '+14 🛡️', 'block'); }
  if (id === 'draught') { c.energy += 2; float(state, 'player', '+2 ⚡', 'buff'); }
  if (id === 'balm') healPlayer(state, 16);
  checkCombatEnd(state);
  return true;
}

// End turn: discard hand, enemies burn/poison-tick then act on their intent,
// then a fresh player turn (Block resets, Energy refills, draw 5).
export function endTurn(state) {
  const c = state.combat;
  if (!c || c.over) return;
  state.selectedUid = null; state.targetUid = null; state.shakeUid = null;
  c.discard.push(...c.hand);
  c.hand = [];
  for (const e of c.enemies) if (e.status.vulnerable > 0) e.status.vulnerable--;
  if (c.playerStatus.weak > 0) c.playerStatus.weak--;
  log(state, '— Enemy turn —');

  for (const e of alive(c)) {
    // Enemy Block only lasts through the player turn it was braced against.
    if (e.block > 0) { e.block = 0; }
    if (e.status.burn > 0) {
      const tick = e.status.burn + (hasRelic(state, 'coal') ? 1 : 0);
      e.status.burn = Math.max(0, e.status.burn - 1);
      log(state, `🔥 ${e.name} burns for ${tick}.`);
      damageEnemy(state, e, tick, { raw: true, bypassBlock: true });
      if (c.over) return;
    }
    if (e.hp > 0 && e.status.poison > 0) {
      const tick = e.status.poison;
      e.status.poison = Math.max(0, e.status.poison - 1);
      log(state, `🧪 Poison eats ${e.name} for ${tick}.`);
      damageEnemy(state, e, tick, { raw: true, bypassBlock: true });
      if (c.over) return;
    }
    if (e.hp <= 0) continue;
    const m = e.intent;
    if (!m) continue;
    if (m.kind === 'attack') {
      const hits = m.hits || 1;
      for (let h = 0; h < hits; h++) {
        const dealt = damagePlayer(state, m.dmg, e);
        log(state, `⚔️ ${e.name} uses ${m.label} — ${dealt} damage gets through.`);
        if (c.over) return;
      }
    } else if (m.kind === 'block') {
      e.block += m.block; float(state, e.uid, `+${m.block} 🛡️`, 'block');
      log(state, `🛡️ ${e.name} braces (${m.label}).`);
    } else if (m.kind === 'buff') {
      e.strength += m.strength; float(state, e.uid, `+${m.strength} Str`, 'buff');
      log(state, `⬆️ ${e.name} grows stronger (${m.label}).`);
    } else if (m.kind === 'debuff') {
      if (m.weak) c.playerStatus.weak += m.weak;
      if (m.vulnerable) c.playerStatus.vulnerable += m.vulnerable;
      float(state, 'player', m.weak ? `Weak ${m.weak}` : `Vuln ${m.vulnerable}`, 'debuff');
      log(state, `🌫️ ${e.name} afflicts you (${m.label}).`);
    }
  }
  for (const e of c.enemies) if (e.status.weak > 0) e.status.weak--;
  if (c.playerStatus.vulnerable > 0) c.playerStatus.vulnerable--;
  if (checkCombatEnd(state)) return;

  c.turn++;
  state.stats.turns++;
  c.block = c.blockPerTurn;
  c.energy = c.maxEnergy;
  for (const e of alive(c)) rollIntent(e, state.rng);
  drawCards(state, 5);
  log(state, `— Your turn ${c.turn}: 3 Energy, fresh hand. —`);
}
