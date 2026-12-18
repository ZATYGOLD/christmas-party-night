import { h, cx } from '../core/dom.js';
import { serverNow } from '../core/clock.js';
import { sound } from '../core/sound.js';
import { cue } from '../core/fx.js';

const FRAME_MS = 100;
const BEEP_FROM_S = 3;
const EFFECT_MS = 800;
const PUFF_MS = 700;
const MEDALS = ['🥇', '🥈', '🥉', '4th'];
const TAG_MS = 1100;

// What each kind of move looks like, so players can see why a reindeer moved.
export const MOVES = {
  run: { icon: '🦌', label: 'Picked', help: 'Each turn Santa picks one reindeer to move forward. Faster reindeer get picked a bit more often.' },
  leap: { icon: '💨', label: 'Tailwind', help: 'Sometimes the pick is a tailwind instead.' },
  slip: { icon: '🧊', label: 'Icy slip', help: 'Reindeer that are ahead can slip on the ice.' },
  boost: { icon: '🚀', label: 'Boost', help: 'Your boost, once per race. 1 in 5 backfire.' },
};

export const moveText = (delta) => (delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`);

// A small key explaining every kind of move.
export function MoveKey({ compact = false } = {}) {
  const rows = [
    ['run', '+1'],
    ['leap', '+2'],
    ['slip', '−1'],
    ['boost', '+2 / −1'],
  ];
  return h('section', { class: cx('move-key', compact && 'move-key--compact') },
    h('h2', { class: 'move-key__title' }, 'How they move'),
    h('ul', { class: 'move-key__list' }, rows.map(([kind, delta]) =>
      h('li', { class: `move-key__row move-key__row--${kind}` },
        h('span', { class: 'move-key__chip' }, MOVES[kind].icon, ' ', delta),
        h('span', { class: 'move-key__help' }, h('strong', {}, MOVES[kind].label), ' ', MOVES[kind].help)))),
  );
}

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

// A live racetrack. Call update(events) whenever new race events arrive; the countdown runs off startAt.
// runners: [{ id, emoji, name, color }]; events: [{ runner, delta, text, kind, finish }].
export function RaceTrack({ runners, startAt, length }) {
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
  const bannerCard = h('span', { class: 'race__card', hidden: true });
  const bannerText = h('span', { class: 'race__banner-text' }, 'On your marks…');
  const banner = h('p', { class: 'race__banner', 'aria-live': 'polite' }, bannerCard, bannerText);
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

  const startedLive = serverNow() < startAt;
  let isStarted = false;
  let isFinished = false;
  let shownCount = null;
  let shown = 0;
  let leaderId = null;
  let ambience = null;

  if (startedLive && serverNow() < startAt - (BEEP_FROM_S + 0.2) * 1000) sound.play('bugle');

  const renderStandings = (ranked) => {
    standings.replaceChildren(...ranked.map((runner, rank) =>
      h('li', { class: 'race__standing', style: `--lane: ${runner.color}` },
        h('span', { class: 'race__medal' }, medalFor(rank)),
        h('span', {}, runner.name))));
  };
  renderStandings(runners);

  const flashClass = (token, className) => {
    token.classList.remove(className);
    void token.offsetWidth;
    token.classList.add(className);
    setTimeout(() => token.classList.remove(className), EFFECT_MS);
  };

  const puff = (token, symbol = '❄') => {
    const trail = h('span', { class: 'race__puff', style: `left: ${token.style.left}` }, symbol);
    token.parentElement.append(trail);
    setTimeout(() => trail.remove(), PUFF_MS);
  };

  const start = (live) => {
    if (isStarted) return;
    isStarted = true;
    scene.classList.add('is-open', 'is-running');
    if (live) {
      countdown.textContent = 'GO!';
      countdown.className = 'race__countdown is-go';
      sound.play('go');
      ambience = sound.raceAmbience();
    } else {
      countdown.className = 'race__countdown';
    }
  };

  const finish = (positions, ranked, live) => {
    isFinished = true;
    scene.classList.remove('is-running');
    scene.classList.add('is-finished');
    laneById.get(ranked[0].id)?.classList.add('is-winner');
    const photoFinish = positions[ranked[1]?.id] >= length - 1;
    bannerCard.hidden = true;
    bannerText.textContent = `${photoFinish ? '📸 Photo finish! ' : '🏁 '}${ranked[0].name} wins!`;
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

  const tag = (token, event) => {
    const kind = MOVES[event.kind] ? event.kind : 'run';
    const label = h('span', { class: cx('race__tag', `race__tag--${kind}`, event.delta < 0 && 'is-minus') },
      kind === 'run' ? '' : `${MOVES[kind].icon} `, moveText(event.delta));
    token.append(label);
    setTimeout(() => label.remove(), TAG_MS);
  };

  const playEvent = (event) => {
    const token = tokens.get(event.runner);
    if (!token) return;
    tag(token, event);
    if (event.kind === 'boost') {
      flashClass(token, 'is-boosted');
      puff(token, '✨');
      sound.play('boost');
    } else if (event.kind === 'leap') {
      flashClass(token, 'is-boosted');
      puff(token, '💨');
      sound.play('whoosh');
    } else if (event.delta < 0) {
      flashClass(token, 'is-slipping');
      sound.play('slide');
    } else {
      puff(token);
    }
  };

  const update = (events = []) => {
    if (isFinished || events.length === shown) return;
    const animate = startedLive || shown > 0;
    start(animate);

    const { positions, ranked } = standingsFrom(events, runners);
    runners.forEach((runner) => {
      const token = tokens.get(runner.id);
      token.style.transition = animate ? '' : 'none';
      token.style.left = `${(positions[runner.id] / length) * 100}%`;
      token.classList.toggle('is-leading', ranked[0].id === runner.id && positions[runner.id] > 0);
    });
    renderStandings(ranked);
    ambience?.setIntensity(positions[ranked[0].id] / length);

    const latest = events.at(-1);
    if (animate) {
      events.slice(shown).forEach(playEvent);
      if (leaderId && ranked[0].id !== leaderId && !latest.finish) sound.play('pop');
    }
    leaderId = ranked[0].id;
    shown = events.length;

    if (latest.finish) return finish(positions, ranked, animate);
    const runner = runners.find((item) => item.id === latest.runner);
    const kind = MOVES[latest.kind] ? latest.kind : 'run';
    bannerCard.hidden = false;
    bannerCard.style.setProperty('--lane', runner?.color ?? '#999');
    bannerCard.textContent = `${MOVES[kind].icon} ${runner?.name} ${moveText(latest.delta)}`;
    bannerText.textContent = latest.text;
    banner.className = cx('race__banner', latest.delta < 0 && 'is-slip', latest.kind === 'boost' && 'is-boost');
  };

  const tickCountdown = () => {
    if (isStarted) return;
    const remaining = startAt - serverNow();
    if (remaining <= 0) return start(startedLive);
    const count = Math.ceil(remaining / 1000);
    if (count !== shownCount && count <= BEEP_FROM_S) {
      shownCount = count;
      countdown.textContent = count;
      countdown.className = 'race__countdown is-counting';
      void countdown.offsetWidth;
      countdown.classList.add('is-pop');
      sound.play('beep');
    }
  };

  let wasConnected = false;
  const timer = setInterval(() => {
    if (el.isConnected) wasConnected = true;
    else if (wasConnected) {
      clearInterval(timer);
      ambience?.stop();
      return;
    }
    tickCountdown();
  }, FRAME_MS);
  tickCountdown();

  return { el, update };
}
