import { h, cx } from '../core/dom.js';
import { serverNow } from '../core/clock.js';
import { sound } from '../core/sound.js';
import { cue } from '../core/fx.js';

const FRAME_MS = 100;
const BEEP_FROM_S = 3;
const EFFECT_MS = 900;
const TAG_MS = 1400;
const VIEW_UNITS = 18;
const LEADER_AT = 0.72;
const POST_EVERY = 10;
const BEHIND_AT = 3;
const MEDALS = ['🥇', '🥈', '🥉', '4th'];

// Everything that can happen on the track, with how it shows up and sounds.
export const HAPPENINGS = {
  candy: { icon: '🍬', label: 'Candy cane', help: 'Run into one for +3.', sound: 'candy' },
  ice: { icon: '🧊', label: 'Ice patch', help: 'Slide back 2.', sound: 'slide' },
  drift: { icon: '❄️', label: 'Snowdrift', help: 'Stuck for a turn.', sound: 'thud' },
  gift: { icon: '🎁', label: 'Present', help: 'A surprise: +4 or −2.', sound: 'pop' },
  boost: { icon: '🚀', label: 'Your boost', help: '+4 once per race. 1 in 5 backfire (−2).', sound: 'boost' },
  snowball: { icon: '☃️', label: 'Snowball', help: 'Hit the leader for −3 once per race. 1 in 4 miss.', sound: 'snowball' },
};
const NOTE_SOUND = { backfire: 'slide', miss: 'whoosh' };

export const moveText = (delta) => (delta > 0 ? `+${delta}` : delta < 0 ? `−${Math.abs(delta)}` : '±0');

// Positions after every tick, and runners ranked by them (whoever got there first wins ties).
export function standingsFrom(ticks, runners) {
  const positions = Object.fromEntries(runners.map((runner) => [runner.id, 0]));
  const reachedAt = Object.fromEntries(runners.map((runner) => [runner.id, 0]));
  ticks.forEach((tick, index) => {
    for (const runner of runners) {
      const before = positions[runner.id];
      positions[runner.id] = Math.max(0, before + (tick.moves?.[runner.id] ?? 0));
      if (positions[runner.id] > before) reachedAt[runner.id] = index;
    }
  });
  const ranked = [...runners].sort((a, b) =>
    positions[b.id] - positions[a.id] || reachedAt[a.id] - reachedAt[b.id]);
  return { positions, ranked };
}

export const medalFor = (rank) => MEDALS[rank] ?? `${rank + 1}th`;

// A key explaining everything that can happen during the race.
export function HappeningKey({ compact = false } = {}) {
  return h('section', { class: cx('move-key', compact && 'move-key--compact') },
    h('h2', { class: 'move-key__title' }, 'How the race works'),
    h('p', { class: 'move-key__intro' }, 'Every turn, all four reindeer run 0–3 steps. Faster reindeer tend to run a little further.'),
    h('ul', { class: 'move-key__list' }, Object.entries(HAPPENINGS).map(([kind, item]) =>
      h('li', { class: `move-key__row move-key__row--${kind}` },
        h('span', { class: 'move-key__chip' }, item.icon),
        h('span', { class: 'move-key__help' }, h('strong', {}, item.label), ' ', item.help)))),
  );
}

