import { h } from '../core/dom.js';
import { groupEntries, penaltyLabel, pointsLabel } from '../core/scoring.js';

export function OutcomeList({ outcome, ctx, title = 'Results' }) {
  const groups = groupEntries(outcome?.entries).filter((group) => ctx.player(group.playerId));
  if (!groups.length) return null;

  return h('section', { class: 'card stack outcome' },
    h('h2', { class: 'card__title' }, title),
    h('ul', { class: 'outcome__list' }, groups.map((group) => {
      const player = ctx.player(group.playerId);
      return h('li', { class: 'outcome__row' },
        h('span', { class: 'outcome__avatar' }, player.avatar),
        h('span', { class: 'outcome__who' },
          h('span', { class: 'outcome__name' }, player.name),
          h('span', { class: 'muted small' }, group.notes.join(' · ')),
        ),
        h('span', { class: 'outcome__badges' },
          group.points > 0 && h('span', { class: 'badge badge--gold' }, pointsLabel(group.points)),
          group.penalty > 0 && h('span', { class: 'badge badge--red' }, penaltyLabel(group.penalty, outcome.drinkingMode)),
        ),
      );
    })),
  );
}
