import { Screen } from '../core/Screen.js';
import { h } from '../core/dom.js';
import { listPlayers } from '../core/room.js';
import { joinUrl, screenUrl } from '../core/urls.js';
import { MAX_PLAYERS, MIN_PLAYERS } from '../config/constants.js';
import { GAMES } from '../games/registry.js';
import { Button } from '../components/Button.js';
import { Card } from '../components/Card.js';
import { GameCard } from '../components/GameCard.js';
import { PlayerList } from '../components/PlayerList.js';
import { QrCode } from '../components/QrCode.js';
import { Toggle } from '../components/Toggle.js';
import { ActiveRules } from '../components/ActiveRules.js';
import { showToast } from '../components/Toast.js';
import { GameError } from '../games/GameContext.js';

const DRINKING_NOTE = 'Sips, never shots. Any drink counts.';

export class LobbyScreen extends Screen {
  mount() {
    this.showQr = null;
    this.render(h('p', { class: 'muted center' }, 'Connecting…'));
    this.onCleanup(this.app.connection.subscribe((room) => this.update(room)));
  }

  get connection() {
    return this.app.connection;
  }

  update(room) {
    const me = this.connection.me;
    if (!room || !me) return;

    const isHost = this.connection.isHost;
    this.showQr ??= isHost;

    this.render(
      this.renderHeader(room, me),
      ActiveRules({ rules: this.app.ctx.adventRules }),
      this.renderInvite(room),
      this.renderPlayers(room, me, isHost),
      this.renderHouseRules(room, isHost),
      this.renderGames(isHost),
      this.renderFooter(room, isHost),
    );
  }

  renderHeader(room, me) {
    return h('header', { class: 'lobby-header' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Room code'),
        h('p', { class: 'room-code' }, room.code),
      ),
      h('span', { class: 'lobby-header__me' }, me.avatar, ' ', me.name),
    );
  }

  renderInvite(room) {
    const toggle = Button({
      label: this.showQr ? 'Hide' : 'Show QR',
      variant: 'ghost',
      size: 'small',
      onClick: () => {
        this.showQr = !this.showQr;
        this.update(this.connection.room);
      },
    });

    return Card({ title: 'Invite friends', action: toggle, className: 'invite' },
      this.showQr && QrCode({ text: joinUrl(room.code) }),
      this.showQr && h('p', { class: 'muted small invite__link' }, joinUrl(room.code)),
      !this.showQr && h('p', { class: 'muted small' }, 'Friends can scan the QR code or enter the room code.'),
    );
  }

  renderPlayers(room, me, isHost) {
    const players = listPlayers(room);
    return Card({ title: `Players (${players.length}/${MAX_PLAYERS})` },
      PlayerList({
        players,
        hostId: room.hostId,
        meId: me.id,
        onRemove: isHost ? (player) => this.removePlayer(player) : null,
      }),
      players.length < MIN_PLAYERS && h('p', { class: 'muted small' }, `Most games need at least ${MIN_PLAYERS} players.`),
    );
  }

  renderHouseRules(room, isHost) {
    const drinkingMode = Boolean(room.settings?.drinkingMode);

    if (isHost) {
      return Card({ title: 'House rules' },
        Toggle({
          label: '🍺 Drinking Mode',
          description: `Penalties are sips instead of lost points. ${DRINKING_NOTE}`,
          checked: drinkingMode,
          onChange: (value) => this.connection.updateSettings({ drinkingMode: value }),
        }),
      );
    }

    return Card({ title: 'House rules' },
      h('div', { class: 'house-rule' },
        h('span', { class: 'house-rule__emoji' }, drinkingMode ? '🍺' : '🏆'),
        h('span', {}, drinkingMode ? 'Drinking Mode is on' : 'Points only tonight'),
      ),
      drinkingMode && h('p', { class: 'muted small' }, DRINKING_NOTE),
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

  renderFooter(room, isHost) {
    if (!isHost) {
      return h('div', { class: 'lobby-footer' },
        Button({ label: 'Leave party', variant: 'ghost', onClick: () => this.leave() }),
      );
    }

    return h('div', { class: 'lobby-footer' },
      Button({ label: '🏆 Show final scores', onClick: () => this.selectGame({ id: 'finale', ready: true }) }),
      Button({
        label: '📺 Open TV view',
        variant: 'secondary',
        onClick: () => window.open(screenUrl(room.code), '_blank', 'noopener'),
      }),
      h('p', { class: 'muted small center' }, 'Open this on a laptop or smart TV browser to show the QR code and players on a big screen.'),
      Button({ label: 'End party', variant: 'danger', onClick: () => this.endParty() }),
    );
  }

  async selectGame(game) {
    if (!game.ready) return showToast(`${game.emoji} ${game.title} is coming soon!`);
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
