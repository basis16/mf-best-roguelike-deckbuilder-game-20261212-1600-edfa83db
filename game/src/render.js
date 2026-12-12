// render.js — all screens as HTML: combat, map, reward, shop, rest, event.
// Pure function of state; main.js wires clicks via data-action attributes.
import { cardDef, cardText, cardName, RELICS, POTIONS } from './cards.js';
import { intentText, intentTitle } from './enemies.js';
import { incomingDamage, previewCardDamage } from './combat.js';
import { NODE_META, reachableNodes } from './map.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hpBar = (hp, max, cls = '') =>
  `<div class="hpbar ${cls}"><div class="hpfill" style="width:${Math.max(0, hp / max * 100)}%"></div><span>${hp} / ${max}</span></div>`;

// Original inline-SVG creature art, one silhouette family per enemy kind.
export function enemyArt(kind, hue) {
  const body = `hsl(${hue} 55% 42%)`, dark = `hsl(${hue} 60% 26%)`, glow = `hsl(${(hue + 40) % 360} 95% 65%)`;
  const eyeY = { golem: 23, sentry: 38, boss: 40, knight: 0, hound: 42 }[kind] ?? 46;
  const eyes = eyeY ? `<circle cx="42" cy="${eyeY}" r="5" fill="${glow}"/><circle cx="58" cy="${eyeY}" r="5" fill="${glow}"/>` : '';
  const shapes = {
    wisp: `<path d="M50 8 Q78 34 72 62 Q68 84 50 92 Q32 84 28 62 Q22 34 50 8Z" fill="${body}"/><path d="M38 78 Q50 66 62 78 Q56 92 50 96 Q44 92 38 78Z" fill="${dark}"/>`,
    moth: `<ellipse cx="24" cy="42" rx="22" ry="13" fill="${body}" transform="rotate(-28 24 42)"/><ellipse cx="76" cy="42" rx="22" ry="13" fill="${body}" transform="rotate(28 76 42)"/><ellipse cx="50" cy="56" rx="13" ry="26" fill="${dark}"/><path d="M44 32 Q36 14 26 12 M56 32 Q64 14 74 12" stroke="${glow}" stroke-width="3" fill="none"/>`,
    acolyte: `<path d="M50 10 L74 88 L26 88Z" fill="${body}"/><circle cx="50" cy="38" r="15" fill="${dark}"/><path d="M50 52 L50 84" stroke="${glow}" stroke-width="4"/>`,
    golem: `<rect x="24" y="30" width="52" height="52" rx="10" fill="${body}"/><rect x="8" y="40" width="16" height="38" rx="7" fill="${dark}"/><rect x="76" y="40" width="16" height="38" rx="7" fill="${dark}"/><rect x="36" y="12" width="28" height="22" rx="6" fill="${dark}"/><circle cx="50" cy="58" r="9" fill="${glow}"/>`,
    hound: `<ellipse cx="50" cy="62" rx="30" ry="18" fill="${body}"/><circle cx="78" cy="44" r="15" fill="${body}"/><path d="M70 32 L64 14 L80 26 M86 32 L92 14 L94 30" fill="${dark}"/><path d="M22 56 Q6 44 10 28" stroke="${dark}" stroke-width="7" fill="none"/><path d="M36 76 L34 92 M64 76 L66 92" stroke="${dark}" stroke-width="7"/>`,
    sentry: `<path d="M50 6 Q76 22 76 52 L82 84 L18 84 L24 52 Q24 22 50 6Z" fill="${body}"/><rect x="16" y="82" width="68" height="8" rx="4" fill="${dark}"/><circle cx="50" cy="94" r="6" fill="${glow}"/>`,
    weaver: `<circle cx="50" cy="44" r="24" fill="${body}"/><path d="M30 60 Q12 74 8 92 M42 66 Q34 82 34 94 M58 66 Q66 82 66 94 M70 60 Q88 74 92 92" stroke="${dark}" stroke-width="6" fill="none"/>`,
    knight: `<path d="M34 88 L38 40 L62 40 L66 88Z" fill="${body}"/><path d="M36 40 Q36 12 50 10 Q64 12 64 40Z" fill="${dark}"/><rect x="44" y="26" width="12" height="4" fill="${glow}"/><path d="M70 30 L88 78 L76 82 L64 40Z" fill="${glow}"/><path d="M16 44 L34 38 L34 76 Q24 84 16 76Z" fill="${dark}"/>`,
    oracle: `<circle cx="50" cy="34" r="20" fill="${body}"/><path d="M28 90 Q34 56 50 54 Q66 56 72 90Z" fill="${dark}"/><circle cx="50" cy="34" r="9" fill="${glow}"/><circle cx="50" cy="34" r="4" fill="#1b1026"/>`,
    boss: `<path d="M50 4 Q86 24 86 58 L94 86 L6 86 L14 58 Q14 24 50 4Z" fill="${body}"/><rect x="4" y="84" width="92" height="9" rx="4" fill="${dark}"/><circle cx="50" cy="97" r="7" fill="${glow}"/><path d="M28 44 Q50 34 72 44" stroke="${glow}" stroke-width="4" fill="none"/>`,
  };
  return `<svg viewBox="0 0 100 104" class="enemy-svg" aria-hidden="true">${shapes[kind] || shapes.wisp}${kind === 'oracle' ? '' : eyes}</svg>`;
}

