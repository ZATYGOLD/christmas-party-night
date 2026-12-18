import { Game } from '../Game.js';
import { h, cx } from '../../core/dom.js';
import { serverNow } from '../../core/clock.js';
import { pick, shuffle } from '../../core/random.js';
import { cheer, penalize } from '../../core/outcomes.js';
import { Button } from '../../components/Button.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PlayerStatus } from '../../components/PlayerStatus.js';
import { PromptCard } from '../../components/PromptCard.js';
import { HappeningKey, RaceTrack, medalFor, standingsFrom } from '../../components/RaceTrack.js';
import { VotePanel } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';
import { showToast } from '../../components/Toast.js';

const TRACK_LENGTH = 60;
const TICK_MS = 600;
const COUNTDOWN_MS = 5500;
const FINISH_PAUSE_MS = 3000;
const MAX_RUN = 3;
const RUN_SPREAD = 2.3;
const ITEMS_PER_LANE = 6;
const ITEM_ZONE = { from: 6, to: TRACK_LENGTH - 4 };
const ITEM_WEIGHTS = { candy: 3, ice: 3, drift: 2, gift: 2 };
const ITEM_EFFECTS = { candy: 3, ice: -2 };
const GIFT_EFFECTS = [4, -2];
const BOOST = { gain: 4, backfire: -2, backfireChance: 0.2 };
const SNOWBALL = { hit: -3, missChance: 0.25 };
const MIN_BET = 1;
const MAX_BET = 5;
const DEFAULT_BET = 2;
const REPLAY_MS = 2600;
const REPLAY_FRAMES = 26;

// Each race shuffles the odds. Speeds only loosely follow them; items, boosts and snowballs do the rest.
const ODDS_DRAW = [1, 2, 2, 3];
const SPEED_FOR_ODDS = { 1: 1.03, 2: 1, 3: 0.97 };
const SPEED_JITTER = 0.12;

const REINDEER = [
  { id: 'rudolph', name: 'Rudolph', emoji: '🦌', color: '#D7263D' },
  { id: 'dasher', name: 'Dasher', emoji: '🦌', color: '#2EC4B6' },
  { id: 'blitzen', name: 'Blitzen', emoji: '🦌', color: '#F2C14E' },
  { id: 'comet', name: 'Comet', emoji: '🦌', color: '#B08CFF' },
];
const ODDS_NOTES = { 1: 'Today’s favorite', 2: 'In with a chance', 3: 'The long shot' };
const BET_OPTIONS = Array.from({ length: MAX_BET - MIN_BET + 1 }, (_, i) => ({ id: String(MIN_BET + i), avatar: '🍺', name: `${MIN_BET + i}` }));

const findReindeer = (id) => REINDEER.find((reindeer) => reindeer.id === id);

const LINES = {
  candy: ['🍬 {name} grabs a candy cane!', '🍬 Sugar rush for {name}!'],
  ice: ['🧊 {name} skids on the ice!', '🧊 Whoops! {name} hits an ice patch!'],
  drift: ['❄️ {name} is stuck in a snowdrift!', '❄️ {name} plows into a snowdrift!'],
  giftGood: ['🎁 {name} opens a present: rocket skates!'],
  giftBad: ['🎁 {name} opens a present… it’s socks. Ugh.'],
  lead: ['{name} leads the pack!', '{name} is out in front!', '{name} holds the lead!'],
  takeLead: ['{name} takes the lead!', 'New leader: {name}!', '{name} storms to the front!'],
};
const say = (lines, name, extra = {}) => Object.entries({ name, ...extra })
  .reduce((text, [key, value]) => text.replaceAll(`{${key}}`, value), pick(lines));

function createField() {
  const odds = shuffle(ODDS_DRAW);
  return Object.fromEntries(REINDEER.map((reindeer, i) => [reindeer.id, {
    odds: odds[i],
    speed: SPEED_FOR_ODDS[odds[i]] * (1 - SPEED_JITTER / 2 + Math.random() * SPEED_JITTER),
  }]));
}

