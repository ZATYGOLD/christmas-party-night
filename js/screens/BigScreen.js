import { Screen } from '../core/Screen.js';
import { h, cx } from '../core/dom.js';
import { RoomConnection, listPlayers } from '../core/room.js';
import { joinUrl } from '../core/urls.js';
import { keepScreenAwake } from '../core/wakeLock.js';
import { GameContext } from '../games/GameContext.js';
import { GameStage } from '../games/GameStage.js';
import { ActiveRules } from '../components/ActiveRules.js';
import { Card } from '../components/Card.js';
import { Leaderboard } from '../components/Leaderboard.js';
import { QrCode } from '../components/QrCode.js';

export class BigScreen extends Screen {
  static layout = 'wide';

  mount() {
    const connection = new RoomConnection(this.props.code).open({ presence: false });
    this.ctx = new GameContext(connection);
    this.stage = new GameStage(this.ctx, { mode: 'screen' });
    this.onCleanup(() => connection.close());
    this.onCleanup(connection.subscribe((room) => this.update(room)));
    keepScreenAwake();
    document.documentElement.classList.add('is-tv');
    this.onCleanup(() => document.documentElement.classList.remove('is-tv'));
  }

  update(room) {
    if (!room) {
      this.stage.reset();
      return this.render(Card({ className: 'center' },
        h('h1', { class: 'title' }, 'No party here'),
        h('p', { class: 'muted' }, `There's no party with code ${this.props.code}.`),
      ));
    }

    if (room.game) {
      if (this.stage.sync() === 'rebuild') this.render(this.renderGame(room));
      return;
    }

    this.stage.reset();
    this.render(this.renderLobby(room));
  }

  renderGame(room) {
    const { view, entry } = this.stage;
    return h('div', { class: 'tv' },
      h('main', { class: 'tv__main' },
        h('h1', { class: 'tv__title' }, entry.emoji, ' ', entry.title),
        this.stage.renderGame(),
      ),
      h('aside', { class: 'tv__sidebar' },
        h('section', { class: 'card tv__join' },
          QrCode({ text: joinUrl(room.code) }),
          h('p', { class: 'eyebrow' }, 'Scan to join'),
          h('p', { class: 'room-code' }, room.code),
        ),
        view.slot(() => ActiveRules({ rules: this.ctx.adventRules })),
        h('section', { class: 'card stack' },
          h('h2', { class: 'card__title' }, 'Scores'),
          view.slot(() => Leaderboard({ players: this.ctx.players, compact: true })),
        ),
      ),
    );
  }

  renderLobby(room) {
    const players = listPlayers(room);
    const drinkingMode = Boolean(room.settings?.drinkingMode);

    return h('div', { class: 'big-screen' },
      Card({ className: 'big-screen__join' },
        h('h1', { class: 'title' }, 'Christmas Party Night'),
        QrCode({ text: joinUrl(room.code) }),
        h('p', { class: 'eyebrow' }, 'Scan to join · Room code'),
        h('p', { class: 'room-code room-code--xl' }, room.code),
        h('span', { class: cx('badge', drinkingMode ? 'badge--red' : 'badge--gold') },
          drinkingMode ? '🍺 Drinking Mode' : '🏆 Points only'),
      ),
      h('section', { class: 'big-screen__players' },
        h('h2', {}, `${players.length} ${players.length === 1 ? 'player' : 'players'} at the party`),
        ActiveRules({ rules: room.advent?.rules }),
        h('ul', { class: 'big-roster' }, players.map((player) =>
          h('li', { class: cx('big-roster__player', !player.online && 'is-offline') },
            h('span', { class: 'big-roster__avatar' }, player.avatar),
            h('span', {}, player.name),
            player.phoneFree && h('span', { class: 'badge' }, '📵 No phone'),
          ),
        )),
        h('p', { class: 'muted' }, 'Waiting for the host to pick a game…'),
      ),
    );
  }
}
