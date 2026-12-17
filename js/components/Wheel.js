import { h } from '../core/dom.js';
import { sound } from '../core/sound.js';
import { cue } from '../core/fx.js';

const SPIN_MS = 3200;

// Ticks that slow down with the wheel, then a chime when it stops.
function playSpinTicks() {
  let elapsed = 0;
  let delay = 50;
  const step = () => {
    if (elapsed >= SPIN_MS) return cue('land');
    sound.play('tick');
    elapsed += delay;
    delay *= 1.1;
    setTimeout(step, delay);
  };
  step();
}

const SPINS = 5;

// segments: [{ id, label, color }], drawn clockwise from the top.
export function Wheel({ segments, resultId, animate = true }) {
  const size = 360 / segments.length;
  const index = Math.max(0, segments.findIndex((segment) => segment.id === resultId));
  const target = SPINS * 360 - (index * size + size / 2);
  const gradient = segments.map((segment, i) => `${segment.color} ${i * size}deg ${(i + 1) * size}deg`).join(', ');

  const disc = h('div', { class: 'wheel__disc', style: `background: conic-gradient(${gradient})` },
    segments.map((segment, i) => h('span', {
      class: 'wheel__label',
      style: `transform: translate(-50%, -50%) rotate(${i * size + size / 2}deg) translateY(calc(var(--wheel-size) * -0.3))`,
    }, segment.label)),
  );

  if (resultId && animate) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      disc.style.transform = `rotate(${target}deg)`;
    }));
    playSpinTicks();
  } else if (resultId) {
    disc.style.transition = 'none';
    disc.style.transform = `rotate(${target}deg)`;
  }

  return h('div', { class: 'wheel' }, h('span', { class: 'wheel__pointer' }, '▼'), disc);
}
