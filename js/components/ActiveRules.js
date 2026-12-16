import { h } from '../core/dom.js';
import { showToast } from './Toast.js';

export function ActiveRules({ rules }) {
  const list = Object.values(rules ?? {});
  if (!list.length) return null;
  return h('div', { class: 'active-rules' },
    h('span', { class: 'eyebrow' }, '📜 Rules'),
    list.map((rule) => h('button', {
      type: 'button',
      class: 'rule-chip',
      onclick: () => showToast(rule.text, { duration: 5000 }),
    }, rule.title)),
  );
}
