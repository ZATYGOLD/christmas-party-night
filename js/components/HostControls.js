import { h } from '../core/dom.js';
import { Button } from './Button.js';

export function HostControls({ actions }) {
  const visible = actions.filter(Boolean);
  if (!visible.length) return null;
  return h('section', { class: 'host-controls' },
    h('p', { class: 'eyebrow' }, '👑 Host controls'),
    visible.map(({ label, variant = 'primary', onClick }) => Button({ label, variant, onClick })),
  );
}
