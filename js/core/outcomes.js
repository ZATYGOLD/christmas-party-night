export const penalize = (playerId, amount, note) => ({ playerId, penalty: amount, note });

export const cheer = (playerId, note) => ({ playerId, note });

export function groupEntries(entries = []) {
  const groups = new Map();
  for (const { playerId, penalty = 0, note } of entries) {
    const group = groups.get(playerId) ?? { playerId, penalty: 0, notes: [] };
    group.penalty += penalty;
    if (note && !group.notes.includes(note)) group.notes.push(note);
    groups.set(playerId, group);
  }
  return [...groups.values()].sort((a, b) => b.penalty - a.penalty);
}

export const sipsLabel = (amount) => `🍺 Drink ${amount}`;
