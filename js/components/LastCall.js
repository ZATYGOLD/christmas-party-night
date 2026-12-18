import { h } from '../core/dom.js';
import { Countdown } from './Countdown.js';

export const LAST_CALL_SECONDS = 30;

// A shared time limit so one distracted player can't stall the game.
export function LastCall({ endsAt, label = 'Last call' }) {
  return h('section', { class: 'last-call' },
    h('span', { class: 'last-call__label' }, '⏱ ', label),
    Countdown({ endsAt, duration: LAST_CALL_SECONDS }),
  );
}
