import { h } from '../core/dom.js';
import { sound } from '../core/sound.js';
import { showToast } from './Toast.js';

// A labelled on/off switch: the knob position and colour show the current state.
export function SoundSwitch() {
  const button = h('button', { type: 'button', class: 'sound-switch', role: 'switch' },
    h('span', { class: 'sound-switch__label' }, 'Sound'),
    h('span', { class: 'sound-switch__track', 'aria-hidden': 'true' }, h('span', { class: 'sound-switch__knob' })),
  );

  const sync = () => {
    button.setAttribute('aria-checked', String(sound.enabled));
  };

  button.addEventListener('click', () => {
    sound.setEnabled(!sound.enabled);
    sync();
    showToast(sound.enabled ? '🔔 Sound on for this device' : '🔕 Sound off for this device');
  });
  sync();
  return button;
}
