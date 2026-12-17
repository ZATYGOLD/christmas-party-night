import { View } from '../core/View.js';
import { cue } from '../core/fx.js';
import { serverNow } from '../core/clock.js';
import { findGame } from './registry.js';

const JUST_STARTED_MS = 5000;

// Keeps one Game instance per started game and decides when a phase needs a full re-render.
export class GameStage {
  #session = null;
  #renderKey = null;
  #lastState = null;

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
      this.game?.dispose();
      this.game = new entry.Game(this.ctx);
      this.#renderKey = null;
      if (serverNow() - state.startedAt < JUST_STARTED_MS) cue('jingle');
    } else if (this.#lastState) {
      this.game.soundCues(this.#lastState, state).forEach((name) => cue(name));
    }
    this.#lastState = state;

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
    this.#lastState = null;
    this.#renderKey = null;
    this.game?.dispose();
    this.game = null;
    this.view = null;
  }
}
