import { h } from '../core/dom.js';

export function Toggle({ label, description, checked = false, onChange }) {
  return h('label', { class: 'toggle' },
    h('span', { class: 'toggle__text' },
      h('span', { class: 'toggle__label' }, label),
      description && h('span', { class: 'toggle__description' }, description),
    ),
    h('input', {
      type: 'checkbox',
      class: 'toggle__input',
      checked,
      onchange: (event) => onChange(event.target.checked),
    }),
    h('span', { class: 'toggle__track', 'aria-hidden': 'true' }),
  );
}
