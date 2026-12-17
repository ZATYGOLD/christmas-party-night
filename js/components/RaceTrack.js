import { h, cx } from '../core/dom.js';
import { serverNow } from '../core/clock.js';
import { sound } from '../core/sound.js';

const FRAME_MS = 100;

// Replays a race that was decided up front, so every screen shows the same race in sync.
// runners: [{ id, emoji, name, color }]; events: [{ runner, delta, text }] applied one per stepMs after startAt.
export function RaceTrack({ runners, events, startAt, stepMs, length }) {
  const tokens = new Map();
  const lanes = runners.map((runner) => {
    const token = h('span', { class: 'race__runner' }, runner.emoji);
    tokens.set(runner.id, token);
    return h('div', { class: 'race__lane', style: `--lane: ${runner.color}` },
      h('span', { class: 'race__name' }, runner.name),
      h('div', { class: 'race__track' }, token, h('span', { class: 'race__finish', 'aria-hidden': 'true' })),
    );
  });
  const banner = h('p', { class: 'race__banner', 'aria-live': 'polite' });
  const el = h('section', { class: 'race' }, banner, h('div', { class: 'race__lanes' }, lanes));

  let shownStep = -1;
  let shownCountdown = null;

  const render = () => {
    const elapsed = serverNow() - startAt;
    if (elapsed < 0) {
      const count = Math.ceil(-elapsed / 1000);
      if (count !== shownCountdown) {
        shownCountdown = count;
        banner.textContent = `${count}…`;
        banner.className = 'race__banner is-countdown';
        if (shownStep === -1 && count <= 3) sound.play('tick');
      }
      return;
    }

    const step = Math.min(events.length, Math.floor(elapsed / stepMs) + 1);
    if (step === shownStep) return;
    const animate = shownStep >= 0 && step - shownStep === 1;
    if (shownStep < 0 && shownCountdown !== null) sound.play('go');

    const positions = Object.fromEntries(runners.map((runner) => [runner.id, 0]));
    events.slice(0, step).forEach((event) => {
      positions[event.runner] = Math.max(0, positions[event.runner] + event.delta);
    });
    runners.forEach((runner) => {
      const token = tokens.get(runner.id);
      token.style.transition = animate ? '' : 'none';
      token.style.left = `${(positions[runner.id] / length) * 100}%`;
    });

    const latest = events[step - 1];
    if (latest) {
      banner.textContent = latest.text;
      banner.className = cx('race__banner', latest.delta < 0 && 'is-slip', step === events.length && 'is-finish');
      if (animate) sound.play(latest.delta < 0 ? 'whoosh' : 'hoof');
    }
    shownStep = step;
  };

  let wasConnected = false;
  const timer = setInterval(() => {
    if (el.isConnected) wasConnected = true;
    else if (wasConnected) return clearInterval(timer);
    render();
  }, FRAME_MS);
  render();

  return el;
}
