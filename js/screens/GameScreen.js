import { Screen } from '../core/Screen.js';
import { View } from '../core/View.js';
import { h } from '../core/dom.js';
import { formatPoints } from '../core/scoring.js';
import { findGame } from '../games/registry.js';
import { ActiveRules } from '../components/ActiveRules.js';
import { Button } from '../components/Button.js';
import { InvitePanel } from '../components/InvitePanel.js';

const TICK_INTERVAL = 1000;

export class GameScreen extends Screen {
  mount() {
    this.ctx = this.app.ctx;
    this.game = null;
    this.gameSession = null;
    this.renderKey = null;
    this.view = null;
    this.showInvite = false;

    this.onCleanup(this.app.connection.subscribe(() => this.update()));
    const timer = setInterval(() => this.tick(), TICK_INTERVAL);
    this.onCleanup(() => clearInterval(timer));
  }

  update() {
    const state = this.ctx.game;
    const entry = state && findGame(state.id);
    if (!entry) return;

    if (this.gameSession !== state.startedAt) {
      this.gameSession = state.startedAt;
      this.entry = entry;
      this.game = new entry.Game(this.ctx);
      this.renderKey = null;
    }

    const key = this.game.renderKey();
    if (key !== this.renderKey) {
      this.renderKey = key;
      this.view = new View();
      this.render(this.view.slot(() => this.renderHeader()), this.game.render(this.view));
      window.scrollTo(0, 0);
    } else {
      this.view.refresh();
    }

    if (this.ctx.isHost) this.game.hostUpdate();
  }

  tick() {
    if (this.ctx.isHost && this.ctx.game && this.game) this.game.hostUpdate();
  }

  renderHeader() {
    const { me, isHost } = this.ctx;
    return h('header', { class: 'game-header' },
      h('div', { class: 'game-header__row' },
        h('h1', { class: 'game-header__title' }, this.entry.emoji, ' ', this.entry.title),
        me && h('span', { class: 'game-header__me' }, me.avatar, ' ', formatPoints(me.score)),
      ),
      ActiveRules({ rules: this.ctx.adventRules }),
      h('div', { class: 'game-header__actions' },
        Button({ label: this.showInvite ? '✕ Close invite' : '➕ Invite', variant: 'ghost', size: 'small', onClick: () => this.toggleInvite() }),
        isHost && Button({ label: '↩ Back to lobby', variant: 'ghost', size: 'small', onClick: () => this.endGame() }),
      ),
      this.showInvite && InvitePanel({ code: this.ctx.room.code }),
    );
  }

  toggleInvite() {
    this.showInvite = !this.showInvite;
    this.view.refresh();
  }

  endGame() {
    if (confirm('End this game and go back to the lobby?')) this.ctx.endGame();
  }
}
