import { scoreDeltas } from '../core/scoring.js';
import { MIN_PLAYERS } from '../config/constants.js';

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

  hostUpdate() {}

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
    const { drinkingMode } = this.ctx;
    return {
      game: { ...game, outcome: { entries, drinkingMode } },
      scores: scoreDeltas(entries, drinkingMode),
    };
  }

  nextStep() {
    return (this.state.step ?? 0) + 1;
  }

  restart() {
    return this.ctx.startGame(this.state.id);
  }
}
