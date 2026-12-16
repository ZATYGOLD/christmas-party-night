import { h, cx } from '../core/dom.js';

// Big-screen grid showing who has voted or answered.
export function PlayerStatus({ players, doneIds, label }) {
  const done = new Set(doneIds);
  return h('section', { class: 'player-status' },
    label && h('p', { class: 'eyebrow' }, label),
    h('ul', { class: 'player-status__grid' }, players.map((player) =>
      h('li', { class: cx('player-status__item', done.has(player.id) && 'is-done') },
        h('span', { class: 'player-status__avatar' }, player.avatar),
        h('span', { class: 'player-status__name' }, player.name),
        h('span', { class: 'player-status__check' }, done.has(player.id) ? '✅' : '⏳'),
      ),
    )),
  );
}
