import { h } from './dom.js';
import { sound } from './sound.js';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const BURSTS = {
  jingle: { emojis: ['🎄', '❄️', '🔔', '⭐'], count: 26 },
  land: { emojis: ['🎁', '⭐', '❄️'], count: 18 },
  ding: { emojis: ['✨', '⭐'], count: 10 },
  fanfare: { emojis: ['🎉', '⭐', '✨', '🎊'], count: 30 },
  glug: { emojis: ['🍺', '🍻', '❄️'], count: 18 },
};

const random = (min, max) => min + Math.random() * (max - min);

export function burst({ emojis, count }) {
  if (reducedMotion()) return;
  const layer = h('div', { class: 'burst', 'aria-hidden': 'true' });
  for (let i = 0; i < count; i += 1) {
    const angle = random(-Math.PI, 0);
    const distance = random(25, 55);
    layer.append(h('span', {
      class: 'burst__particle',
      style: [
        `--dx: ${Math.cos(angle) * distance}vmin`,
        `--dy: ${Math.sin(angle) * distance}vmin`,
        `--rot: ${random(-540, 540)}deg`,
        `--size: ${random(1.4, 2.8)}rem`,
        `animation-delay: ${random(0, 0.15)}s`,
      ].join(';'),
    }, emojis[i % emojis.length]));
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 2200);
}

// A named moment: plays its sound (if this device has sound on) and shows its burst on every screen.
export function cue(name) {
  sound.play(name);
  if (BURSTS[name]) burst(BURSTS[name]);
}

export function startSnow(container, count) {
  if (reducedMotion() || !container) return;
  const flakes = ['❄', '❅', '❆', '•'];
  for (let i = 0; i < count; i += 1) {
    container.append(h('span', {
      class: 'snowflake',
      style: [
        `left: ${random(0, 100)}%`,
        `--size: ${random(0.5, 1.4)}rem`,
        `--drift: ${random(-12, 12)}vw`,
        `animation-duration: ${random(9, 20)}s`,
        `animation-delay: ${random(-20, 0)}s`,
        `opacity: ${random(0.35, 0.9)}`,
      ].join(';'),
    }, flakes[i % flakes.length]));
  }
}

export function startGarland(container, count) {
  if (!container) return;
  const colors = ['red', 'gold', 'green', 'blue'];
  for (let i = 0; i < count; i += 1) {
    container.append(h('span', {
      class: `garland__bulb garland__bulb--${colors[i % colors.length]}`,
      style: `animation-delay: ${(i % 4) * 0.35 + random(0, 0.2)}s`,
    }));
  }
}
