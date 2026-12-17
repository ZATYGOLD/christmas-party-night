import { MIN_PLAYERS } from '../config/constants.js';
import { ProxyPanel } from '../components/ProxyPanel.js';

export class Game {
  static minPlayers = MIN_PLAYERS;

  static async setup() {
    return { game: { phase: 'start' } };
  }

  #lockedKey = null;

  constructor(ctx) {
    this.ctx = ctx;
  }

  get state() {
    return this.ctx.game;
  }

  get phase() {
    return this.state.phase;
  }

  get round() {
    return this.state.round ?? 0;
  }

  renderKey() {
    return `${this.phase}:${this.round}`;
  }

  transitionKey() {
    return `${this.renderKey()}:${this.state.step ?? 0}`;
  }

  render() {
    return null;
  }

  // Big-screen version of the current phase. Games override it for phases where the phone
  // version holds inputs or secrets; read-only phases reuse the phone layout.
  renderScreen(view) {
    return this.render(view);
  }

  hostUpdate() {}

  // Stops any timers the game started.
  dispose() {}

  // Sounds to play when the shared game state changes from prev to next.
  soundCues(prev, next) {
    const cues = [];
    if (prev.phase !== next.phase) cues.push('whoosh');
    if (!prev.outcome && next.outcome) {
      cues.push(next.outcome.entries?.some((entry) => entry.penalty > 0) ? 'glug' : 'fanfare');
    }
    return cues;
  }

  // Runs one host write per game step, however often room updates or ticks call it.
  async transition(build) {
    const key = this.transitionKey();
    if (this.#lockedKey === key) return;
    this.#lockedKey = key;
    try {
      const payload = await build();
      if (payload) await this.ctx.commit(payload);
    } catch (error) {
      this.#lockedKey = null;
      console.error(error);
    }
  }

  withOutcome(game, entries) {
    return { game: { ...game, outcome: { entries } } };
  }

  // Host-only controls for players without phones. rowFor(player) returns { control, status }.
  proxyPanel(rowFor, players = this.ctx.phoneFreePlayers, hint) {
    if (!this.ctx.isHost || !players.length) return null;
    return ProxyPanel({ rows: players.map((player) => ({ player, ...rowFor(player) })), hint });
  }

  nextStep() {
    return (this.state.step ?? 0) + 1;
  }

  restart() {
    return this.ctx.startGame(this.state.id);
  }
}
