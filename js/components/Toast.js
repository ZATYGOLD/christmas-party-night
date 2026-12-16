import { h } from '../core/dom.js';

const EXIT_DURATION = 200;

export function showToast(message, { duration = 2600 } = {}) {
  const el = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('is-visible'));
  setTimeout(() => {
    el.classList.remove('is-visible');
    setTimeout(() => el.remove(), EXIT_DURATION);
  }, duration);
}
