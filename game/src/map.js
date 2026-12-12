// map.js — the branching tower map: 7 floors of choices, then the boss.
// Nodes are columns (floors) left→right; edges link each node to the next floor.
export const NODE_META = {
  battle: { icon: '⚔️', label: 'Battle', color: '#e4572e' },
  elite: { icon: '👹', label: 'Elite', color: '#c62f5d' },
  rest: { icon: '🛏️', label: 'Rest', color: '#2ea36b' },
  shop: { icon: '🛒', label: 'Shop', color: '#d9a521' },
  event: { icon: '❓', label: 'Event', color: '#7b5cd6' },
  treasure: { icon: '💎', label: 'Treasure', color: '#25a7c9' },
  boss: { icon: '🔔', label: 'BOSS', color: '#e02b2b' },
};
export const FLOORS = 8; // 7 choice floors + boss

export function generateMap(rng) {
  const columns = [];
  for (let floor = 0; floor < FLOORS - 1; floor++) {
    const count = floor === 0 ? 3 : rng.int(3, 4);
    const col = [];
    for (let row = 0; row < count; row++) {
      col.push({ id: `${floor}-${row}`, floor, row, type: nodeType(rng, floor), next: [], visited: false });
    }
    columns.push(col);
  }
  columns.push([{ id: '7-0', floor: 7, row: 0, type: 'boss', next: [], visited: false }]);
  // Guarantee one rest and one shop in the back half so routes can plan around them.
  ensureType(columns, rng, 'rest', 3, 6);
  ensureType(columns, rng, 'shop', 2, 5);
  ensureType(columns, rng, 'elite', 3, 6);
  // Wire edges: each node links to the 1–2 nearest nodes on the next floor,
  // and every next-floor node gets at least one incoming edge.
  for (let floor = 0; floor < FLOORS - 1; floor++) {
    const cur = columns[floor], nxt = columns[floor + 1];
    const y = (n, col) => (col.length === 1 ? 0.5 : n.row / (col.length - 1));
    for (const node of cur) {
      const sorted = [...nxt].sort((a, b) => Math.abs(y(a, nxt) - y(node, cur)) - Math.abs(y(b, nxt) - y(node, cur)));
      node.next.push(sorted[0].id);
      if (sorted[1] && rng.chance(0.55)) node.next.push(sorted[1].id);
    }
    for (const target of nxt) {
      if (!cur.some((n) => n.next.includes(target.id))) {
        const nearest = [...cur].sort((a, b) => Math.abs(y(a, cur) - y(target, nxt)) - Math.abs(y(b, cur) - y(target, nxt)))[0];
        nearest.next.push(target.id);
      }
    }
  }
  return columns;
}

function nodeType(rng, floor) {
  if (floor === 0) return 'battle';
  const roll = rng.next();
  if (floor >= 3 && roll < 0.14) return 'elite';
  if (roll < 0.52) return 'battle';
  if (roll < 0.66) return 'event';
  if (roll < 0.78) return 'rest';
  if (roll < 0.90) return 'shop';
  return 'treasure';
}
function ensureType(columns, rng, type, lo, hi) {
  for (let f = lo; f <= hi; f++) if (columns[f].some((n) => n.type === type)) return;
  const floor = rng.int(lo, hi);
  rng.pick(columns[floor]).type = type;
}

export function nodeById(map, id) {
  for (const col of map) for (const n of col) if (n.id === id) return n;
  return null;
}
// Which nodes may the player enter next, given where they stand (null = tower base)?
export function reachableNodes(map, currentId) {
  if (!currentId) return map[0];
  const cur = nodeById(map, currentId);
  if (!cur) return [];
  return cur.next.map((id) => nodeById(map, id)).filter(Boolean);
}
