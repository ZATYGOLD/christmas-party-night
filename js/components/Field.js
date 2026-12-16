import { h } from '../core/dom.js';

export function Field({ label, control, as = 'label' }) {
  return h(as, { class: 'field' }, h('span', { class: 'field__label' }, label), control);
}
