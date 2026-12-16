import { h, cx } from '../core/dom.js';

export function Button({ label, variant = 'primary', size, type = 'button', disabled = false, onClick }) {
  return h(
    'button',
    { class: cx('btn', `btn--${variant}`, size && `btn--${size}`), type, disabled, onclick: onClick },
    label,
  );
}
