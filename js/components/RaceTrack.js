import { h, cx } from '../core/dom.js';
import { serverNow } from '../core/clock.js';
import { sound } from '../core/sound.js';
import { cue } from '../core/fx.js';

const FRAME_MS = 100;
const BEEP_FROM_S = 3;
const SLIP_MS = 700;
const PUFF_MS = 700;
const MEDALS = ['🥇', '🥈', '🥉', '4th'];

// Positions after the first `step` events, and runners ranked by them (earlier leaders win ties).
export function standingsFrom(events, runners, step = events.length) {
  const positions = Object.fromEntries(runners.map((runner) => [runner.id, 0]));
  const reachedAt = Object.fromEntries(runners.map((runner) => [runner.id, 0]));
  events.slice(0, step).forEach((event, index) => {
    positions[event.runner] = Math.max(0, positions[event.runner] + event.delta);
    if (event.delta > 0) reachedAt[event.runner] = index;
  });
  const ranked = [...runners].sort((a, b) =>
    positions[b.id] - positions[a.id] || reachedAt[a.id] - reachedAt[b.id]);
  return { positions, ranked };
}

export const medalFor = (rank) => MEDALS[rank] ?? `${rank + 1}th`;

// Replays a race that was decided up front, so every screen shows the same race in sync.
// runners: [{ id, emoji, name, color }]; events: [{ runner, delta, text }], one per stepMs after startAt.
export function RaceTrack({ runners, events, startAt, stepMs, length }) {
  const tokens = new Map();
  const lanes = runners.map((runner, index) => {
    const token = h('span', { class: 'race__runner' },
      h('span', { class: 'race__star', 'aria-hidden': 'true' }, '⭐'),
      h('span', { class: 'race__deer' }, runner.emoji),
      h('span', { class: 'race__bib' }, index + 1),
    );
    tokens.set(runner.id, token);
    return h('div', { class: 'race__lane', style: `--lane: ${runner.color}` },
      h('span', { class: 'race__gate-number' }, index + 1),
      h('div', { class: 'race__track' }, token),
    );
  });
  const laneById = new Map(runners.map((runner, index) => [runner.id, lanes[index]]));

  const standings = h('ol', { class: 'race__standings' });
  const banner = h('p', { class: 'race__banner', 'aria-live': 'polite' }, 'On your marks…');
  const countdown = h('div', { class: 'race__countdown', 'aria-hidden': 'true' });
  const flash = h('div', { class: 'race__flash', 'aria-hidden': 'true' });
  const scene = h('div', { class: 'race__scene' },
    h('div', { class: 'race__sky', 'aria-hidden': 'true' }, h('span', { class: 'race__moon' })),
    h('div', { class: 'race__trees race__trees--far', 'aria-hidden': 'true' }),
    h('div', { class: 'race__trees race__trees--near', 'aria-hidden': 'true' }),
    h('div', { class: 'race__lanes' },
      lanes,
      h('div', { class: 'race__gate', 'aria-hidden': 'true' }),
      h('div', { class: 'race__arch', 'aria-hidden': 'true' }, h('span', { class: 'race__arch-banner' }, 'Finish')),
    ),
    countdown,
    flash,
  );
  const el = h('section', { class: 'race' }, standings, scene, banner);

  const isLive = serverNow() - startAt < 0;
  let shownStep = -1;
  let shownCount = null;
  let leaderId = null;
  let ambience = null;

  if (isLive && serverNow() < startAt - (BEEP_FROM_S + 0.2) * 1000) sound.play('bugle');

  const renderStandings = (ranked) => {
    standings.replaceChildren(...ranked.map((runner, rank) =>
      h('li', { class: 'race__standing', style: `--lane: ${runner.color}` },
        h('span', { class: 'race__medal' }, medalFor(rank)),
        h('span', {}, runner.name))));
  };

  const puff = (token) => {
    const trail = h('span', { class: 'race__puff', style: `left: ${token.style.left}` }, '❄');
    token.parentElement.append(trail);
    setTimeout(() => trail.remove(), PUFF_MS);
  };

  const finish = (positions, ranked, live) => {
    scene.classList.remove('is-running');
    scene.classList.add('is-finished');
    laneById.get(ranked[0].id)?.classList.add('is-winner');
    const photoFinish = positions[ranked[1]?.id] >= length - 1;
    banner.textContent = `${photoFinish ? '📸 Photo finish! ' : '🏁 '}${ranked[0].name} wins!`;
    banner.className = 'race__banner is-finish';
    ambience?.stop();
    ambience = null;
    if (live) {
      flash.classList.add('is-flashing');
      sound.play('shutter');
      sound.play('cheer');
      cue('fanfare');
    }
  };

  const render = () => {
    const elapsed = serverNow() - startAt;

    if (elapsed < 0) {
      const count = Math.ceil(-elapsed / 1000);
      if (count !== shownCount && count <= BEEP_FROM_S) {
        shownCount = count;
        countdown.textContent = count;
        countdown.className = 'race__countdown is-counting';
        void countdown.offsetWidth;
        countdown.classList.add('is-pop');
        sound.play('beep');
      }
      renderStandings(runners);
      return;
    }

    const step = Math.min(events.length, Math.floor(elapsed / stepMs) + 1);
    if (step === shownStep) return;
    const live = shownStep >= 0 || shownCount !== null;
    const animate = shownStep >= 0 && step - shownStep === 1;

    if (shownStep < 0) {
      scene.classList.add('is-open');
      if (live && step < events.length) {
        countdown.textContent = 'GO!';
        countdown.className = 'race__countdown is-go';
        sound.play('go');
        ambience = sound.raceAmbience();
      } else {
        countdown.className = 'race__countdown';
      }
      if (step < events.length) scene.classList.add('is-running');
    }

    const { positions, ranked } = standingsFrom(events, runners, step);
    runners.forEach((runner) => {
      const token = tokens.get(runner.id);
      token.style.transition = animate ? '' : 'none';
      token.style.left = `${(positions[runner.id] / length) * 100}%`;
      token.classList.toggle('is-leading', ranked[0].id === runner.id && positions[runner.id] > 0);
    });
    renderStandings(ranked);
    ambience?.setIntensity(positions[ranked[0].id] / length);

    const latest = events[step - 1];
    if (latest && animate) {
      const token = tokens.get(latest.runner);
      if (latest.delta < 0) {
        token.classList.add('is-slipping');
        setTimeout(() => token.classList.remove('is-slipping'), SLIP_MS);
        sound.play('slide');
      } else {
        puff(token);
      }
      if (leaderId && ranked[0].id !== leaderId && step < events.length) sound.play('pop');
    }
    leaderId = ranked[0].id;

    if (latest && step < events.length) {
      banner.textContent = latest.text;
      banner.className = cx('race__banner', latest.delta < 0 && 'is-slip');
    }
    if (step === events.length) finish(positions, ranked, animate);
    shownStep = step;
  };

  let wasConnected = false;
  const timer = setInterval(() => {
    if (el.isConnected) wasConnected = true;
    else if (wasConnected) {
      clearInterval(timer);
      ambience?.stop();
      return;
    }
    render();
  }, FRAME_MS);
  render();

  return el;
}
