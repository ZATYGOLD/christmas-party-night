import { Game } from '../Game.js';
import { h, cx } from '../../core/dom.js';
import { serverNow } from '../../core/clock.js';
import { pick } from '../../core/random.js';
import { cheer, penalize } from '../../core/outcomes.js';
import { HostControls } from '../../components/HostControls.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PlayerStatus } from '../../components/PlayerStatus.js';
import { PromptCard } from '../../components/PromptCard.js';
import { RaceTrack, medalFor, standingsFrom } from '../../components/RaceTrack.js';
import { VotePanel } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';
import { showToast } from '../../components/Toast.js';

const TRACK_LENGTH = 8;
const STEP_MS = 550;
const COUNTDOWN_MS = 5500;
const FINISH_PAUSE_MS = 2000;
const SLIP_CHANCE = 0.14;
const MIN_BET = 1;
const MAX_BET = 5;
const DEFAULT_BET = 2;

// Weight is how often a reindeer moves; long shots pay out more.
const REINDEER = [
  { id: 'rudolph', name: 'Rudolph', emoji: '🦌', color: '#D7263D', weight: 1.1, odds: 1, note: 'The favorite' },
  { id: 'dasher', name: 'Dasher', emoji: '🦌', color: '#2EC4B6', weight: 1, odds: 2, note: 'Steady and quick' },
  { id: 'blitzen', name: 'Blitzen', emoji: '🦌', color: '#F2C14E', weight: 1, odds: 2, note: 'A wild card' },
  { id: 'comet', name: 'Comet', emoji: '🦌', color: '#B08CFF', weight: 0.85, odds: 3, note: 'The long shot' },
];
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
const line = (lines, reindeer) => pick(lines).replace('{name}', reindeer.name);

function weightedRunner() {
  const total = REINDEER.reduce((sum, reindeer) => sum + reindeer.weight, 0);
  let roll = Math.random() * total;
  return REINDEER.find((reindeer) => (roll -= reindeer.weight) < 0) ?? REINDEER.at(-1);
}

// Decides the whole race up front; every screen replays the same events.
function simulateRace() {
  const positions = Object.fromEntries(REINDEER.map((reindeer) => [reindeer.id, 0]));
  const events = [];
  for (;;) {
    const ahead = REINDEER.filter((reindeer) => positions[reindeer.id] > 1);
    if (ahead.length && Math.random() < SLIP_CHANCE) {
      const slipper = pick(ahead);
      positions[slipper.id] -= 1;
      events.push({ runner: slipper.id, delta: -1, text: line(SLIP_LINES, slipper) });
      continue;
    }
    const runner = weightedRunner();
    positions[runner.id] += 1;
    if (positions[runner.id] >= TRACK_LENGTH) {
      events.push({ runner: runner.id, delta: 1, text: `🏁 ${runner.name} wins the race!` });
      return { events, winner: runner.id };
    }
    events.push({ runner: runner.id, delta: 1, text: line(ADVANCE_LINES, runner) });
  }
}

export class ReindeerRace extends Game {
  static async setup() {
    return { game: { phase: 'bets' } };
  }

  bets() {
    return this.ctx.inputs(this.key('bet'));
  }

  key(name) {
    return `${name}-${this.round}`;
  }

  render(view) {
    if (this.phase === 'bets') return this.renderBets(view);
    if (this.phase === 'race') return this.renderRace();
    return this.renderResult(view);
  }

  renderScreen(view) {
    if (this.phase !== 'bets') return this.render(view);
    return [
      this.oddsBoard(),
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
        h('span', { class: 'odds-board__odds' }, this.oddsLabel(reindeer)),
        h('span', { class: 'muted small' }, reindeer.note),
      )));
  }

  oddsLabel(reindeer) {
    return reindeer.odds === 1 ? 'Pays 1×' : `Pays ${reindeer.odds}×`;
  }

  betList() {
    const entries = Object.entries(this.bets());
    if (!entries.length) return null;
    return h('ul', { class: 'bet-list' }, entries.map(([playerId, bet]) => {
      const player = this.ctx.player(playerId);
      const reindeer = findReindeer(bet.reindeer);
      if (!player || !reindeer) return null;
      return h('li', { class: 'bet-list__item', style: `--lane: ${reindeer.color}` },
        h('span', {}, player.avatar, ' ', player.name),
        h('span', { class: 'bet-list__bet' }, `🍺 ${bet.sips} on ${reindeer.name}`),
      );
    }));
  }

  renderBets(view) {
    const { ctx } = this;
    return [
      PromptCard({
        text: 'Place your bets!',
        detail: 'Lose and you drink your bet. Win and you hand out your bet × the odds.',
        size: 'large',
      }),
      view.slot(() => ctx.me && this.betPicker(ctx.meId)),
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
      h('span', { class: 'runner-option__odds' }, this.oddsLabel(reindeer)))));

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

  renderRace() {
    return [
      RaceTrack({
        runners: REINDEER,
        events: this.state.events,
        startAt: this.state.startAt,
        stepMs: STEP_MS,
        length: TRACK_LENGTH,
      }),
      h('div', { class: 'race-bets' }, this.betList()),
    ];
  }

  renderResult(view) {
    const { ctx } = this;
    const winner = findReindeer(this.state.winner);
    const { ranked } = standingsFrom(this.state.events ?? [], REINDEER);
    return [
      h('section', { class: 'winner-card', style: `--lane: ${winner.color}` },
        h('p', { class: 'winner-card__label' }, 'And the winner is…'),
        h('p', { class: 'winner-card__deer', 'aria-hidden': 'true' }, winner.emoji),
        h('p', { class: 'winner-card__name' }, winner.name),
        h('p', { class: 'muted small' }, this.oddsLabel(winner)),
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

  hostUpdate() {
    if (this.phase === 'race' && serverNow() >= this.state.endsAt) this.finish();
  }

  startRace() {
    const placed = Object.values(this.bets()).filter((bet) => bet.reindeer);
    if (!placed.length) return showToast('Nobody has bet on a reindeer yet');
    this.transition(() => {
      const { events, winner } = simulateRace();
      const startAt = serverNow() + COUNTDOWN_MS;
      return {
        game: {
          phase: 'race',
          events,
          winner,
          startAt,
          endsAt: startAt + events.length * STEP_MS + FINISH_PAUSE_MS,
        },
      };
    });
  }

  finish() {
    this.transition(() => {
      const winner = findReindeer(this.state.winner);
      const entries = Object.entries(this.bets())
        .filter(([, bet]) => bet.reindeer)
        .map(([playerId, bet]) => (bet.reindeer === winner.id
          ? cheer(playerId, `Won! Hand out ${bet.sips * winner.odds} sips`)
          : penalize(playerId, bet.sips, `Bet on ${findReindeer(bet.reindeer)?.name}`)));
      return this.withOutcome({ phase: 'result' }, entries);
    });
  }

  nextRace() {
    this.transition(() => ({
      game: { phase: 'bets', round: this.round + 1, events: null, winner: null, startAt: null, endsAt: null, outcome: null },
    }));
  }
}
