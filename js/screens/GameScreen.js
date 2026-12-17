import { Screen } from '../core/Screen.js';
import { h } from '../core/dom.js';
import { GameStage } from '../games/GameStage.js';
import { MODES } from '../games/registry.js';
import { ActiveRules } from '../components/ActiveRules.js';
import { Button } from '../components/Button.js';
import { InvitePanel } from '../components/InvitePanel.js';
import { SoundToggle } from '../components/SoundToggle.js';

const TICK_INTERVAL = 1000;

export class GameScreen extends Screen {
  mount() {
    this.ctx = this.app.ctx;
    this.stage = new GameStage(this.ctx);
    this.showInvite = false;
    this.soundToggle = SoundToggle();

    this.onCleanup(this.app.connection.subscribe(() => this.update()));
    const timer = setInterval(() => this.tick(), TICK_INTERVAL);
    this.onCleanup(() => clearInterval(timer));
  }

  update() {
    const result = this.stage.sync();
    if (!result) return;

    if (result === 'rebuild') {
      this.render(this.stage.view.slot(() => this.renderHeader()), this.stage.renderGame());
      window.scrollTo(0, 0);
    }
    if (this.ctx.isHost) this.stage.game.hostUpdate();
  }

  tick() {
    if (this.ctx.isHost && this.ctx.game && this.stage.game) this.stage.game.hostUpdate();
  }

  renderHeader() {
    const { me, isHost } = this.ctx;
    const { entry } = this.stage;
    return h('header', { class: 'game-header' },
      h('div', { class: 'game-header__row' },
        h('h1', { class: 'game-header__title' }, entry.emoji, ' ', entry.title),
        me && h('span', { class: 'game-header__me' }, me.avatar, ' ', me.name),
      ),
      h('span', { class: 'badge game-header__mode' }, MODES[entry.mode]),
      ActiveRules({ rules: this.ctx.houseRules }),
      h('div', { class: 'game-header__actions' },
        Button({ label: this.showInvite ? '✕ Close invite' : '➕ Invite', variant: 'ghost', size: 'small', onClick: () => this.toggleInvite() }),
        this.soundToggle,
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
