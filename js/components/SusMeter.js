import { h, cx } from '../core/dom.js';

const LEVELS = [
  { upTo: 0, emoji: '😇' },
  { upTo: 0.34, emoji: '🤨' },
  { upTo: 0.67, emoji: '😬' },
  { upTo: 1, emoji: '🚨' },
];
const levelFor = (share) => LEVELS.find((level) => share <= level.upTo) ?? LEVELS.at(-1);

// Live, anonymous bars of who everyone suspects. Call update(counts) as suspicions change.
export function SusMeter({ players }) {
  const rows = new Map(players.map((player) => {
    const fill = h('span', { class: 'sus-meter__fill' });
    const level = h('span', { class: 'sus-meter__level' });
    const row = h('li', { class: 'sus-meter__row' },
      h('span', { class: 'sus-meter__who' }, player.avatar, ' ', player.name),
      h('span', { class: 'sus-meter__bar' }, fill),
      level);
    return [player.id, { row, fill, level }];
  }));
  const total = h('p', { class: 'sus-meter__total' });
  const el = h('section', { class: 'sus-meter' },
    h('h2', { class: 'sus-meter__title' }, '🤔 Sus meter'),
    h('ul', { class: 'sus-meter__list' }, [...rows.values()].map(({ row }) => row)),
    total);

  const update = (counts = {}) => {
    const votes = Object.values(counts).reduce((sum, count) => sum + count, 0);
    const top = Math.max(0, ...Object.values(counts));
    for (const [id, { row, fill, level }] of rows) {
      const share = votes ? (counts[id] ?? 0) / votes : 0;
      fill.style.width = `${share * 100}%`;
      level.textContent = levelFor(share).emoji;
      row.className = cx('sus-meter__row', top > 0 && counts[id] === top && 'is-top', share > 0.67 && 'is-alarm');
    }
    total.textContent = votes ? `${votes} secret suspicion${votes === 1 ? '' : 's'}` : 'Nobody suspects anyone… yet';
  };
  update();
  return { el, update };
}
