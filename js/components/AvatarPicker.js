import { h, cx } from '../core/dom.js';

export function AvatarPicker({ avatars, selected, onSelect }) {
  const el = h('div', { class: 'avatar-picker', role: 'radiogroup', 'aria-label': 'Pick your avatar' });

  const select = (option, avatar) => {
    el.querySelectorAll('.avatar-option').forEach((other) => {
      other.classList.toggle('is-selected', other === option);
      other.setAttribute('aria-checked', String(other === option));
    });
    onSelect(avatar);
  };

  for (const avatar of avatars) {
    const isSelected = avatar === selected;
    const option = h('button', {
      type: 'button',
      class: cx('avatar-option', isSelected && 'is-selected'),
      role: 'radio',
      'aria-checked': String(isSelected),
      'aria-label': avatar,
      onclick: () => select(option, avatar),
    }, avatar);
    el.append(option);
  }

  return el;
}
