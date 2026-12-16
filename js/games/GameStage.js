import { View } from '../core/View.js';
import { findGame } from './registry.js';

// Keeps one Game instance per started game and decides when a phase needs a full re-render.
export class GameStage {
  #session = null;
  #renderKey = null;

  constructor(ctx, { mode = 'phone' } = {}) {
    this.ctx = ctx;
    this.mode = mode;
    this.game = null;
    this.entry = null;
    this.view = null;
  }

  // Returns 'rebuild' when the caller should render a fresh frame, 'refreshed' when slots were updated,
  // or null when no game is running.
  sync() {
    const state = this.ctx.game;
    const entry = state && findGame(state.id);
    if (!entry) {
      this.reset();
      return null;
    }

    if (this.#session !== state.startedAt) {
      this.#session = state.startedAt;
      this.entry = entry;
      this.game = new entry.Game(this.ctx);
      this.#renderKey = null;
    }

    const key = this.game.renderKey();
    if (key === this.#renderKey) {
      this.view.refresh();
      return 'refreshed';
    }
    this.#renderKey = key;
    this.view = new View();
    return 'rebuild';
  }

  renderGame() {
    return this.mode === 'screen' ? this.game.renderScreen(this.view) : this.game.render(this.view);
  }

  reset() {
    this.#session = null;
    this.#renderKey = null;
    this.game = null;
    this.view = null;
  }
}
