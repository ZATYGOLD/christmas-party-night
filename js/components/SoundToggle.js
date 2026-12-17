import { h } from '../core/dom.js';
import { sound } from '../core/sound.js';

const label = () => (sound.enabled ? '🔊 Sound on' : '🔇 Sound off');

export function SoundToggle() {
  const button = h('button', { type: 'button', class: 'btn btn--ghost btn--small sound-toggle' }, label());
  button.addEventListener('click', () => {
    sound.setEnabled(!sound.enabled);
    button.textContent = label();
  });
  return button;
}
