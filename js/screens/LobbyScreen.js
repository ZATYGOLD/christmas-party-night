import { Screen } from '../core/Screen.js';
import { View } from '../core/View.js';
import { h } from '../core/dom.js';
import { RoomError, listPlayers } from '../core/room.js';
import { joinUrl, screenUrl } from '../core/urls.js';
import { DRINKING_NOTE, MAX_PLAYERS, MIN_PLAYERS } from '../config/constants.js';
import { GAMES } from '../games/registry.js';
import { GameError } from '../games/GameContext.js';
import { ActiveRules } from '../components/ActiveRules.js';
import { AddPlayerForm } from '../components/AddPlayerForm.js';
import { Button } from '../components/Button.js';
import { Card } from '../components/Card.js';
import { GameCard } from '../components/GameCard.js';
import { PlayerList } from '../components/PlayerList.js';
import { TopBar } from '../components/TopBar.js';
import { QrCode } from '../components/QrCode.js';
import { showToast } from '../components/Toast.js';

export class LobbyScreen extends Screen {
  mount() {
    this.showQr = null;
    this.builtForHost = null;
    this.view = null;
    this.render(h('p', { class: 'muted center' }, 'Connecting…'));
    this.onCleanup(this.app.connection.subscribe((room) => this.update(room)));
  }

  get connection() {
    return this.app.connection;
  }

  get room() {
    return this.connection.room;
  }

  update(room) {
    if (!room || !this.connection.me) return;

    const isHost = this.connection.isHost;
    if (this.builtForHost !== isHost) {
      this.builtForHost = isHost;
      this.showQr ??= isHost;
      this.view = new View();
      this.render(this.build(isHost));
    } else {
      this.view.refresh();
    }
  }

  build(isHost) {
    const { view } = this;
    return [
      TopBar({ code: this.room.code, onPrompts: () => this.app.openPrompts() }),
      this.renderHeader(isHost),
      view.slot(() => ActiveRules({ rules: this.app.ctx.houseRules })),
      view.slot(() => this.renderInvite()),
      Card({ title: 'Players' },
        view.slot(() => this.renderPlayers(isHost)),
        isHost && AddPlayerForm({ onAdd: (player) => this.addPhoneFreePlayer(player) }),
      ),
      this.renderDrinkingNote(),
      isHost && view.slot(() => this.renderLastCall()),
      this.renderGames(isHost),
      this.renderFooter(isHost),
    ];
  }

  renderHeader(isHost) {
    return h('header', { class: 'lobby-header' },
      h('h1', { class: 'title title--small' }, 'Christmas Party Night'),
      h('p', { class: 'muted' }, isHost ? 'Pick a game once everyone’s here.' : 'Hang tight. The host picks the games.'),
    );
  }

  renderInvite() {
    const { code } = this.room;
    const toggle = Button({
      label: this.showQr ? 'Hide' : 'Show QR',
      variant: 'ghost',
      size: 'small',
      onClick: () => {
        this.showQr = !this.showQr;
        this.view.refresh();
      },
    });

    return Card({ title: 'Invite friends', action: toggle, className: 'invite' },
      this.showQr && QrCode({ text: joinUrl(code) }),
      this.showQr && h('p', { class: 'muted small invite__link' }, joinUrl(code)),
      !this.showQr && h('p', { class: 'muted small' }, 'Friends can scan the QR code or enter the room code. They can join any time, even mid-game.'),
    );
  }

  renderPlayers(isHost) {
    const players = listPlayers(this.room);
    return [
      h('p', { class: 'muted small' }, `${players.length} of ${MAX_PLAYERS} players`),
      PlayerList({
        players,
        hostId: this.room.hostId,
        meId: this.connection.playerId,
        onRemove: isHost ? (player) => this.removePlayer(player) : null,
      }),
      players.length < MIN_PLAYERS && h('p', { class: 'muted small' }, `Games need at least ${MIN_PLAYERS} players.`),
    ];
  }

  renderDrinkingNote() {
    return h('div', { class: 'house-rule' },
      h('span', { class: 'house-rule__emoji' }, '🍺'),
      h('span', { class: 'muted small' }, DRINKING_NOTE),
    );
  }

  renderLastCall() {
    const { ctx } = this.app;
    const on = ctx.lastCallOn;
    return h('label', { class: 'setting' },
      h('span', { class: 'setting__text' },
        h('strong', {}, '⏱ Last call'),
        h('span', { class: 'muted small' }, 'A 30-second limit on votes and answers, so nobody stalls the game.')),
      h('input', { type: 'checkbox', class: 'setting__switch', checked: on, onchange: (event) => ctx.setLastCall(event.target.checked) }));
  }

  renderGames(isHost) {
    return Card({ title: "Tonight's games" },
      h('div', { class: 'game-grid' }, GAMES.map((game) =>
        GameCard({ game, onSelect: isHost ? (selected) => this.selectGame(selected) : null }),
      )),
    );
  }

  renderFooter(isHost) {
    if (!isHost) {
      return h('div', { class: 'lobby-footer' },
        Button({ label: 'Leave party', variant: 'ghost', onClick: () => this.leave() }),
      );
    }

    return h('div', { class: 'lobby-footer' },
      Button({
        label: '📺 Open TV view',
        variant: 'secondary',
        onClick: () => window.open(screenUrl(this.room.code), '_blank', 'noopener'),
      }),
      h('p', { class: 'muted small center' }, 'Open this on a laptop or smart TV browser to show the QR code and players on a big screen.'),
      Button({ label: 'End party', variant: 'danger', onClick: () => this.endParty() }),
    );
  }

  async addPhoneFreePlayer(player) {
    try {
      await this.connection.addPhoneFreePlayer(player);
      showToast(`${player.avatar} ${player.name} joined without a phone`);
      return null;
    } catch (error) {
      if (!(error instanceof RoomError)) console.error(error);
      return error instanceof RoomError ? error.message : 'Could not add the player. Try again.';
    }
  }

  async selectGame(game) {
    if (this.starting) return;
    this.starting = true;
    try {
      await this.app.ctx.startGame(game.id);
    } catch (error) {
      if (!(error instanceof GameError)) console.error(error);
      showToast(error instanceof GameError ? error.message : 'Could not start the game. Try again.');
    } finally {
      this.starting = false;
    }
  }

  removePlayer(player) {
    if (confirm(`Remove ${player.name} from the party?`)) this.connection.removePlayer(player.id);
  }

  leave() {
    if (confirm('Leave the party?')) this.app.leave();
  }

  endParty() {
    if (confirm('End the party for everyone?')) this.app.endParty();
  }
}