export function keeperArt() {
  return `<svg viewBox="0 0 100 110" class="keeper-svg" aria-hidden="true">
    <path d="M50 14 Q68 30 66 52 L74 100 L26 100 L34 52 Q32 30 50 14Z" fill="#274b63"/>
    <circle cx="50" cy="34" r="13" fill="#f2c99a"/>
    <path d="M36 30 Q50 12 64 30 L64 24 Q50 8 36 24Z" fill="#17303f"/>
    <path d="M64 58 L80 66" stroke="#f2c99a" stroke-width="7" stroke-linecap="round"/>
    <rect x="72" y="62" width="17" height="22" rx="3" fill="#3a2a18"/>
    <circle cx="80" cy="73" r="6" fill="#ffb347"/><circle cx="80" cy="73" r="11" fill="#ffb347" opacity="0.35"/>
  </svg>`;
}

export function cardHtml(inst, opts = {}) {
  const def = cardDef(inst);
  const cls = ['card', `type-${def.type}`, `rarity-${def.rarity}`,
    opts.selected ? 'selected' : '', opts.disabled ? 'disabled' : '',
    opts.shake ? 'shake' : '',
    opts.small ? 'small' : '', opts.big ? 'big' : ''].join(' ');
  const style = `--hue:${def.hue};${opts.rot !== undefined ? `--rot:${opts.rot}deg;--lift:${opts.lift || 0}px;` : ''}`;
  return `<button class="${cls}" style="${style}" ${opts.action ? `data-action="${opts.action}" data-uid="${inst.uid}"` : ''}
    ${opts.disabled ? 'aria-disabled="true"' : ''}
    aria-label="${esc(cardName(inst))}, cost ${def.cost}. ${esc(cardText(inst))}${opts.disabled ? ' Not enough Energy.' : ''}"
    title="${esc(cardName(inst))} — ${esc(cardText(inst))}${opts.disabled ? ' (not enough Energy)' : ''}">
    <span class="card-cost">${def.cost}</span>
    <span class="card-name">${esc(cardName(inst))}</span>
    <span class="card-art">${def.icon}</span>
    <span class="card-type">${def.type} · ${def.rarity}</span>
    <span class="card-text">${esc(cardText(inst))}</span>
    ${opts.key ? `<span class="card-key">${opts.key}</span>` : ''}
  </button>`;
}

function statusPills(status) {
  const pills = [];
  if (status.burn) pills.push(`<span class="pill burn">🔥 Burn ${status.burn}</span>`);
  if (status.poison) pills.push(`<span class="pill poison">🧪 Poison ${status.poison}</span>`);
  if (status.vulnerable) pills.push(`<span class="pill vuln">🎯 Vuln ${status.vulnerable}</span>`);
  if (status.weak) pills.push(`<span class="pill weak">🌫️ Weak ${status.weak}</span>`);
  return pills.join('');
}

function floatersHtml(state, target) {
  return state.floaters.filter((f) => f.target === target)
    .map((f, i) => `<span class="floater ${f.cls}" style="--i:${i}">${esc(f.text)}</span>`).join('');
}

