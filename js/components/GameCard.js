import { h, cx } from '../core/dom.js';

export function GameCard({ game, onSelect }) {
  const props = onSelect ? { type: 'button', onclick: () => onSelect(game) } : {};
  return h(onSelect ? 'button' : 'div', { class: cx('game-card', !game.ready && 'is-soon'), ...props },
    h('span', { class: 'game-card__emoji' }, game.emoji),
    h('span', { class: 'game-card__title' }, game.title),
    h('span', { class: 'game-card__tagline' }, game.tagline),
    !game.ready && h('span', { class: 'badge' }, 'Soon'),
    game.ready && game.Game?.minPlayers > 1 && h('span', { class: 'badge' }, `${game.Game.minPlayers}+`),
  );
}
