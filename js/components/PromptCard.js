import { h, cx } from '../core/dom.js';

export function PromptCard({ eyebrow, text, detail, size = 'normal' }) {
  return h('section', { class: cx('card', 'prompt-card', `prompt-card--${size}`) },
    eyebrow && h('p', { class: 'eyebrow' }, eyebrow),
    h('p', { class: 'prompt-card__text' }, text),
    detail && h('p', { class: 'muted small' }, detail),
  );
}
