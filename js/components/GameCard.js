import { h } from '../core/dom.js';
import { MODES } from '../games/registry.js';

export function GameCard({ game, onSelect }) {
  const props = onSelect ? { type: 'button', onclick: () => onSelect(game) } : {};
  return h(onSelect ? 'button' : 'div', { class: 'game-card', ...props },
    h('span', { class: 'game-card__emoji' }, game.emoji),
    h('span', { class: 'game-card__title' }, game.title),
    h('span', { class: 'game-card__tagline' }, game.tagline),
    h('span', { class: `badge game-card__mode game-card__mode--${game.mode}` }, MODES[game.mode]),
  );
}
