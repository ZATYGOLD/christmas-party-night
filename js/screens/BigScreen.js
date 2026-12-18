import { Screen } from '../core/Screen.js';
import { h, cx } from '../core/dom.js';
import { RoomConnection, listPlayers } from '../core/room.js';
import { joinUrl } from '../core/urls.js';
import { keepScreenAwake } from '../core/wakeLock.js';
import { GameContext } from '../games/GameContext.js';
import { GameStage } from '../games/GameStage.js';
import { MODES } from '../games/registry.js';
import { DRINKING_NOTE } from '../config/constants.js';
import { ActiveRules } from '../components/ActiveRules.js';
import { Card } from '../components/Card.js';
import { QrCode } from '../components/QrCode.js';
import { SoundSwitch } from '../components/SoundSwitch.js';
import { sound } from '../core/sound.js';
import { showNewReactions } from '../core/reactions.js';
import { serverNow } from '../core/clock.js';
import { showRecap } from '../components/Recap.js';
import { announceArrival } from '../components/ArrivalBanner.js';

export class BigScreen extends Screen {
  static layout = 'wide';

  mount() {
    const connection = new RoomConnection(this.props.code).open({ presence: false });
    this.ctx = new GameContext(connection);
    this.stage = new GameStage(this.ctx, { mode: 'screen' });
    this.onCleanup(() => this.stage.reset());
    this.onCleanup(() => connection.close());
    this.onCleanup(connection.subscribe((room) => this.update(room)));
    keepScreenAwake();
    sound.enableByDefault();
    this.soundToggle = SoundSwitch();
    this.knownPlayers = null;
    this.recapsSeen = null;
    this.recapTimer = null;
    this.onCleanup(() => clearTimeout(this.recapTimer));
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

    this.announceNewPlayers(room);
    if (room.game) {
      showNewReactions(room, (id) => this.ctx.player(id));
      const result = this.stage.sync();
      if (result === 'rebuild') this.render(this.renderGame(room));
      if (result) this.queueRecap();
      return;
    }

    this.stage.reset();
    this.recapsSeen = null;
    this.render(this.renderLobby(room));
  }

  // Plays each round's replay once. A TV that opens mid-result doesn't replay what it missed.
  queueRecap() {
    const recap = this.stage.game.recap();
    const key = recap && `${this.ctx.game.startedAt}:${recap.key}`;
    if (!this.recapsSeen) {
      this.recapsSeen = new Set(key ? [key] : []);
      return;
    }
    if (!key || this.recapsSeen.has(key)) return;
    this.recapsSeen.add(key);
    clearTimeout(this.recapTimer);
    this.recapTimer = setTimeout(() => showRecap(recap.build()), Math.max(0, (recap.at ?? 0) - serverNow()));
  }

  renderGame(room) {
    const { view, entry } = this.stage;
    return h('div', { class: 'tv' },
      h('main', { class: 'tv__main' },
        h('div', { class: 'tv__heading' },
          h('h1', { class: 'tv__title' }, entry.emoji, ' ', entry.title),
          h('span', { class: `badge badge--${entry.mode}` }, MODES[entry.mode]),
        ),
        view.slot(() => this.stage.game.lastCallTimer()),
        this.stage.renderGame(),
      ),
      h('aside', { class: 'tv__sidebar' },
        h('section', { class: 'card tv__join' },
          QrCode({ text: joinUrl(room.code) }),
          h('p', { class: 'small' }, 'Scan to join, or enter'),
          h('p', { class: 'room-code' }, room.code),
        ),
        this.soundToggle,
        view.slot(() => ActiveRules({ rules: this.ctx.houseRules })),
        h('section', { class: 'card stack' },
          h('h2', { class: 'card__title' }, 'At the party'),
          view.slot(() => h('div', { class: 'tv__roster' }, this.ctx.players.map((player) =>
            h('span', { class: 'tv__roster-player', title: player.name }, player.avatar, h('small', {}, player.name))))),
        ),
      ),
    );
  }

  announceNewPlayers(room) {
    const players = listPlayers(room);
    if (this.knownPlayers) players.filter((player) => !this.knownPlayers.has(player.id)).forEach(announceArrival);
    this.knownPlayers = new Set(players.map((player) => player.id));
  }

  renderLobby(room) {
    const players = listPlayers(room);

    return h('div', { class: 'big-screen' },
      Card({ className: 'big-screen__join' },
        h('h1', { class: 'title' }, 'Christmas Party Night'),
        QrCode({ text: joinUrl(room.code) }),
        h('p', { class: 'small' }, 'Scan with your phone camera, or go to the site and enter'),
        h('p', { class: 'room-code room-code--xl' }, room.code),
        h('span', { class: 'badge badge--red' }, `🍺 ${DRINKING_NOTE}`),
      ),
      h('section', { class: 'big-screen__players' },
        h('h2', {}, `${players.length} ${players.length === 1 ? 'player' : 'players'} at the party`),
        ActiveRules({ rules: room.rules }),
        h('ul', { class: 'big-roster' }, players.map((player) =>
          h('li', { class: cx('big-roster__player', !player.online && 'is-offline') },
            h('span', { class: 'big-roster__avatar' }, player.avatar),
            h('span', {}, player.name),
            player.phoneFree && h('span', { class: 'badge' }, '📵 No phone'),
          ),
        )),
        h('p', { class: 'tv-hint' }, '✍️ While you wait, tap Prompts at the top of your phone and write your own “most likely to…” and truth questions.'),
        h('p', { class: 'muted' }, 'Waiting for the host to pick a game…'),
        this.soundToggle,
      ),
    );
  }
}
