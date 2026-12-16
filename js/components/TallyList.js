import { h, cx } from '../core/dom.js';

export function TallyList({ rows }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return h('ul', { class: 'tally' }, rows.map((row) =>
    h('li', { class: cx('tally__row', row.highlight && 'is-highlight') },
      h('span', { class: 'tally__label' }, row.avatar, ' ', row.name),
      h('span', { class: 'tally__bar' }, h('span', { style: `width: ${(row.count / max) * 100}%` })),
      h('span', { class: 'tally__count' }, row.count),
    ),
  ));
}
