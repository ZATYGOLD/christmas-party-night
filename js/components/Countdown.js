import { h, cx } from '../core/dom.js';
import { secondsLeft, serverNow } from '../core/clock.js';

const URGENT_SECONDS = 5;

export function Countdown({ endsAt, duration }) {
  const value = h('span', { class: 'countdown__value' });
  const fill = h('span', { class: 'countdown__fill' });
  const el = h('div', { class: 'countdown' }, h('div', { class: 'countdown__bar' }, fill), value);

  const tick = () => {
    const seconds = secondsLeft(endsAt);
    const remaining = Math.max(0, endsAt - serverNow()) / (duration * 1000);
    value.textContent = `${seconds}s`;
    fill.style.width = `${Math.min(100, remaining * 100)}%`;
    el.className = cx('countdown', seconds <= URGENT_SECONDS && 'is-urgent');
  };

  let wasConnected = false;
  const timer = setInterval(() => {
    if (el.isConnected) wasConnected = true;
    else if (wasConnected) return clearInterval(timer);
    tick();
  }, 250);
  tick();

  return el;
}
