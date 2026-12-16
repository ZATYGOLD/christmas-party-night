export function countVotes(votes) {
  const counts = {};
  for (const target of Object.values(votes ?? {})) counts[target] = (counts[target] ?? 0) + 1;
  return counts;
}

export function topVoted(counts) {
  const max = Math.max(0, ...Object.values(counts));
  return {
    max,
    ids: max > 0 ? Object.keys(counts).filter((id) => counts[id] === max) : [],
  };
}

export const tallyRows = (ctx, counts, highlightIds = []) =>
  ctx.players
    .map((player) => ({
      avatar: player.avatar,
      name: player.name,
      count: counts[player.id] ?? 0,
      highlight: highlightIds.includes(player.id),
    }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count);
