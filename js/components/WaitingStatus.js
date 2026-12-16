import { h } from '../core/dom.js';

export function WaitingStatus({ done, total, verb }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return h('div', { class: 'waiting' },
    h('div', { class: 'waiting__bar' }, h('span', { style: `width: ${percent}%` })),
    h('p', { class: 'muted small' }, `${done} of ${total} ${verb}`),
  );
}
