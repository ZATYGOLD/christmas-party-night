import { Screen } from '../core/Screen.js';
import { View } from '../core/View.js';
import { h } from '../core/dom.js';
import { RoomError, listPlayers } from '../core/room.js';
import { PROMPT_TYPES, cleanNaughtyPrompt, cleanTruth } from '../core/prompts.js';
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
import { PromptForm } from '../components/PromptForm.js';
import { SoundToggle } from '../components/SoundToggle.js';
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
      view.slot(() => this.renderHeader()),
      h('div', { class: 'lobby-tools' }, SoundToggle()),
      view.slot(() => ActiveRules({ rules: this.app.ctx.houseRules })),
      view.slot(() => this.renderInvite()),
      Card({ title: 'Players' },
        view.slot(() => this.renderPlayers(isHost)),
        isHost && AddPlayerForm({ onAdd: (player) => this.addPhoneFreePlayer(player) }),
      ),
      this.renderDrinkingNote(),
      PromptForm({ onAdd: (type, text) => this.addPrompt(type, text) }),
      view.slot(() => this.renderPromptCount()),
      this.renderGames(isHost),
      this.renderFooter(isHost),
    ];
  }

  renderHeader() {
    const { me } = this.connection;
    return h('header', { class: 'lobby-header' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Room code'),
        h('p', { class: 'room-code' }, this.room.code),
      ),
      h('span', { class: 'lobby-header__me' }, me.avatar, ' ', me.name),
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

  renderPromptCount() {
    const count = Object.keys(this.room.prompts ?? {}).length;
    return count > 0 && h('p', { class: 'muted small center' }, `🎁 ${count} guest prompt${count === 1 ? '' : 's'} added so far`);
  }

  async addPrompt(type, text) {
    const cleaned = type === PROMPT_TYPES.naughty ? cleanNaughtyPrompt(text) : cleanTruth(text);
    if (cleaned.length < 3) return 'Write a bit more!';
    try {
      await this.connection.addPrompt(type, cleaned);
      return null;
    } catch (error) {
      console.error(error);
      return 'Could not add it. Try again.';
    }
  }

  renderDrinkingNote() {
    return h('div', { class: 'house-rule' },
      h('span', { class: 'house-rule__emoji' }, '🍺'),
      h('span', { class: 'muted small' }, DRINKING_NOTE),
    );
  }

  renderGames(isHost) {
    return Card({ title: "Tonight's games" },
      !isHost && h('p', { class: 'muted small' }, 'The host picks the next game.'),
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
