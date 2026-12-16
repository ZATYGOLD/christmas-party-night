import { h, cx } from '../core/dom.js';

export function Card({ title, action, className, as = 'section', ...props }, ...children) {
  const header = (title || action) && h('div', { class: 'card__header' },
    title && h('h2', { class: 'card__title' }, title),
    action,
  );
  return h(as, { class: cx('card', 'stack', className), ...props }, header, children);
}
