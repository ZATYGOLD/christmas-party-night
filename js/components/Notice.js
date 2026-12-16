import { h } from '../core/dom.js';

export function Notice({ tone = 'error', message }) {
  return h('p', { class: `notice notice--${tone}`, role: tone === 'error' ? 'alert' : 'status' }, message);
}
