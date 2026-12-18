import { MIN_PLAYERS } from '../config/constants.js';
import { deadline, serverNow } from '../core/clock.js';
import { ProxyPanel } from '../components/ProxyPanel.js';
import { LAST_CALL_SECONDS, LastCall } from '../components/LastCall.js';

export class Game {
  static minPlayers = MIN_PLAYERS;

  static async setup() {
    return { game: { phase: 'start' } };
  }

  #lockedKey = null;
  #expiredCall = null;
  #timer = { id: null, el: null };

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

  // Controls pinned to the bottom of the phone, above the reactions.
  renderDock() {
    return null;
  }

  // What the host's Next button does right now: { next: { label, onClick } | null, waiting, extras }.
  hostActions() {
    return null;
  }

  // The input the game is waiting on, if a last-call limit can end the wait: { key, onExpire }.
  lastCall() {
    return null;
  }

  // A short TV replay of the round's key moment: { key, at?, build: () => ({ title, body }) }. Shown once per key.
  recap() {
    return null;
  }

  // Host only: called on every room update and once a second.
  hostTick() {
    if (this.updateLastCall()) return;
    this.hostUpdate();
  }

  activeLastCall() {
    const call = this.ctx.lastCallOn ? this.lastCall() : null;
    const current = this.state.lastCall;
    return call && current?.key === call.key ? { ...call, endsAt: current.endsAt } : null;
  }

  // Starts the timer when a new wait begins and ends the wait when it runs out.
  updateLastCall() {
    const call = this.ctx.lastCallOn ? this.lastCall() : null;
    if (!call) return false;
    if (this.state.lastCall?.key !== call.key) {
      this.transition(() => ({ game: { lastCall: { key: call.key, endsAt: deadline(LAST_CALL_SECONDS) }, step: this.nextStep() } }));
      return true;
    }
    if (serverNow() >= this.state.lastCall.endsAt && this.#expiredCall !== call.key) {
      this.#expiredCall = call.key;
      call.onExpire();
      return true;
    }
    return false;
  }

  // The same timer element is reused while the wait lasts, so its ticking doesn't restart.
  lastCallTimer() {
    const active = this.activeLastCall();
    if (!active) return null;
    const id = `${active.key}:${active.endsAt}`;
    if (this.#timer.id !== id) this.#timer = { id, el: LastCall({ endsAt: active.endsAt, label: active.label }) };
    return this.#timer.el;
  }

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
