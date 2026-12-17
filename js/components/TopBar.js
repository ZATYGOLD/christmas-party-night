import { h } from '../core/dom.js';
import { SoundSwitch } from './SoundSwitch.js';

// The strip at the top of every phone screen: room code, prompts and sound.
export function TopBar({ code, onPrompts }) {
  return h('div', { class: 'top-bar' },
    h('span', { class: 'top-bar__room' }, 'Room ', h('strong', {}, code)),
    h('div', { class: 'top-bar__tools' },
      onPrompts && h('button', { type: 'button', class: 'top-bar__button', onclick: onPrompts }, '✍️ Prompts'),
      SoundSwitch(),
    ),
  );
}
