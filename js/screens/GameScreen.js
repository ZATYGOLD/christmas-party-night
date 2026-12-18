import { Screen } from '../core/Screen.js';
import { h } from '../core/dom.js';
import { GameStage } from '../games/GameStage.js';
import { MODES } from '../games/registry.js';
import { ActiveRules } from '../components/ActiveRules.js';
import { Button } from '../components/Button.js';
import { InvitePanel } from '../components/InvitePanel.js';
import { TopBar } from '../components/TopBar.js';
import { ReactionBar } from '../components/ReactionBar.js';
import { HostRemote } from '../components/HostRemote.js';

const TICK_INTERVAL = 1000;

export class GameScreen extends Screen {
  mount() {
    this.ctx = this.app.ctx;
    this.stage = new GameStage(this.ctx);
    this.showInvite = false;

    this.onCleanup(this.app.connection.subscribe(() => this.update()));
    this.onCleanup(() => this.stage.reset());
    const timer = setInterval(() => this.tick(), TICK_INTERVAL);
    this.onCleanup(() => clearInterval(timer));
  }

  update() {
    const result = this.stage.sync();
    if (!result) return;

    if (result === 'rebuild') {
      const { view, game } = this.stage;
      this.render(
        TopBar({ code: this.ctx.room.code, onPrompts: () => this.app.openPrompts() }),
        view.slot(() => this.renderHeader()),
        view.slot(() => game.lastCallTimer()),
        this.stage.renderGame(),
        h('div', { class: 'dock' },
          game.renderDock(view),
          view.slot(() => this.ctx.isHost && this.renderRemote()),
          ReactionBar({ onReact: (emoji) => this.app.connection.react(emoji) }),
        ),
      );
      window.scrollTo(0, 0);
    }
    if (this.ctx.isHost) this.stage.game.hostTick();
  }

  tick() {
    if (this.ctx.isHost && this.ctx.game && this.stage.game) this.stage.game.hostTick();
  }

  renderRemote() {
    const actions = this.stage.game.hostActions() ?? {};
    return HostRemote({ ...actions, extras: [this.ctx.lastCallSwitch(), ...(actions.extras ?? [])] });
  }

  renderHeader() {
    const { isHost } = this.ctx;
    const { entry } = this.stage;
    return h('header', { class: 'game-header' },
      h('div', { class: 'game-header__row' },
        h('h1', { class: 'game-header__title' }, h('span', { 'aria-hidden': 'true' }, entry.emoji), ' ', entry.title),
        h('span', { class: `badge badge--${entry.mode}` }, MODES[entry.mode]),
      ),
      ActiveRules({ rules: this.ctx.houseRules }),
      h('div', { class: 'game-header__actions' },
        Button({ label: this.showInvite ? '✕ Close invite' : '➕ Invite', variant: 'ghost', size: 'small', onClick: () => this.toggleInvite() }),
        isHost && Button({ label: '↩ Back to lobby', variant: 'ghost', size: 'small', onClick: () => this.endGame() }),
      ),
      this.showInvite && InvitePanel({ code: this.ctx.room.code }),
    );
  }

  toggleInvite() {
    this.showInvite = !this.showInvite;
    this.stage.view.refresh();
  }

  endGame() {
    if (confirm('End this game and go back to the lobby?')) this.ctx.endGame();
  }
}