function topBar(state) {
  const p = state.player;
  const relics = p.relics.map((id) =>
    `<span class="relic" title="${esc(RELICS[id].name)}: ${esc(RELICS[id].text)}">${RELICS[id].icon}</span>`).join('');
  const potions = p.potions.map((id, i) =>
    `<button class="potion" data-action="potion" data-index="${i}" title="${esc(POTIONS[id].name)}: ${esc(POTIONS[id].text)}">${POTIONS[id].icon}</button>`).join('')
    || '<span class="dim">no potions</span>';
  const route = state.map.map((col, i) => {
    const here = state.currentNodeId && col.some((n) => n.id === state.currentNodeId);
    const done = col.some((n) => n.visited);
    return `<span class="route-dot ${here ? 'here' : done ? 'done' : ''} ${i === 7 ? 'boss' : ''}" title="Floor ${i + 1}"></span>`;
  }).join('<span class="route-line"></span>');
  return `<header class="topbar">
    <div class="brand">🏮 Emberfall Reliquary</div>
    <div class="route" title="Tower progress: 7 floors, then the Bellmother">${route}<span class="route-label">Floor ${Math.max(1, state.floor)}/8 🔔</span></div>
    <div class="top-stats">
      <span class="stat hp">❤️ ${p.hp}/${p.maxHp}</span>
      <span class="stat gold">🪙 ${p.gold}</span>
      <button class="stat deckbtn" data-action="deck" title="View your deck">🂠 Deck ${p.deck.length}</button>
      <span class="relics">${relics}</span>
      <span class="potions">${potions}</span>
    </div>
  </header>`;
}

function deckOverlay(state) {
  if (!state.deckView) return '';
  const cards = [...state.player.deck]
    .sort((a, b) => cardDef(a).cost - cardDef(b).cost || cardName(a).localeCompare(cardName(b)))
    .map((c) => cardHtml(c, { small: true })).join('');
  return `<div class="overlay"><div class="panel deck-panel">
    <h2>Your Deck — ${state.player.deck.length} cards</h2>
    <div class="deck-grid">${cards}</div>
    <button class="btn primary" data-action="deck">Close (Esc)</button>
  </div></div>`;
}

function combatScreen(state) {
  const c = state.combat, p = state.player;
  const selected = c.hand.find((h) => h.uid === state.selectedUid);
  const targeting = selected && cardDef(selected).target === 'enemy';
  const enemies = c.enemies.map((e) => {
    if (e.hp <= 0) return `<div class="enemy dead"><div class="enemy-art">💨</div><div class="enemy-name">${esc(e.name)}</div><div class="dim">ash</div></div>`;
    const preview = selected ? previewCardDamage(state, selected, e) : 0;
    const showPreview = selected && (targeting || cardDef(selected).target === 'all') && preview > 0;
    const kbdTarget = targeting && state.targetUid === e.uid;
    return `<div class="enemy ${targeting ? 'targetable' : ''} ${kbdTarget ? 'kbd-target' : ''}" data-action="enemy" data-uid="${e.uid}" title="${esc(intentTitle(e, c.playerStatus))}">
      <div class="intent ${e.intent?.kind || ''}" title="Intent — what it does when you end your turn">${esc(intentText(e, c.playerStatus))}<small>${esc(e.intent?.label || '')}</small></div>
      ${showPreview ? `<div class="dmg-preview" title="Damage preview for ${esc(cardName(selected))}, after Block/status">${preview >= e.hp ? '💀 LETHAL' : `→ −${preview} HP`}</div>` : ''}
      <div class="enemy-art">${enemyArt(e.kind, e.hue)}${floatersHtml(state, e.uid)}</div>
      <div class="enemy-name">${esc(e.name)}${e.strength ? ` <span class="str">⬆️${e.strength}</span>` : ''}</div>
      ${hpBar(e.hp, e.maxHp)}
      <div class="enemy-sub">${e.block ? `<span class="pill block">🛡️ Block ${e.block}</span>` : ''}${statusPills(e.status)}</div>
    </div>`;
  }).join('');
  const hand = c.hand.map((inst, i) => cardHtml(inst, {
    action: 'card', key: i === 9 ? 0 : i + 1,
    selected: inst.uid === state.selectedUid,
    shake: inst.uid === state.shakeUid,
    disabled: cardDef(inst).cost > c.energy,
    rot: (i - (c.hand.length - 1) / 2) * 3.2,
    lift: Math.abs(i - (c.hand.length - 1) / 2) * 6 - 12,
  })).join('');
  const logLines = state.log.slice(0, 5).map((l) => `<div>${esc(l)}</div>`).join('');
  return `${topBar(state)}
  <section class="battlefield">
    <div class="player-panel">
      <div class="keeper">${keeperArt()}${floatersHtml(state, 'player')}</div>
      <div class="player-name">The Lantern Keeper</div>
      ${hpBar(p.hp, p.maxHp, 'player-hp')}
      <div class="player-sub">
        ${c.block ? `<span class="pill block big-pill">🛡️ Block ${c.block}</span>` : '<span class="pill ghost">🛡️ Block 0</span>'}
        ${c.strength ? `<span class="pill buff">⬆️ Strength ${c.strength}</span>` : ''}
        ${statusPills(c.playerStatus)}
      </div>
      ${c.powers.length ? `<div class="powers">Powers: ${c.powers.map(esc).join(' · ')}</div>` : ''}
      <div class="turn-label">Turn ${c.turn} · ${c.nodeType === 'boss' ? '🔔 BOSS FIGHT' : c.nodeType === 'elite' ? '👹 Elite fight' : 'Battle'}</div>
      ${(() => { const inc = incomingDamage(state); const through = Math.max(0, inc - c.block);
        return inc === 0
          ? '<div class="incoming safe">🛡️ No attack incoming</div>'
          : through === 0
            ? `<div class="incoming safe">🛡️ Incoming ${inc} — fully blocked</div>`
            : `<div class="incoming danger">⚠️ Incoming ${inc} · Block ${c.block} → −${through} HP</div>`; })()}
    </div>
    <div class="enemies">${enemies}</div>
    <aside class="combat-log"><h3>Battle log</h3>${logLines}</aside>
  </section>
  <section class="hand-row">
    <div class="pile draw-pile" title="Draw pile"><div class="pile-card">🏮</div><b>${c.drawPile.length}</b><small>Draw</small></div>
    <div class="energy" title="Energy: spend it on cards, refills each turn"><span class="energy-orb">⚡</span><b>${c.energy}<small>/${c.maxEnergy}</small></b><small>Energy</small></div>
    <div class="hand">${hand || '<div class="empty-hand">No cards in hand — end your turn.</div>'}</div>
    <div class="pile discard-pile" title="Discard pile"><div class="pile-card dim-card">🂠</div><b>${c.discard.length}</b><small>Discard</small></div>
    <div class="endturn-wrap">
      <button class="btn endturn ${c.hand.some((h) => cardDef(h).cost <= c.energy) ? '' : 'ready'}" data-action="endturn">End Turn ⏭️</button>
      <small>${targeting ? '🎯 Click an enemy, or ←/→ + Enter' : 'Click a card · keys 1–0 · E = end turn'}</small>
      ${c.exhaust.length ? `<small>Exhausted: ${c.exhaust.length}</small>` : ''}
    </div>
  </section>`;
}

