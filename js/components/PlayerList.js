import { h, cx } from '../core/dom.js';
import { formatPoints } from '../core/scoring.js';

export function PlayerList({ players, hostId, meId, onRemove }) {
  return h('ul', { class: 'player-list' }, players.map((player) => {
    const isMe = player.id === meId;
    return h('li', { class: cx('player', !player.online && 'is-offline') },
      h('span', { class: 'player__avatar' }, player.avatar),
      h('span', { class: 'player__name' }, player.name, isMe && h('span', { class: 'player__you' }, ' (you)')),
      player.id === hostId && h('span', { class: 'badge badge--gold' }, '👑 Host'),
      player.phoneFree && h('span', { class: 'badge', title: 'Plays without a phone' }, '📵'),
      h('span', { class: 'badge' }, formatPoints(player.score)),
      !player.phoneFree && h('span', { class: 'status-dot', title: player.online ? 'Online' : 'Offline' }),
      onRemove && !isMe && h('button', {
        type: 'button',
        class: 'player__remove',
        'aria-label': `Remove ${player.name}`,
        onclick: () => onRemove(player),
      }, '✕'),
    );
  }));
}
