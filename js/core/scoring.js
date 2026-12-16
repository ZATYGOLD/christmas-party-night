export const award = (playerId, points, note) => ({ playerId, points, note });

export const penalize = (playerId, amount, note) => ({ playerId, penalty: amount, note });

export function scoreDeltas(entries, drinkingMode) {
  const deltas = {};
  for (const { playerId, points = 0, penalty = 0 } of entries) {
    const delta = points - (drinkingMode ? 0 : penalty);
    if (delta) deltas[playerId] = (deltas[playerId] ?? 0) + delta;
  }
  return deltas;
}

export function groupEntries(entries = []) {
  const groups = new Map();
  for (const { playerId, points = 0, penalty = 0, note } of entries) {
    const group = groups.get(playerId) ?? { playerId, points: 0, penalty: 0, notes: [] };
    group.points += points;
    group.penalty += penalty;
    if (note && !group.notes.includes(note)) group.notes.push(note);
    groups.set(playerId, group);
  }
  return [...groups.values()];
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

export const formatPoints = (points = 0) => plural(points, 'pt');

export const pointsLabel = (points) => `+${plural(points, 'pt')}`;

export const penaltyLabel = (amount, drinkingMode) =>
  drinkingMode ? `🍺 Drink ${amount}` : `−${plural(amount, 'pt')}`;
