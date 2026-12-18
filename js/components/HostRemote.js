import { h, cx } from '../core/dom.js';

// The host's remote: the Next button always sits in the same spot at the bottom of the screen.
// next: { label, onClick } or null while the game is waiting on players.
export function HostRemote({ next = null, waiting = 'Waiting for players…', extras = [] } = {}) {
  const button = h('button', {
    type: 'button',
    class: cx('host-remote__next', !next && 'is-waiting'),
    disabled: !next,
  },
  h('span', { class: 'host-remote__hint' }, next ? 'Next' : 'Waiting'),
  h('span', { class: 'host-remote__label' }, next ? next.label : waiting));
  if (next) {
    button.addEventListener('click', () => {
      button.disabled = true;
      next.onClick();
    });
  }

  return h('nav', { class: 'host-remote', 'aria-label': 'Host controls' },
    extras.filter(Boolean).map(({ label, onClick, pressed }) => h('button', {
      type: 'button',
      class: cx('host-remote__extra', pressed && 'is-on'),
      'aria-pressed': pressed === undefined ? null : String(pressed),
      onclick: onClick,
    }, label)),
    button,
  );
}
