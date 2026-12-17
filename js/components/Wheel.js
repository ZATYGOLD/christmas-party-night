import { h, cx } from '../core/dom.js';
import { sound } from '../core/sound.js';
import { cue } from '../core/fx.js';

export const WHEEL_SPIN_MS = 4200;
const SPINS = 6;
const RIM_BULBS = 24;
const PALETTE = [
  { color: '#D7263D', ink: '#FFF6E5' },
  { color: '#2EC4B6', ink: '#0E2A24' },
  { color: '#F2C14E', ink: '#0E2A24' },
  { color: '#FFF6E5', ink: '#0E2A24' },
  { color: '#1F6B4F', ink: '#FFF6E5' },
];

// Ticks that slow down with the wheel, then a chime when it stops.
function playSpinTicks() {
  let elapsed = 0;
  let delay = 45;
  const step = () => {
    if (elapsed >= WHEEL_SPIN_MS - 250) return cue('land');
    sound.play('tick');
    elapsed += delay;
    delay *= 1.085;
    setTimeout(step, delay);
  };
  step();
}

const colorFor = (segment, index, count) => {
  if (segment.color) return segment;
  // Avoid the same colour meeting itself where the wheel wraps around.
  const offset = count % PALETTE.length === 1 && index === count - 1 ? 1 : 0;
  return { ...segment, ...PALETTE[(index + offset) % PALETTE.length] };
};

// A game-show wheel. segments: [{ id, label, sub?, color?, ink? }], drawn clockwise from the top.
// hub: optional element in the centre (e.g. a Spin button).
export function Wheel({ segments, resultId = null, animate = true, hub = null }) {
  const count = Math.max(segments.length, 1);
  const slice = 360 / count;
  const painted = segments.map((segment, i) => colorFor(segment, i, count));
  const gradient = painted
    .map((segment, i) => `${segment.color} ${i * slice}deg ${(i + 1) * slice - 0.6}deg, rgba(14, 42, 36, 0.9) ${(i + 1) * slice - 0.6}deg ${(i + 1) * slice}deg`)
    .join(', ');

  const disc = h('div', { class: 'wheel__disc', style: `background: conic-gradient(${gradient})` },
    painted.map((segment, i) => h('span', {
      class: 'wheel__label',
      style: `--angle: ${i * slice + slice / 2}deg; color: ${segment.ink}`,
    },
    h('span', { class: 'wheel__label-main' }, segment.label),
    segment.sub && h('span', { class: 'wheel__label-sub' }, segment.sub))),
  );

  const bulbs = h('div', { class: 'wheel__rim' }, Array.from({ length: RIM_BULBS }, (_, i) =>
    h('span', { class: 'wheel__bulb', style: `--angle: ${(360 / RIM_BULBS) * i}deg; --i: ${i}` })));

  const el = h('div', { class: cx('wheel', !resultId && 'is-idle') },
    bulbs,
    disc,
    h('span', { class: 'wheel__pointer', 'aria-hidden': 'true' }),
    h('div', { class: 'wheel__hub' }, hub ?? h('span', { class: 'wheel__hub-star' }, '★')),
  );

  if (resultId) {
    const index = Math.max(0, segments.findIndex((segment) => segment.id === resultId));
    const jitter = (Math.random() - 0.5) * slice * 0.6;
    const target = SPINS * 360 - (index * slice + slice / 2) + jitter;
    if (animate) {
      el.classList.add('is-spinning');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        disc.style.transform = `rotate(${target}deg)`;
      }));
      setTimeout(() => {
        el.classList.remove('is-spinning');
        el.classList.add('is-stopped');
      }, WHEEL_SPIN_MS);
      playSpinTicks();
    } else {
      disc.style.transition = 'none';
      disc.style.transform = `rotate(${target}deg)`;
      el.classList.add('is-stopped');
    }
  }

  return el;
}
