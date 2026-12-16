import { h } from '../core/dom.js';

export function SecretCard({ content, hint = 'Tap to reveal. Keep it hidden!' }) {
  const back = h('div', { class: 'secret-card__back' }, content);
  const front = h('div', { class: 'secret-card__front' }, h('span', { class: 'secret-card__icon' }, '🎁'), h('span', {}, hint));
  const el = h('button', { type: 'button', class: 'secret-card', 'aria-pressed': 'false' }, front, back);
  el.addEventListener('click', () => {
    const isOpen = el.classList.toggle('is-open');
    el.setAttribute('aria-pressed', String(isOpen));
  });
  return el;
}
