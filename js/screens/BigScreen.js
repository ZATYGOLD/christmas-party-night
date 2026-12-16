import { Screen } from '../core/Screen.js';
import { h, cx } from '../core/dom.js';
import { RoomConnection, listPlayers } from '../core/room.js';
import { joinUrl } from '../core/urls.js';
import { findGame } from '../games/registry.js';
import { keepScreenAwake } from '../core/wakeLock.js';
import { Card } from '../components/Card.js';
import { QrCode } from '../components/QrCode.js';

export class BigScreen extends Screen {
  static layout = 'wide';

  mount() {
    const connection = new RoomConnection(this.props.code).open({ presence: false });
    this.onCleanup(() => connection.close());
    this.onCleanup(connection.subscribe((room) => this.update(room)));
    keepScreenAwake();
  }

  update(room) {
    if (!room) {
      return this.render(Card({ className: 'center' },
        h('h1', { class: 'title' }, 'No party here'),
        h('p', { class: 'muted' }, `There's no party with code ${this.props.code}.`),
      ));
    }

    const players = listPlayers(room);
    const drinkingMode = Boolean(room.settings?.drinkingMode);

    this.render(h('div', { class: 'big-screen' },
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
        h('ul', { class: 'big-roster' }, players.map((player) =>
          h('li', { class: cx('big-roster__player', !player.online && 'is-offline') },
            h('span', { class: 'big-roster__avatar' }, player.avatar),
            h('span', {}, player.name),
            player.phoneFree && h('span', { class: 'badge' }, '📵 No phone'),
          ),
        )),
        h('p', { class: 'muted' }, this.statusText(room)),
      ),
    ));
  }

  statusText(room) {
    const game = room.game && findGame(room.game.id);
    return game
      ? `${game.emoji} Playing ${game.title}. Scan the code to jump in!`
      : 'Waiting for the host to pick a game…';
  }
}
