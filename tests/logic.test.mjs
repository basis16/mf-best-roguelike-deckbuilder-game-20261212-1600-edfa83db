// logic.test.mjs — headless checks of the core rules: node tests/logic.test.mjs
import assert from 'node:assert';
import { newRun, enterNode, resolveCombatEnd, claimRewardCard } from '../game/src/run.js';
import { playCard, endTurn, calcDamage, usePotion } from '../game/src/combat.js';
import { reachableNodes } from '../game/src/map.js';
import { makeCard } from '../game/src/cards.js';

// Damage maths: strength, weak, vulnerable.
assert.equal(calcDamage(10, 2, 0, 0), 12);
assert.equal(calcDamage(10, 0, 1, 0), 7);
assert.equal(calcDamage(10, 0, 0, 1), 15);

// Map: 8 floors, boss last, every node reaches the next floor.
let s = newRun(12345);
assert.equal(s.map.length, 8);
assert.equal(s.map[7][0].type, 'boss');
for (let f = 0; f < 7; f++) for (const n of s.map[f]) assert.ok(n.next.length >= 1);
assert.equal(reachableNodes(s.map, null).length, 3);

// Enter a battle: hand of 5 (+bell later), 4 energy with the lantern relic.
const first = reachableNodes(s.map, null)[0];
assert.ok(enterNode(s, first.id));
assert.equal(s.screen, 'combat');
assert.equal(s.combat.hand.length, 5);
assert.equal(s.combat.energy, 4);
assert.ok(s.combat.enemies.every((e) => e.intent));

// Play an attack: energy spent, enemy loses HP or block.
s.combat.hand = [makeCard('strike'), makeCard('guard'), makeCard('expose')];
const enemy = s.combat.enemies[0];
const hpBefore = enemy.hp;
assert.ok(playCard(s, s.combat.hand[2].uid, enemy.uid)); // expose: vulnerable
assert.ok(playCard(s, s.combat.hand[0].uid, enemy.uid)); // strike 7 x1.5 = 10
assert.equal(enemy.hp, hpBefore - 10);
assert.equal(s.combat.energy, 2);
assert.ok(playCard(s, s.combat.hand[0].uid)); // guard
assert.equal(s.combat.block, 7);

// End turn: enemy acts on intent, fresh hand + 3 energy, block reset.
const playerHp = s.player.hp;
endTurn(s);
if (!s.combat.over) {
  assert.equal(s.combat.turn, 2);
  assert.equal(s.combat.energy, 3);
  assert.equal(s.combat.hand.length, 5);
  assert.ok(s.player.hp <= playerHp);
}

// Potion + reward flow: force a win, draft a card, deck grows by one.
s = newRun(777);
enterNode(s, reachableNodes(s.map, null)[0].id);
s.player.potions = ['fire'];
for (const e of s.combat.enemies) e.hp = 5;
assert.ok(usePotion(s, 0));
assert.equal(s.combat.over, 'won');
const deckBefore = s.player.deck.length;
assert.ok(resolveCombatEnd(s));
assert.equal(s.screen, 'reward');
assert.equal(s.reward.cards.length, 3);
claimRewardCard(s, s.reward.cards[0].uid);
assert.equal(s.player.deck.length, deckBefore + 1);
assert.equal(s.screen, 'map');

// Full-run simulation: greedy bot climbs until victory/defeat/map end.
for (let seed = 1; seed <= 30; seed++) {
  const run = newRun(seed * 999);
  let guard = 0;
  while (!['victory', 'defeat'].includes(run.screen) && guard++ < 400) {
    if (run.screen === 'title') run.screen = 'map';
    else if (run.screen === 'map') {
      const options = reachableNodes(run.map, run.currentNodeId);
      assert.ok(options.length, 'map must always offer a next room');
      const pick = options.find((n) => n.type === 'rest' && run.player.hp < 35)
        || options.find((n) => n.type === 'battle') || options[0];
      enterNode(run, pick.id);
    } else if (run.screen === 'combat') {
      let acted = true;
      while (acted && !run.combat.over) {
        acted = false;
        for (const card of [...run.combat.hand]) {
          const target = run.combat.enemies.find((e) => e.hp > 0);
          if (playCard(run, card.uid, target?.uid)) { acted = true; break; }
        }
      }
      if (!run.combat.over) endTurn(run);
      if (run.combat.over) resolveCombatEnd(run);
    } else if (run.screen === 'reward') claimRewardCard(run, run.reward.cards[0].uid);
    else if (run.screen === 'shop' || run.screen === 'event') { run.screen = 'map'; run.shop = null; run.event = null; }
    else if (run.screen === 'rest') { run.player.hp = Math.min(run.player.maxHp, run.player.hp + 20); run.screen = 'map'; }
    else break;
  }
  assert.ok(['victory', 'defeat'].includes(run.screen), `seed ${seed} ended in ${run.screen}`);
}
console.log('All Emberfall Reliquary logic tests passed (incl. 30 simulated full runs).');
