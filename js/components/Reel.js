import { h } from '../core/dom.js';

const FIRST_DELAY = 60;
const SLOWDOWN = 1.12;

// Cycles through player avatars, slowing down until it lands on resultId.
export function Reel({ players, resultId, duration = 2600, animate = true }) {
  const avatar = h('span', { class: 'reel__avatar' });
  const name = h('span', { class: 'reel__name' });
  const el = h('div', { class: 'reel' }, avatar, name);
  const result = players.find((player) => player.id === resultId);

  const show = (player) => {
    avatar.textContent = player.avatar;
    name.textContent = player.name;
  };
  const land = () => {
    if (result) show(result);
    el.classList.add('is-landed');
  };

  if (!animate || players.length < 2 || !result) {
    land();
    return el;
  }

  let index = Math.floor(Math.random() * players.length);
  let delay = FIRST_DELAY;
  let elapsed = 0;
  const step = () => {
    if (elapsed >= duration) return land();
    show(players[index % players.length]);
    index += 1;
    elapsed += delay;
    delay *= SLOWDOWN;
    setTimeout(step, delay);
  };
  step();
  return el;
}
