import { h } from '../core/dom.js';
import { sound } from '../core/sound.js';

const SHOW_MS = 3500;

// "🎅 Holly has arrived!" across the top of the TV.
export function announceArrival(player) {
  let stack = document.querySelector('.arrivals');
  if (!stack) {
    stack = h('div', { class: 'arrivals', 'aria-live': 'polite' });
    document.body.append(stack);
  }
  const banner = h('p', { class: 'arrival' },
    h('span', { class: 'arrival__avatar' }, player.avatar),
    h('span', {}, h('strong', {}, player.name), ' has arrived!'));
  stack.append(banner);
  sound.play('jingle');
  setTimeout(() => banner.classList.add('is-leaving'), SHOW_MS - 400);
  setTimeout(() => banner.remove(), SHOW_MS);
}