function mapScreen(state) {
  const reachable = new Set(reachableNodes(state.map, state.currentNodeId).map((n) => n.id));
  const W = 1140, H = 452;
  const pos = (n) => {
    const col = state.map[n.floor];
    const x = 70 + n.floor * ((W - 150) / 7);
    const y = col.length === 1 ? H / 2 : 62 + n.row * ((H - 124) / (col.length - 1));
    return { x, y };
  };
  let lines = '';
  for (const col of state.map) for (const n of col) for (const nextId of n.next) {
    const target = state.map.flat().find((m) => m.id === nextId);
    const a = pos(n), b = pos(target);
    const lit = n.id === state.currentNodeId && reachable.has(nextId);
    const walked = n.visited && target.visited;
    lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="map-line ${lit ? 'lit' : walked ? 'walked' : ''}"/>`;
  }
  const nodes = state.map.flat().map((n) => {
    const { x, y } = pos(n);
    const meta = NODE_META[n.type];
    const isHere = n.id === state.currentNodeId;
    const can = reachable.has(n.id);
    return `<button class="map-node ${n.type} ${can ? 'reachable' : ''} ${n.visited ? 'visited' : ''} ${isHere ? 'here' : ''}"
      style="left:${x}px;top:${y}px;--node:${meta.color}" ${can ? `data-action="node" data-uid="${n.id}"` : 'disabled'}
      title="Floor ${n.floor + 1}: ${meta.label}${can ? ' — click to enter' : ''}">
      <span class="node-icon">${isHere ? '🏮' : meta.icon}</span><span class="node-label">${meta.label}</span>
    </button>`;
  }).join('');
  const floorLabels = state.map.map((_, i) =>
    `<span class="floor-label" style="left:${70 + i * ((W - 150) / 7)}px">${i === 7 ? '🔔 BOSS' : `Floor ${i + 1}`}</span>`).join('');
  return `${topBar(state)}
  <section class="screen map-screen">
    <h1 class="screen-title">🗼 Climb the Emberfall Tower</h1>
    <p class="screen-sub">${esc(state.message || 'Choose your next room. Every route ends at the Bellmother — plan HP, gold and deck on the way.')}</p>
    <div class="map-board" style="width:${W}px;height:${H}px">
      <svg class="map-lines" viewBox="0 0 ${W} ${H}">${lines}</svg>${floorLabels}${nodes}
      <div class="map-start">🏮<small>you</small></div>
    </div>
    <div class="legend">${Object.values(NODE_META).map((m) => `<span>${m.icon} ${m.label}</span>`).join('')}
      <span class="dim">Glowing rooms are reachable — click one.</span></div>
  </section>`;
}

function rewardScreen(state) {
  const r = state.reward;
  const spoils = [`🪙 +${r.gold} gold`,
    r.relic ? `${RELICS[r.relic].icon} Relic: ${RELICS[r.relic].name}` : '',
    r.potion ? `${POTIONS[r.potion].icon} Potion: ${POTIONS[r.potion].name}` : ''].filter(Boolean).join(' &nbsp;·&nbsp; ');
  return `${topBar(state)}
  <section class="screen center-screen">
    <h1 class="screen-title">🏆 ${r.nodeType === 'elite' ? 'Elite Defeated!' : 'Victory!'}</h1>
    <p class="screen-sub">Spoils: ${spoils}</p>
    <h2 class="draft-title">Choose 1 card to add to your deck</h2>
    <div class="draft-row">${r.cards.map((c) => cardHtml(c, { action: 'reward-card', big: true })).join('')}</div>
    <button class="btn" data-action="reward-skip">Skip — keep the deck lean</button>
  </section>`;
}

function shopScreen(state) {
  const s = state.shop, p = state.player;
  const cards = s.cards.map((item, i) => item.sold
    ? '<div class="sold-slot">SOLD</div>'
    : `<div class="shop-item">${cardHtml(item.card, { big: true })}
       <button class="btn price" data-action="buy-card" data-index="${i}" ${p.gold < item.price ? 'disabled' : ''}>🪙 ${item.price}</button></div>`).join('');
  return `${topBar(state)}
  <section class="screen center-screen">
    <h1 class="screen-title">🛒 The Pedlar of the Landing</h1>
    <p class="screen-sub">${esc(state.message || '“Cards, potions, relics — everything must glow.”')} You have 🪙 ${p.gold}.</p>
    ${s.removing ? `<h2 class="draft-title">Choose a card to burn away (🪙 ${s.removePrice})</h2>
      <div class="deck-grid shop-deck">${p.deck.map((c) => cardHtml(c, { small: true, action: 'remove-card' })).join('')}</div>
      <button class="btn" data-action="cancel-remove">Cancel</button>`
    : `<div class="draft-row">${cards}</div>
    <div class="shop-row">
      <div class="shop-box">${POTIONS[s.potion.id].icon} <b>${POTIONS[s.potion.id].name}</b><small>${POTIONS[s.potion.id].text}</small>
        <button class="btn price" data-action="buy-potion" ${s.potion.sold || p.gold < s.potion.price ? 'disabled' : ''}>${s.potion.sold ? 'SOLD' : `🪙 ${s.potion.price}`}</button></div>
      <div class="shop-box">${s.relic.id ? `${RELICS[s.relic.id].icon} <b>${RELICS[s.relic.id].name}</b><small>${RELICS[s.relic.id].text}</small>` : 'No relic left'}
        <button class="btn price" data-action="buy-relic" ${!s.relic.id || s.relic.sold || p.gold < s.relic.price ? 'disabled' : ''}>${s.relic.sold ? 'SOLD' : `🪙 ${s.relic.price}`}</button></div>
      <div class="shop-box">🔥 <b>Card Removal</b><small>Burn one card from your deck forever.</small>
        <button class="btn price" data-action="start-remove" ${s.removed || p.gold < s.removePrice ? 'disabled' : ''}>${s.removed ? 'DONE' : `🪙 ${s.removePrice}`}</button></div>
    </div>
    <button class="btn primary big-btn" data-action="leave">Leave shop → map</button>`}
  </section>`;
}

function restScreen(state) {
  const p = state.player;
  if (state.restMode === 'upgrade') {
    return `${topBar(state)}<section class="screen center-screen">
      <h1 class="screen-title">🔨 Reforge a Card</h1>
      <p class="screen-sub">Choose one card to upgrade forever (+ numbers, same cost).</p>
      <div class="deck-grid shop-deck">${p.deck.map((c) =>
        cardHtml(c, { small: true, action: c.up ? null : 'upgrade-card', disabled: c.up })).join('')}</div>
      <button class="btn" data-action="rest-back">Back</button></section>`;
  }
  return `${topBar(state)}<section class="screen center-screen">
    <h1 class="screen-title">🛏️ A Quiet Landing</h1>
    <p class="screen-sub">A brazier, a bench, a moment of safety. HP ${p.hp}/${p.maxHp}.</p>
    <div class="choice-row">
      <button class="choice-card" data-action="rest-heal"><span class="choice-icon">❤️</span><b>Rest</b>
        <small>Heal ${Math.round(p.maxHp * 0.3)} HP (30% of max)</small></button>
      <button class="choice-card" data-action="rest-upgrade"><span class="choice-icon">🔨</span><b>Reforge</b>
        <small>Upgrade one card in your deck forever</small></button>
    </div></section>`;
}

function eventScreen(state) {
  const ev = state.event;
  return `${topBar(state)}<section class="screen center-screen">
    <div class="event-panel">
      <h1 class="screen-title">${esc(ev.title)}</h1>
      <p class="event-text">${esc(ev.text)}</p>
      ${ev.result ? `<p class="event-result">${esc(ev.result)}</p>
        <button class="btn primary big-btn" data-action="leave">Climb on → map</button>`
      : `<div class="event-choices">${ev.choices.map((ch, i) =>
        `<button class="btn choice-btn" data-action="event-choice" data-index="${i}">${esc(ch.label)}</button>`).join('')}</div>`}
    </div></section>`;
}

function titleScreen(state) {
  return `<section class="screen title-screen">
    <div class="title-keeper">${keeperArt()}</div>
    <h1 class="game-title">EMBERFALL<br>RELIQUARY</h1>
    <p class="tagline">A roguelike deckbuilder. Carry the last lantern up a burning tower,
      draft a deck from the ashes, and silence the Bellmother on floor 8.</p>
    <div class="howto">
      <span>🂠 <b>Draft</b> 1 of 3 cards after every fight</span>
      <span>⚡ <b>3 Energy</b> a turn — combine attacks, Block &amp; Burn</span>
      <span>⚔️ <b>Read intents</b> above enemies before you commit</span>
      <span>🗼 <b>Choose your route</b>: elites, shops, rests, events</span>
    </div>
    <button class="btn primary huge-btn" data-action="start">🏮 Begin the Climb</button>
    <p class="dim">Mouse + keyboard (1–0 play cards, ←/→ pick a target, Enter confirms, E ends turn) · Seed ${state.seed} · every run differs</p>
  </section>`;
}

function endScreen(state, won) {
  const s = state.stats;
  return `${topBar(state)}<section class="screen center-screen end-screen">
    <div class="end-icon">${won ? '🔔' : '🕯️'}</div>
    <h1 class="screen-title">${won ? 'The Bell Falls Silent!' : 'The Lantern Goes Out'}</h1>
    <p class="screen-sub">${won
      ? 'The Bellmother cracks, the tower exhales, and dawn finds the keeper still climbing.'
      : `Your light died on floor ${state.floor}. The tower keeps your deck — draft differently next time.`}</p>
    <div class="end-stats">
      <span>🏠 Rooms <b>${s.rooms}</b></span><span>💀 Kills <b>${s.kills}</b></span>
      <span>🂠 Cards played <b>${s.cardsPlayed}</b></span><span>🃏 Deck <b>${state.player.deck.length}</b></span>
      <span>🪙 Gold <b>${state.player.gold}</b></span><span>❤️ HP <b>${state.player.hp}/${state.player.maxHp}</b></span>
    </div>
    <button class="btn primary huge-btn" data-action="restart">🏮 New Run (new seed)</button>
  </section>`;
}

export function render(state) {
  let html;
  switch (state.screen) {
    case 'title': html = titleScreen(state); break;
    case 'map': html = mapScreen(state); break;
    case 'combat': html = combatScreen(state); break;
    case 'reward': html = rewardScreen(state); break;
    case 'shop': html = shopScreen(state); break;
    case 'rest': html = restScreen(state); break;
    case 'event': html = eventScreen(state); break;
    case 'victory': html = endScreen(state, true); break;
    case 'defeat': html = endScreen(state, false); break;
    default: html = titleScreen(state);
  }
  return html + deckOverlay(state);
}
