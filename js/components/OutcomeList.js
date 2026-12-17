import { h, cx } from '../core/dom.js';
import { groupEntries, sipsLabel } from '../core/outcomes.js';

export function OutcomeList({ outcome, ctx, title = 'Who drinks?' }) {
  const groups = groupEntries(outcome?.entries).filter((group) => ctx.player(group.playerId));
  if (!groups.length) return null;

  return h('section', { class: 'card stack outcome' },
    h('h2', { class: 'card__title' }, title),
    h('ul', { class: 'outcome__list' }, groups.map((group) => {
      const player = ctx.player(group.playerId);
      return h('li', { class: cx('outcome__row', group.penalty > 0 ? 'is-drinking' : 'is-cheering') },
        h('span', { class: 'outcome__avatar' }, player.avatar),
        h('span', { class: 'outcome__who' },
          h('span', { class: 'outcome__name' }, player.name),
          h('span', { class: 'muted small' }, group.notes.join(' · ')),
        ),
        h('span', { class: cx('badge', group.penalty > 0 ? 'badge--red' : 'badge--gold') },
          group.penalty > 0 ? sipsLabel(group.penalty) : '🎉'),
      );
    })),
  );
}
