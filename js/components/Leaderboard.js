import { h, cx } from '../core/dom.js';

export function Leaderboard({ players, meId, showAwards = false, compact = false }) {
  const ranked = [...players].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const last = ranked.length - 1;

  return h('ol', { class: cx('leaderboard', compact && 'leaderboard--compact') }, ranked.map((player, index) => {
    const award = showAwards && (index === 0 ? '👑 Head Elf' : index === last && last > 0 ? '🪨 Lump of Coal' : null);
    return h('li', { class: cx('leaderboard__row', index === 0 && 'is-first', player.id === meId && 'is-me') },
      h('span', { class: 'leaderboard__rank' }, index + 1),
      h('span', { class: 'leaderboard__avatar' }, player.avatar),
      h('span', { class: 'leaderboard__name' }, player.name, award && h('span', { class: 'leaderboard__award' }, award)),
      h('span', { class: 'leaderboard__score' }, player.score ?? 0),
    );
  }));
}