// A live, side-scrolling racetrack. Call update(ticks) whenever the race moves on.
// runners: [{ id, emoji, name, color }]; items: { id: { lane, at, kind } }.
export function RaceTrack({ runners, items = {}, startAt, length }) {
  const tokens = new Map();
  const tracks = new Map();
  const itemEls = new Map();
  const seenItems = new Set();

  const lanes = runners.map((runner, index) => {
    const token = h('span', { class: 'race__runner' },
      h('span', { class: 'race__star', 'aria-hidden': 'true' }, '⭐'),
      h('span', { class: 'race__deer' }, runner.emoji),
      h('span', { class: 'race__bib' }, index + 1),
      h('span', { class: 'race__behind', 'aria-hidden': 'true' }),
    );
    const track = h('div', { class: 'race__track' },
      h('span', { class: 'race__line race__line--start', 'data-at': 0 }),
      h('span', { class: 'race__line race__line--finish', 'data-at': length }),
      token,
    );
    tokens.set(runner.id, token);
    tracks.set(runner.id, track);
    return h('div', { class: 'race__lane', style: `--lane: ${runner.color}` },
      h('span', { class: 'race__gate-number' }, index + 1),
      track,
    );
  });
  const laneById = new Map(runners.map((runner, index) => [runner.id, lanes[index]]));

  for (const [id, item] of Object.entries(items)) {
    const el = h('span', { class: `race__item race__item--${item.kind}`, 'data-at': item.at }, HAPPENINGS[item.kind]?.icon ?? '❔');
    itemEls.set(id, el);
    tracks.get(item.lane)?.append(el);
  }

  const posts = Array.from({ length: Math.floor(length / POST_EVERY) }, (_, i) => (i + 1) * POST_EVERY)
    .filter((at) => at < length)
    .map((at) => h('span', { class: 'race__post', 'data-at': at }, `${length - at} to go`));
  const rail = h('div', { class: 'race__rail', 'aria-hidden': 'true' }, posts,
    h('span', { class: 'race__post race__post--finish', 'data-at': length }, '🏁 Finish'));

  const mapDots = new Map(runners.map((runner) => [runner.id, h('span', { class: 'race__map-dot', style: `--lane: ${runner.color}` })]));
  const minimap = h('div', { class: 'race__map', 'aria-hidden': 'true' }, h('span', { class: 'race__map-flag' }, '🏁'), [...mapDots.values()]);

  const standings = h('ol', { class: 'race__standings' });
  const bannerCard = h('span', { class: 'race__card', hidden: true });
  const bannerText = h('span', { class: 'race__banner-text' }, 'On your marks…');
  const banner = h('p', { class: 'race__banner', 'aria-live': 'polite' }, bannerCard, bannerText);
  const countdown = h('div', { class: 'race__countdown', 'aria-hidden': 'true' });
  const flash = h('div', { class: 'race__flash', 'aria-hidden': 'true' });
  const lanesEl = h('div', { class: 'race__lanes' }, rail, lanes);
  const scene = h('div', { class: 'race__scene' },
    h('div', { class: 'race__sky', 'aria-hidden': 'true' }, h('span', { class: 'race__moon' })),
    h('div', { class: 'race__trees race__trees--far', 'aria-hidden': 'true' }),
    h('div', { class: 'race__trees race__trees--near', 'aria-hidden': 'true' }),
    lanesEl,
    countdown,
    flash,
  );
  const el = h('section', { class: 'race' }, standings, minimap, scene, banner);

  const startedLive = serverNow() < startAt;
  let isStarted = false;
  let isFinished = false;
  let isFinalStretch = false;
  let shownCount = null;
  let shown = 0;
  let leaderId = null;
  let ambience = null;

  if (startedLive && serverNow() < startAt - (BEEP_FROM_S + 0.2) * 1000) sound.play('bugle');

  const toPercent = (at, camera) => ((at - camera) / VIEW_UNITS) * 100;

  const placeWorld = (camera, animate) => {
    scene.style.setProperty('--camera', camera);
    el.querySelectorAll('[data-at]').forEach((node) => {
      const percent = toPercent(Number(node.dataset.at), camera);
      node.style.transition = animate ? '' : 'none';
      node.style.left = `${percent}%`;
      node.classList.toggle('is-offscreen', percent < -8 || percent > 108);
    });
    for (const [id, node] of itemEls) {
      const percent = toPercent(Number(node.dataset.at), camera);
      if (!seenItems.has(id) && percent <= 100 && percent >= -5 && animate) {
        seenItems.add(id);
        node.classList.add('is-popping');
      }
    }
  };

  const renderStandings = (ranked, positions) => {
    standings.replaceChildren(...ranked.map((runner, rank) =>
      h('li', { class: 'race__standing', style: `--lane: ${runner.color}` },
        h('span', { class: 'race__medal' }, medalFor(rank)),
        h('span', {}, runner.name),
        positions && h('span', { class: 'race__to-go' }, `${Math.max(0, length - positions[runner.id])} to go`))));
  };
  renderStandings(runners);

  const flashClass = (node, className) => {
    node.classList.remove(className);
    void node.offsetWidth;
    node.classList.add(className);
    setTimeout(() => node.classList.remove(className), EFFECT_MS);
  };

  const tag = (token, text, tone) => {
    const label = h('span', { class: cx('race__tag', tone && `race__tag--${tone}`) }, text);
    token.append(label);
    setTimeout(() => label.remove(), TAG_MS);
  };

  const throwSnowball = (token, hit) => {
    const ball = h('span', { class: cx('race__snowball', !hit && 'is-miss') }, '⚪');
    scene.append(ball);
    const sceneBox = scene.getBoundingClientRect();
    const target = token.getBoundingClientRect();
    ball.style.setProperty('--to-x', `${target.left - sceneBox.left + target.width / 2}px`);
    ball.style.setProperty('--to-y', `${target.top - sceneBox.top + target.height / 2 + (hit ? 0 : -40)}px`);
    setTimeout(() => ball.remove(), 900);
  };

  const playNote = (note) => {
    const token = tokens.get(note.runner);
    if (!token) return;
    const kind = note.kind;
    if (note.item) {
      const itemEl = itemEls.get(note.item);
      itemEl?.classList.add('is-used');
    }
    if (kind === 'snowball' || kind === 'miss') {
      throwSnowball(token, kind === 'snowball');
      if (kind === 'snowball') setTimeout(() => flashClass(token, 'is-hit'), 450);
    } else if (note.delta < 0) {
      flashClass(token, 'is-slipping');
    } else if (note.delta > 0) {
      flashClass(token, 'is-boosted');
    } else {
      flashClass(token, 'is-stuck');
    }
    const icon = HAPPENINGS[kind]?.icon ?? (kind === 'backfire' ? '🥴' : kind === 'miss' ? '💨' : '');
    const text = kind === 'miss' ? '💨 Missed!' : kind === 'drift' ? '❄️ Stuck!' : `${icon} ${moveText(note.delta)}`;
    tag(token, text, note.delta > 0 ? 'up' : note.delta < 0 ? 'down' : 'flat');
    sound.play(HAPPENINGS[kind]?.sound ?? NOTE_SOUND[kind] ?? 'pop');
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
    scene.classList.remove('is-running', 'is-final');
    scene.classList.add('is-finished');
    laneById.get(ranked[0].id)?.classList.add('is-winner');
    const photoFinish = positions[ranked[1]?.id] >= length - 2;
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

  const update = (ticks = []) => {
    if (isFinished || ticks.length === shown) return;
    const animate = startedLive || shown > 0;
    start(animate);

    const { positions, ranked } = standingsFrom(ticks, runners);
    const leaderPos = positions[ranked[0].id];
    const camera = Math.max(0, Math.min(length + 2 - VIEW_UNITS, leaderPos - VIEW_UNITS * LEADER_AT));
    placeWorld(camera, animate);

    runners.forEach((runner) => {
      const token = tokens.get(runner.id);
      const percent = toPercent(positions[runner.id], camera);
      const behind = percent < 0;
      token.style.transition = animate ? '' : 'none';
      token.style.left = `${Math.max(BEHIND_AT, percent)}%`;
      token.classList.toggle('is-leading', ranked[0].id === runner.id && positions[runner.id] > 0);
      token.classList.toggle('is-behind', behind);
      token.querySelector('.race__behind').textContent = behind ? `◀ ${Math.round(camera - positions[runner.id])}` : '';
      mapDots.get(runner.id).style.left = `${Math.min(100, (positions[runner.id] / length) * 100)}%`;
    });
    renderStandings(ranked, positions);
    ambience?.setIntensity(leaderPos / length);

    const fresh = ticks.slice(shown);
    const latest = ticks.at(-1);
    if (animate) {
      fresh.flatMap((tick) => tick.notes ?? []).forEach(playNote);
      if (leaderId && ranked[0].id !== leaderId && !latest.finish) sound.play('pop');
    }
    if (!isFinalStretch && leaderPos >= length - 12 && !latest.finish) {
      isFinalStretch = true;
      scene.classList.add('is-final');
      if (animate) sound.play('stretch');
    }
    leaderId = ranked[0].id;
    shown = ticks.length;

    if (latest.finish) return finish(positions, ranked, animate);
    const headline = (latest.notes ?? []).at(-1);
    const runner = runners.find((item) => item.id === (headline?.runner ?? ranked[0].id));
    bannerCard.hidden = !headline;
    if (headline) {
      bannerCard.style.setProperty('--lane', runner?.color ?? '#999');
      const effect = headline.kind === 'miss' ? 'safe' : headline.kind === 'drift' ? 'stuck' : moveText(headline.delta);
      bannerCard.textContent = `${HAPPENINGS[headline.kind]?.icon ?? '🥴'} ${runner?.name} ${effect}`;
    }
    bannerText.textContent = isFinalStretch && !headline ? `🔔 Final stretch! ${ranked[0].name} leads!` : latest.text;
    banner.className = cx('race__banner', headline?.delta < 0 && 'is-slip', headline?.delta > 0 && 'is-boost', isFinalStretch && 'is-final');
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

  placeWorld(0, false);
  runners.forEach((runner) => { mapDots.get(runner.id).style.left = '0%'; });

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
