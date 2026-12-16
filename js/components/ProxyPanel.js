import { h } from '../core/dom.js';

// rows: [{ player, control, status }] for players without phones, shown on the host's phone.
export function ProxyPanel({ rows, hint = 'Ask them out loud, then tap for them.' }) {
  const visible = rows.filter((row) => row.control || row.status);
  if (!visible.length) return null;
  return h('section', { class: 'card stack proxy-panel' },
    h('h2', { class: 'card__title' }, '📵 Players without phones'),
    h('p', { class: 'muted small' }, hint),
    visible.map(({ player, control, status }) =>
      h('div', { class: 'proxy-row' },
        h('p', { class: 'proxy-row__name' }, player.avatar, ' ', player.name, status && h('span', { class: 'muted small' }, ` · ${status}`)),
        control,
      ),
    ),
  );
}
