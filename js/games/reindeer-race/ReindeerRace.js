import { Game } from '../Game.js';
import { h, cx } from '../../core/dom.js';
import { serverNow } from '../../core/clock.js';
import { pick, shuffle } from '../../core/random.js';
import { cheer, penalize } from '../../core/outcomes.js';
import { Button } from '../../components/Button.js';
import { HostControls } from '../../components/HostControls.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PlayerStatus } from '../../components/PlayerStatus.js';
import { PromptCard } from '../../components/PromptCard.js';
import { MoveKey, RaceTrack, medalFor, standingsFrom } from '../../components/RaceTrack.js';
import { VotePanel } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';
import { showToast } from '../../components/Toast.js';

const TRACK_LENGTH = 9;
const STEP_MS = 600;
const COUNTDOWN_MS = 5500;
const FINISH_PAUSE_MS = 2500;
const SLIP_CHANCE = 0.12;
const LEAP_CHANCE = 0.08;
const BOOST_STEPS = 2;
const BACKFIRE_CHANCE = 0.2;
const MIN_BET = 1;
const MAX_BET = 5;
const DEFAULT_BET = 2;

// Each race shuffles the odds. Speeds only loosely follow them, so long shots win often enough.
const ODDS_DRAW = [1, 2, 2, 3];
const SPEED_FOR_ODDS = { 1: 1.08, 2: 1, 3: 0.93 };
const SPEED_JITTER = 0.3;

const REINDEER = [
  { id: 'rudolph', name: 'Rudolph', emoji: '🦌', color: '#D7263D' },
  { id: 'dasher', name: 'Dasher', emoji: '🦌', color: '#2EC4B6' },
  { id: 'blitzen', name: 'Blitzen', emoji: '🦌', color: '#F2C14E' },
  { id: 'comet', name: 'Comet', emoji: '🦌', color: '#B08CFF' },
];
const ODDS_NOTES = { 1: 'Today’s favorite', 2: 'In with a chance', 3: 'The long shot' };
const BET_OPTIONS = Array.from({ length: MAX_BET - MIN_BET + 1 }, (_, i) => ({ id: String(MIN_BET + i), avatar: '🍺', name: `${MIN_BET + i}` }));

const findReindeer = (id) => REINDEER.find((reindeer) => reindeer.id === id);

const ADVANCE_LINES = [
  '{name} gallops ahead!',
  '{name} picks up the pace!',
  'Here comes {name}!',
  '{name} is flying!',
  '{name} jingles past the crowd!',
  'Look at {name} go!',
];
const SLIP_LINES = [
  'Oh no! {name} slipped on the ice!',
  '{name} stopped for a carrot!',
  '{name} got tangled in the lights!',
  '{name} hit a snowdrift!',
];
const LEAP_LINES = [
  '🌬️ {name} catches a tailwind!',
  '🛷 {name} found a sled run!',
  '✨ Santa’s magic lifts {name}!',
];
const line = (lines, name) => pick(lines).replaceAll('{name}', name);

function createField() {
  const odds = shuffle(ODDS_DRAW);
  return Object.fromEntries(REINDEER.map((reindeer, i) => [reindeer.id, {
    odds: odds[i],
    speed: SPEED_FOR_ODDS[odds[i]] * (1 - SPEED_JITTER / 2 + Math.random() * SPEED_JITTER),
  }]));
}

function weightedRunner(field) {
  const total = REINDEER.reduce((sum, reindeer) => sum + field[reindeer.id].speed, 0);
  let roll = Math.random() * total;
  return REINDEER.find((reindeer) => (roll -= field[reindeer.id].speed) < 0) ?? REINDEER.at(-1);
}

const asList = (value) => (Array.isArray(value) ? value : Object.keys(value ?? {}).sort((a, b) => a - b).map((key) => value[key]))
  .filter(Boolean);

export class ReindeerRace extends Game {
  static async setup() {
    return { game: { phase: 'bets', field: createField() } };
  }

  #raceTimer = null;

  key(name) {
    return `${name}-${this.round}`;
  }

  bets() {
    return this.ctx.inputs(this.key('bet'));
  }

  events() {
    return asList(this.state.events);
  }

  odds(id) {
    return this.state.field?.[id]?.odds ?? 2;
  }

  oddsLabel(id) {
    return `Pays ${this.odds(id)}×`;
  }

