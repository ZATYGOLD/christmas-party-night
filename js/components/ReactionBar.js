import { h } from '../core/dom.js';
import { REACTIONS } from '../config/constants.js';

const COOLDOWN_MS = 600;

// A row of emoji anyone can tap during a game; they float up on every screen.
export function ReactionBar({ onReact }) {
  let lastAt = 0;
  return h('nav', { class: 'reaction-bar', 'aria-label': 'Send a reaction' }, REACTIONS.map((emoji) => {
    const button = h('button', { type: 'button', class: 'reaction-bar__button', 'aria-label': `React ${emoji}` }, emoji);
    button.addEventListener('click', () => {
      const now = Date.now();
      if (now - lastAt < COOLDOWN_MS) return;
      lastAt = now;
      button.classList.remove('is-sent');
      void button.offsetWidth;
      button.classList.add('is-sent');
      onReact(emoji);
    });
    return button;
  }));
}
