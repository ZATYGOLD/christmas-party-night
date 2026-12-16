import { h } from '../core/dom.js';

export function PlayerOrder({ players }) {
  return h('ol', { class: 'player-order' }, players.map((player) =>
    h('li', { class: 'player-order__item' },
      h('span', { class: 'player-order__avatar' }, player.avatar),
      h('span', {}, player.name),
    ),
  ));
}