  boosted() {
    return this.state.boosted ?? {};
  }

  hasBoosted(playerId) {
    return Boolean(this.boosted()[playerId] || this.ctx.inputs(this.key('boost'))[playerId]);
  }

  render(view) {
    if (this.phase === 'bets') return this.renderBets(view);
    if (this.phase === 'race') return this.renderRace(view);
    return this.renderResult(view);
  }

  renderScreen(view) {
    if (this.phase !== 'bets') return this.render(view);
    return [
      h('div', { class: 'race-intro' }, this.oddsBoard(), MoveKey()),
      view.slot(() => this.betList()),
      view.slot(() => PlayerStatus({
        players: this.ctx.onlinePlayers,
        doneIds: Object.keys(this.bets()),
        label: 'Place your bets on your phones! Everyone gets one 🚀 boost during the race.',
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
      return h('li', { class: 'bet-list__item', style: `--lane: ${reindeer.color}` },
        h('span', {}, player.avatar, ' ', player.name, this.boosted()[playerId] ? ' 🚀' : ''),
        h('span', { class: 'bet-list__bet' }, `🍺 ${bet.sips} on ${reindeer.name}`),
      );
    }));
  }

  renderBets(view) {
    const { ctx } = this;
    return [
      PromptCard({
        text: 'Place your bets!',
        detail: 'Odds change every race. Lose and you drink your bet; win and you hand out your bet × the odds. You get one 🚀 boost during the race.',
        size: 'large',
      }),
      view.slot(() => ctx.me && this.betPicker(ctx.meId)),
      MoveKey({ compact: true }),
      view.slot(() => this.proxyPanel((player) => ({
        status: this.betSummary(player.id),
        control: this.betPicker(player.id, true),
      }))),
      view.slot(() => this.betList()),
      view.slot(() => WaitingStatus({ done: Object.keys(this.bets()).length, total: ctx.onlinePlayers.length, verb: 'bets placed' })),
      view.slot(() => ctx.isHost && HostControls({
        actions: [{ label: '🏁 Start the race', onClick: () => this.startRace() }],
      })),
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
    const track = RaceTrack({ runners: REINDEER, startAt: this.state.startAt, length: TRACK_LENGTH });
    view.effect(() => track.update(this.events()));
    return [
      track.el,
      this.ctx.me && this.boostButton(view),
      view.slot(() => this.proxyPanel((player) => this.proxyBoost(player),
        this.ctx.phoneFreePlayers.filter((player) => this.bets()[player.id]?.reindeer),
        'Tap when they shout “boost!”')),
      !this.ctx.me && MoveKey({ compact: true }),
      h('div', { class: 'race-bets' }, view.slot(() => this.betList())),
    ];
  }

  // Static so it doesn't flicker as the race updates; an effect keeps its label and state current.
  boostButton(view) {
    const { ctx } = this;
    const button = h('button', { type: 'button', class: 'boost-button' });
    button.addEventListener('click', () => {
      button.disabled = true;
      ctx.submit(this.key('boost'), { at: serverNow() });
    });
    view.effect(() => {
      const bet = this.bets()[ctx.meId];
      const reindeer = findReindeer(bet?.reindeer);
      button.hidden = !reindeer;
      if (!reindeer) return;
      const used = this.hasBoosted(ctx.meId);
      const running = this.events().length > 0 && !this.state.finishedAt;
      button.disabled = used || !running;
      button.classList.toggle('is-used', used);
      button.style.setProperty('--lane', reindeer.color);
      button.textContent = used ? '🚀 Boost used' : running ? `🚀 Boost ${reindeer.name}!` : '🚀 Boost ready at GO';
    });
    return button;
  }

  proxyBoost(player) {
    const reindeer = findReindeer(this.bets()[player.id]?.reindeer);
    if (this.hasBoosted(player.id)) return { status: `boosted ${reindeer?.name} 🚀` };
    return {
      control: Button({
        label: `🚀 Boost ${reindeer?.name} for ${player.name}`,
        variant: 'secondary',
        size: 'small',
        onClick: () => this.ctx.submitFor(player.id, this.key('boost'), { at: serverNow() }),
      }),
    };
  }

  renderResult(view) {
    const { ctx } = this;
    const winner = findReindeer(this.state.winner);
    const { ranked } = standingsFrom(this.events(), REINDEER);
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
      view.slot(() => ctx.isHost && HostControls({
        actions: [{ label: '🦌 Next race', onClick: () => this.nextRace() }],
      })),
    ];
  }

  backers(reindeerId) {
    return Object.entries(this.bets())
      .filter(([, bet]) => bet.reindeer === reindeerId)
      .map(([playerId]) => this.ctx.player(playerId)?.avatar)
      .filter(Boolean)
      .join(' ');
  }

  soundCues(prev, next) {
    // The track plays its own countdown, hooves and finish; the results only add the drinking glug.
    if (next.phase === 'race' || prev.phase === 'race') return super.soundCues(prev, next).filter((cue) => cue === 'glug');
    return super.soundCues(prev, next);
  }

  // Host only: the race runs live so boosts can change it.
  hostUpdate() {
    if (this.phase !== 'race') return this.stopRaceLoop();
    this.#raceTimer ??= setInterval(() => this.raceStep(), STEP_MS);
    if (this.state.finishedAt && serverNow() >= this.state.finishedAt + FINISH_PAUSE_MS) this.finish();
  }

  dispose() {
    this.stopRaceLoop();
  }

  stopRaceLoop() {
    clearInterval(this.#raceTimer);
    this.#raceTimer = null;
  }

  pendingBoost() {
    const boosted = this.boosted();
    const bets = this.bets();
    return Object.entries(this.ctx.inputs(this.key('boost')))
      .filter(([playerId]) => !boosted[playerId] && bets[playerId]?.reindeer)
      .sort((a, b) => a[1].at - b[1].at)
      .map(([playerId]) => playerId)[0] ?? null;
  }

  nextEvent(positions) {
    const field = this.state.field;
    const boosterId = this.pendingBoost();
    if (boosterId) {
      const booster = this.ctx.player(boosterId);
      const reindeer = findReindeer(this.bets()[boosterId].reindeer);
      const backfire = Math.random() < BACKFIRE_CHANCE;
      return {
        runner: reindeer.id,
        delta: backfire ? -1 : BOOST_STEPS,
        kind: 'boost',
        booster: boosterId,
        text: backfire
          ? `🥴 ${booster?.name} gave ${reindeer.name} too much eggnog… backfire!`
          : `🚀 ${booster?.name} fed ${reindeer.name} a candy cane! BOOST!`,
      };
    }

    const roll = Math.random();
    const ahead = REINDEER.filter((reindeer) => positions[reindeer.id] > 1);
    if (ahead.length && roll < SLIP_CHANCE) {
      const slipper = pick(ahead);
      return { runner: slipper.id, delta: -1, kind: 'slip', text: line(SLIP_LINES, slipper.name) };
    }
    const runner = weightedRunner(field);
    if (roll < SLIP_CHANCE + LEAP_CHANCE) return { runner: runner.id, delta: 2, kind: 'leap', text: line(LEAP_LINES, runner.name) };
    return { runner: runner.id, delta: 1, kind: 'run', text: line(ADVANCE_LINES, runner.name) };
  }

  raceStep() {
    if (this.phase !== 'race' || this.state.finishedAt || serverNow() < this.state.startAt) return;
    this.transition(() => {
      const events = this.events();
      const { positions } = standingsFrom(events, REINDEER);
      const event = this.nextEvent(positions);
      const reached = Math.max(0, positions[event.runner] + event.delta);
      const patch = { [`events/${events.length}`]: event, step: this.nextStep() };
      if (event.booster) patch.boosted = { ...this.boosted(), [event.booster]: true };
      if (reached >= TRACK_LENGTH) {
        patch[`events/${events.length}`] = { ...event, finish: true };
        patch.winner = event.runner;
        patch.finishedAt = serverNow();
      }
      return { game: patch };
    });
  }

  startRace() {
    const placed = Object.values(this.bets()).filter((bet) => bet.reindeer);
    if (!placed.length) return showToast('Nobody has bet on a reindeer yet');
    this.transition(() => ({
      game: { phase: 'race', events: null, boosted: null, winner: null, finishedAt: null, startAt: serverNow() + COUNTDOWN_MS },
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
        events: null,
        boosted: null,
        winner: null,
        startAt: null,
        finishedAt: null,
        outcome: null,
      },
    }));
  }
}
