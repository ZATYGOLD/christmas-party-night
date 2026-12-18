import { h, cx } from '../core/dom.js';
import { sound } from '../core/sound.js';

export const RECAP_MS = 3400;
const FADE_MS = 400;

// A full-screen "instant replay" card on the TV that clears itself.
export function showRecap({ title, body }) {
  const el = h('div', { class: 'recap', role: 'status' },
    h('div', { class: 'recap__card' },
      h('p', { class: 'recap__tag' }, '📺 Instant replay'),
      h('h2', { class: 'recap__title' }, title),
      body,
    ),
  );
  document.body.append(el);
  sound.play('whoosh');
  setTimeout(() => el.classList.add('is-leaving'), RECAP_MS - FADE_MS);
  setTimeout(() => el.remove(), RECAP_MS);
}

// Vote bars that fill up one after another.
export function RecapBars({ rows }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return h('ul', { class: 'recap-bars' }, rows.map((row, index) =>
    h('li', { class: cx('recap-bars__row', row.highlight && 'is-highlight'), style: `--delay: ${index * 250}ms; --fill: ${(row.count / max) * 100}%` },
      h('span', { class: 'recap-bars__who' }, row.avatar, ' ', row.name),
      h('span', { class: 'recap-bars__bar' }, h('span', {})),
      h('span', { class: 'recap-bars__count' }, row.count),
    )));
}

// A big name with a stamp that lands on it.
export function RecapSpotlight({ avatar, name, stamp, detail }) {
  return h('div', { class: 'recap-spotlight' },
    h('span', { class: 'recap-spotlight__avatar' }, avatar),
    h('span', { class: 'recap-spotlight__name' }, name),
    stamp && h('span', { class: 'recap-spotlight__stamp' }, stamp),
    detail && h('p', { class: 'recap-spotlight__detail' }, detail),
  );
}