function weightedKind() {
  const total = Object.values(ITEM_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
  let roll = Math.random() * total;
  return Object.keys(ITEM_WEIGHTS).find((kind) => (roll -= ITEM_WEIGHTS[kind]) < 0) ?? 'candy';
}

// Items are placed before the race so every screen draws them in the same spots.
function createItems() {
  const items = {};
  REINDEER.forEach((reindeer, lane) => {
    const spots = shuffle(Array.from({ length: ITEM_ZONE.to - ITEM_ZONE.from }, (_, i) => ITEM_ZONE.from + i)).slice(0, ITEMS_PER_LANE);
    spots.forEach((at, i) => { items[`i${lane}-${i}`] = { lane: reindeer.id, at, kind: weightedKind() }; });
  });
  return items;
}

const asList = (value) => (Array.isArray(value) ? value : Object.keys(value ?? {}).sort((a, b) => a - b).map((key) => value[key]))
  .filter(Boolean);

export class ReindeerRace extends Game {
  static async setup() {
    return { game: { phase: 'bets', field: createField(), items: createItems() } };
  }

  #raceTimer = null;

  key(name) {
    return `${name}-${this.round}`;
  }

  bets() {
    return this.ctx.inputs(this.key('bet'));
  }

  ticks() {
    return asList(this.state.ticks);
  }

  odds(id) {
    return this.state.field?.[id]?.odds ?? 2;
  }

  oddsLabel(id) {
    return `Pays ${this.odds(id)}×`;
  }

  used(power) {
    return this.state.used?.[power] ?? {};
  }

  hasUsed(power, playerId) {
    return Boolean(this.used(power)[playerId] || this.ctx.inputs(this.key(power))[playerId]);
  }

  leaderId() {
    const ticks = this.ticks();
    if (!ticks.length) return null;
    return standingsFrom(ticks, REINDEER).ranked[0].id;
  }

  render(view) {
    if (this.phase === 'bets') return this.renderBets(view);
    if (this.phase === 'race') return this.renderRace(view);
    return this.renderResult(view);
  }

  renderScreen(view) {
    if (this.phase !== 'bets') return this.render(view);
    return [
      h('div', { class: 'race-intro' }, this.oddsBoard(), HappeningKey()),
      view.slot(() => this.betList()),
      view.slot(() => PlayerStatus({
        players: this.ctx.onlinePlayers,
        doneIds: Object.keys(this.bets()),
        label: 'Place your bets on your phones!',
      })),
    ];
  }

  oddsBoard() {
    return h('section', { class: 'odds-board' }, REINDEER.map((reindeer) =>
      h('div', { class: 'odds-board__runner', style: `--lane: ${reindeer.color}` },
        h('span', { class: 'odds-board__emoji' }, reindeer.emoji),
        h('span', { class: 'odds-board__name' }, reindeer.name),
        h('span', { class: 'odds-board__odds' }, this.oddsLabel(reindeer.id)),
        h('span', { class: 'muted small' }, ODDS_NOTES[this.odds(reindeer.id)]),
      )));
  }

  betList() {
    const entries = Object.entries(this.bets());
    if (!entries.length) return null;
    return h('ul', { class: 'bet-list' }, entries.map(([playerId, bet]) => {
      const player = this.ctx.player(playerId);
      const reindeer = findReindeer(bet.reindeer);
      if (!player || !reindeer) return null;
      const powers = `${this.used('boost')[playerId] ? ' 🚀' : ''}${this.used('snowball')[playerId] ? ' ☃️' : ''}`;
      return h('li', { class: 'bet-list__item', style: `--lane: ${reindeer.color}` },
        h('span', {}, player.avatar, ' ', player.name, powers),
        h('span', { class: 'bet-list__bet' }, `🍺 ${bet.sips} on ${reindeer.name}`),
      );
    }));
  }

  renderBets(view) {
    const { ctx } = this;
    return [
      PromptCard({
        text: 'Place your bets!',
        detail: 'Odds change every race. Lose and you drink your bet; win and you hand out your bet × the odds.',
        size: 'large',
      }),
      view.slot(() => ctx.me && this.betPicker(ctx.meId)),
      HappeningKey({ compact: true }),
      view.slot(() => this.proxyPanel((player) => ({
        status: this.betSummary(player.id),
        control: this.betPicker(player.id, true),
      }))),
      view.slot(() => this.betList()),
      view.slot(() => WaitingStatus({ done: Object.keys(this.bets()).length, total: ctx.onlinePlayers.length, verb: 'bets placed' })),
    ];
  }

  betSummary(playerId) {
    const bet = this.bets()[playerId];
    const reindeer = bet && findReindeer(bet.reindeer);
    return reindeer ? `${bet.sips} on ${reindeer.name}` : 'no bet yet';
  }

  betPicker(playerId, compact = false) {
    const { ctx } = this;
    const bet = this.bets()[playerId];
    const sips = bet?.sips ?? DEFAULT_BET;
    const place = (patch) => ctx.submitFor(playerId, this.key('bet'), { reindeer: bet?.reindeer ?? null, sips, ...patch });

    const runners = h('div', { class: cx('runner-picker', compact && 'runner-picker--compact') }, REINDEER.map((reindeer) =>
      h('button', {
        type: 'button',
        class: cx('runner-option', bet?.reindeer === reindeer.id && 'is-selected'),
        style: `--lane: ${reindeer.color}`,
        onclick: () => place({ reindeer: reindeer.id }),
      },
      h('span', { class: 'runner-option__emoji' }, reindeer.emoji),
      h('span', { class: 'runner-option__name' }, reindeer.name),
      h('span', { class: 'runner-option__odds' }, this.oddsLabel(reindeer.id)))));

    const amount = compact
      ? VotePanel({ compact: true, options: BET_OPTIONS, selectedId: String(sips), onVote: (id) => place({ sips: Number(id) }) })
      : h('div', { class: 'bet-stepper' },
        h('button', { type: 'button', class: 'bet-stepper__button', 'aria-label': 'Bet less', disabled: sips <= MIN_BET, onclick: () => place({ sips: sips - 1 }) }, '−'),
        h('span', { class: 'bet-stepper__value' }, `🍺 ${sips} sip${sips === 1 ? '' : 's'}`),
        h('button', { type: 'button', class: 'bet-stepper__button', 'aria-label': 'Bet more', disabled: sips >= MAX_BET, onclick: () => place({ sips: sips + 1 }) }, '+'),
      );

    return h('section', { class: cx(!compact && 'card', 'stack') },
      !compact && h('h2', { class: 'card__title' }, bet?.reindeer ? 'Your bet' : 'Pick a reindeer'),
      runners,
      amount,
    );
  }

  renderRace(view) {
    const track = RaceTrack({ runners: REINDEER, items: this.state.items ?? {}, startAt: this.state.startAt, length: TRACK_LENGTH });
    view.effect(() => track.update(this.ticks()));
    return [
      track.el,
      view.slot(() => this.proxyPanel((player) => this.proxyPowers(player),
        this.ctx.phoneFreePlayers.filter((player) => this.bets()[player.id]?.reindeer),
        'Tap when they shout “boost!” or “snowball!”')),
      !this.ctx.me && HappeningKey({ compact: true }),
      h('div', { class: 'race-bets' }, view.slot(() => this.betList())),
    ];
  }

  powerState(playerId) {
    const reindeer = findReindeer(this.bets()[playerId]?.reindeer);
    const running = this.ticks().length > 0 && !this.state.finishedAt;
    const leader = this.leaderId();
    return {
      reindeer,
      running,
      leader,
      boostUsed: this.hasUsed('boost', playerId),
      snowballUsed: this.hasUsed('snowball', playerId),
      isLeading: Boolean(reindeer && leader === reindeer.id),
    };
  }

  // Static buttons so they don't flicker every turn; an effect keeps their labels current.
  powerButtons(view) {
    const { ctx } = this;
    const use = (power, button) => {
      button.disabled = true;
      ctx.submit(this.key(power), { at: serverNow() });
    };
    const boost = h('button', { type: 'button', class: 'power-button power-button--boost' });
    const snowball = h('button', { type: 'button', class: 'power-button power-button--snowball' });
    boost.addEventListener('click', () => use('boost', boost));
    snowball.addEventListener('click', () => use('snowball', snowball));
    const wrap = h('div', { class: 'power-buttons' }, boost, snowball);

    view.effect(() => {
      const state = this.powerState(ctx.meId);
      wrap.hidden = !state.reindeer;
      if (!state.reindeer) return;
      wrap.style.setProperty('--lane', state.reindeer.color);
      boost.disabled = state.boostUsed || !state.running;
      boost.classList.toggle('is-used', state.boostUsed);
      boost.textContent = state.boostUsed ? '🚀 Boost used' : `🚀 Boost ${state.reindeer.name}`;
      snowball.disabled = state.snowballUsed || !state.running || state.isLeading;
      snowball.classList.toggle('is-used', state.snowballUsed);
      const leaderName = findReindeer(state.leader)?.name;
      snowball.textContent = state.snowballUsed ? '☃️ Snowball thrown'
        : state.isLeading ? '☃️ You’re in front!'
          : `☃️ Snowball ${leaderName ?? 'the leader'}`;
    });
    return wrap;
  }

  proxyPowers(player) {
    const { ctx } = this;
    const state = this.powerState(player.id);
    if (!state.running) return { status: 'powers unlock at GO' };
    const buttons = [
      !state.boostUsed && Button({
        label: `🚀 Boost ${state.reindeer?.name}`,
        variant: 'secondary',
        size: 'small',
        onClick: () => ctx.submitFor(player.id, this.key('boost'), { at: serverNow() }),
      }),
      !state.snowballUsed && !state.isLeading && Button({
        label: '☃️ Snowball the leader',
        variant: 'secondary',
        size: 'small',
        onClick: () => ctx.submitFor(player.id, this.key('snowball'), { at: serverNow() }),
      }),
    ].filter(Boolean);
    if (!buttons.length) return { status: 'powers used' };
    return { control: h('div', { class: 'row' }, buttons) };
  }

  renderResult(view) {
    const { ctx } = this;
    const winner = findReindeer(this.state.winner);
    const { ranked } = standingsFrom(this.ticks(), REINDEER);
    return [
      h('section', { class: 'winner-card', style: `--lane: ${winner.color}` },
        h('p', { class: 'winner-card__label' }, 'And the winner is…'),
        h('p', { class: 'winner-card__deer', 'aria-hidden': 'true' }, winner.emoji),
        h('p', { class: 'winner-card__name' }, winner.name),
        h('p', { class: 'muted small' }, this.oddsLabel(winner.id)),
      ),
      h('ol', { class: 'podium' }, ranked.map((reindeer, rank) =>
        h('li', { class: cx('podium__place', rank === 0 && 'is-first'), style: `--lane: ${reindeer.color}` },
          h('span', { class: 'podium__medal' }, medalFor(rank)),
          h('span', { class: 'podium__name' }, reindeer.name),
          h('span', { class: 'podium__backers' }, this.backers(reindeer.id))))),
      view.slot(() => OutcomeList({ outcome: this.state.outcome, ctx })),
    ];
  }

  renderDock(view) {
    return this.phase === 'race' && this.ctx.me ? this.powerButtons(view) : null;
  }

  hostActions() {
    if (this.phase === 'bets') return { next: { label: '🏁 Start the race', onClick: () => this.startRace() } };
    if (this.phase === 'race') return { waiting: '🦌 They’re off!' };
    return { next: { label: '🦌 Next race', onClick: () => this.nextRace() } };
  }

  lastCall() {
    const anyBets = Object.values(this.bets()).some((bet) => bet.reindeer);
    return this.phase === 'bets' && anyBets ? { key: this.key('bets'), label: 'Bets close', onExpire: () => this.startRace() } : null;
  }

  // Replays the whole race in three seconds.
  recap() {
    if (this.phase !== 'result') return null;
    return { key: `race-${this.round}`, build: () => ({ title: `📸 ${findReindeer(this.state.winner)?.name} wins!`, body: this.replay() }) };
  }

  replay() {
    const ticks = this.ticks();
    const lanes = REINDEER.map((reindeer) => {
      const deer = h('span', { class: 'race-replay__deer', style: `--lane: ${reindeer.color}` }, reindeer.emoji);
      return { reindeer, deer, row: h('div', { class: 'race-replay__lane' }, h('span', { class: 'race-replay__name' }, reindeer.name), h('span', { class: 'race-replay__track' }, deer)) };
    });
    const frames = REPLAY_FRAMES;
    lanes.forEach(({ reindeer, deer }) => {
      const keyframes = Array.from({ length: frames + 1 }, (_, i) => {
        const { positions } = standingsFrom(ticks.slice(0, Math.round((i / frames) * ticks.length)), REINDEER);
        return { left: `${Math.min(100, (positions[reindeer.id] / TRACK_LENGTH) * 100)}%` };
      });
      deer.animate(keyframes, { duration: REPLAY_MS, easing: 'linear', fill: 'forwards' });
    });
    return h('div', { class: 'race-replay' }, lanes.map(({ row }) => row));
  }

  backers(reindeerId) {
    return Object.entries(this.bets())
      .filter(([, bet]) => bet.reindeer === reindeerId)
      .map(([playerId]) => this.ctx.player(playerId)?.avatar)
      .filter(Boolean)
      .join(' ');
  }

  soundCues(prev, next) {
    // The track plays its own sounds; the results only add the drinking glug.
    if (next.phase === 'race' || prev.phase === 'race') return super.soundCues(prev, next).filter((cue) => cue === 'glug');
    return super.soundCues(prev, next);
  }

  // Host only: the race runs live, one turn at a time, so boosts and snowballs can change it.
  hostUpdate() {
    if (this.phase !== 'race') return this.stopRaceLoop();
    this.#raceTimer ??= setInterval(() => this.raceTick(), TICK_MS);
    if (this.state.finishedAt && serverNow() >= this.state.finishedAt + FINISH_PAUSE_MS) this.finish();
  }

  dispose() {
    this.stopRaceLoop();
  }

  stopRaceLoop() {
    clearInterval(this.#raceTimer);
    this.#raceTimer = null;
  }

  pending(power) {
    const used = this.used(power);
    const bets = this.bets();
    return Object.entries(this.ctx.inputs(this.key(power)))
      .filter(([playerId]) => !used[playerId] && bets[playerId]?.reindeer)
      .sort((a, b) => a[1].at - b[1].at)
      .map(([playerId]) => playerId);
  }

  usedItems(ticks) {
    return new Set(ticks.flatMap((tick) => tick.notes ?? []).map((note) => note.item).filter(Boolean));
  }

  // One turn: everyone runs, then powers and items change the result.
  buildTick(ticks) {
    const { positions, ranked } = standingsFrom(ticks, REINDEER);
    const field = this.state.field;
    const moves = Object.fromEntries(REINDEER.map((reindeer) =>
      [reindeer.id, Math.min(MAX_RUN, Math.floor(Math.random() * field[reindeer.id].speed * RUN_SPREAD))]));
    const notes = [];
    const used = { boost: { ...this.used('boost') }, snowball: { ...this.used('snowball') } };

    for (const playerId of this.pending('boost')) {
      used.boost[playerId] = true;
      const runner = this.bets()[playerId].reindeer;
      const backfire = Math.random() < BOOST.backfireChance;
      const delta = backfire ? BOOST.backfire : BOOST.gain;
      moves[runner] += delta;
      const who = this.ctx.player(playerId)?.name;
      notes.push({ runner, delta, kind: backfire ? 'backfire' : 'boost', by: playerId,
        text: backfire ? `🥴 ${who} gave ${findReindeer(runner).name} too much eggnog!` : `🚀 ${who} boosts ${findReindeer(runner).name}!` });
    }

    for (const playerId of this.pending('snowball')) {
      used.snowball[playerId] = true;
      const target = ranked[0].id;
      if (this.bets()[playerId].reindeer === target) continue;
      const hit = Math.random() >= SNOWBALL.missChance;
      if (hit) moves[target] += SNOWBALL.hit;
      const who = this.ctx.player(playerId)?.name;
      notes.push({ runner: target, delta: hit ? SNOWBALL.hit : 0, kind: hit ? 'snowball' : 'miss', by: playerId,
        text: hit ? `☃️ ${who} nails ${findReindeer(target).name} with a snowball!` : `💨 ${who}’s snowball sails past ${findReindeer(target).name}!` });
    }

    const usedItems = this.usedItems(ticks);
    for (const [id, item] of Object.entries(this.state.items ?? {})) {
      const from = positions[item.lane];
      const to = from + Math.max(0, moves[item.lane]);
      if (usedItems.has(id) || item.at <= from || item.at > to) continue;
      const name = findReindeer(item.lane).name;
      if (item.kind === 'drift') {
        const delta = -moves[item.lane];
        moves[item.lane] = 0;
        notes.push({ runner: item.lane, delta: 0, lost: delta, kind: 'drift', item: id, text: say(LINES.drift, name) });
        continue;
      }
      const delta = item.kind === 'gift' ? pick(GIFT_EFFECTS) : ITEM_EFFECTS[item.kind];
      moves[item.lane] += delta;
      const lines = item.kind === 'gift' ? (delta > 0 ? LINES.giftGood : LINES.giftBad) : LINES[item.kind];
      notes.push({ runner: item.lane, delta, kind: item.kind, item: id, text: say(lines, name) });
    }

    const after = standingsFrom([...ticks, { moves }], REINDEER);
    const leader = after.ranked[0];
    const finished = after.positions[leader.id] >= TRACK_LENGTH;
    const text = finished ? `🏁 ${leader.name} crosses the line!`
      : notes.at(-1)?.text ?? (leader.id !== ranked[0].id ? say(LINES.takeLead, leader.name) : say(LINES.lead, leader.name));
    return { tick: { moves, notes, text, finish: finished || null }, used, winner: finished ? leader.id : null };
  }

  raceTick() {
    if (this.phase !== 'race' || this.state.finishedAt || serverNow() < this.state.startAt) return;
    this.transition(() => {
      const ticks = this.ticks();
      const { tick, used, winner } = this.buildTick(ticks);
      const patch = { [`ticks/${ticks.length}`]: tick, used, step: this.nextStep() };
      if (winner) {
        patch.winner = winner;
        patch.finishedAt = serverNow();
      }
      return { game: patch };
    });
  }

  startRace() {
    const placed = Object.values(this.bets()).filter((bet) => bet.reindeer);
    if (!placed.length) return showToast('Nobody has bet on a reindeer yet');
    this.transition(() => ({
      game: { phase: 'race', ticks: null, used: null, winner: null, finishedAt: null, startAt: serverNow() + COUNTDOWN_MS },
    }));
  }

  finish() {
    this.stopRaceLoop();
    this.transition(() => {
      const winnerId = this.state.winner;
      const payout = this.odds(winnerId);
      const entries = Object.entries(this.bets())
        .filter(([, bet]) => bet.reindeer)
        .map(([playerId, bet]) => (bet.reindeer === winnerId
          ? cheer(playerId, `Won! Hand out ${bet.sips * payout} sips`)
          : penalize(playerId, bet.sips, `Bet on ${findReindeer(bet.reindeer)?.name}`)));
      return this.withOutcome({ phase: 'result' }, entries);
    });
  }

  nextRace() {
    this.transition(() => ({
      game: {
        phase: 'bets',
        round: this.round + 1,
        field: createField(),
        items: createItems(),
        ticks: null,
        used: null,
        winner: null,
        startAt: null,
        finishedAt: null,
        outcome: null,
      },
    }));
  }
}
