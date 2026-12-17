import { isFirebaseConfigured } from './config/firebase-config.js';
import { Router } from './core/Router.js';
import { session } from './core/session.js';
import { startClock } from './core/clock.js';
import { sound } from './core/sound.js';
import { startGarland, startSnow } from './core/fx.js';
import { setRoomInUrl } from './core/urls.js';
import { keepScreenAwake } from './core/wakeLock.js';
import { RoomConnection, createRoom, isMember, isValidCode, joinRoom, normalizeCode } from './core/room.js';
import { GameContext } from './games/GameContext.js';
import { PROMPT_TYPES, cleanNaughtyPrompt, cleanTruth } from './core/prompts.js';
import { openPromptSheet } from './components/PromptSheet.js';
import { showNewReactions } from './core/reactions.js';
import { SetupScreen } from './screens/SetupScreen.js';
import { LandingScreen } from './screens/LandingScreen.js';
import { LobbyScreen } from './screens/LobbyScreen.js';
import { GameScreen } from './screens/GameScreen.js';
import { BigScreen } from './screens/BigScreen.js';

class App {
  connection = null;
  ctx = null;

  constructor(root) {
    this.router = new Router(root, this)
      .register('setup', SetupScreen)
      .register('landing', LandingScreen)
      .register('lobby', LobbyScreen)
      .register('game', GameScreen)
      .register('bigScreen', BigScreen);
  }

  get player() {
    const { playerId, name, avatar } = session.get();
    return { id: playerId, name, avatar };
  }

  async start() {
    if (!isFirebaseConfigured) return this.router.show('setup');
    startClock();

    const params = new URLSearchParams(location.search);
    const code = normalizeCode(params.get('room') ?? '');

    if (params.get('view') === 'screen' && isValidCode(code)) {
      return this.router.show('bigScreen', { code });
    }

    const { roomCode, playerId } = session.get();
    if (roomCode && (!code || code === roomCode) && await this.canResume(roomCode, playerId)) {
      return this.enter(roomCode);
    }

    session.update({ roomCode: null });
    this.router.show('landing', { code });
  }

  async canResume(code, playerId) {
    try {
      return await isMember(code, playerId);
    } catch {
      return false;
    }
  }

  async host(profile) {
    session.update(profile);
    sound.enableByDefault();
    const code = await createRoom(this.player);
    this.enter(code);
  }

  async join(code, profile) {
    session.update(profile);
    await joinRoom(code, this.player);
    this.enter(code);
  }

  enter(code) {
    session.update({ roomCode: code });
    this.connection = new RoomConnection(code, this.player.id).open();
    this.ctx = new GameContext(this.connection);
    this.connection.subscribe((room) => this.route(room));
    setRoomInUrl(code);
    keepScreenAwake();
  }

  route(room) {
    if (!room) return this.exitRoom('The host ended the party.');
    if (!this.connection.me) return this.exitRoom('You were removed from the party.');
    showNewReactions(room, (id) => this.ctx.player(id));
    const screen = room.game ? 'game' : 'lobby';
    if (this.router.current !== screen) this.router.show(screen);
  }

  async leave() {
    await this.connection?.leave();
    this.exitRoom();
  }

  async endParty() {
    await this.connection?.end();
    this.exitRoom();
  }

  openPrompts() {
    openPromptSheet({
      count: Object.keys(this.connection?.room?.prompts ?? {}).length,
      onAdd: (type, text) => this.addPrompt(type, text),
    });
  }

  // Returns an error message, or null when the prompt was added.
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

  exitRoom(message) {
    this.connection?.close();
    this.connection = null;
    this.ctx = null;
    session.update({ roomCode: null });
    setRoomInUrl(null);
    this.router.show('landing', message ? { notice: { tone: 'info', message } } : {});
  }
}

const isTv = new URLSearchParams(location.search).get('view') === 'screen';
startSnow(document.querySelector('.snow'), isTv ? 40 : 16);
startGarland(document.querySelector('.garland'), isTv ? 28 : 11);
new App(document.getElementById('app')).start();
