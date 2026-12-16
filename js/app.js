import { isFirebaseConfigured } from './config/firebase-config.js';
import { Router } from './core/Router.js';
import { session } from './core/session.js';
import { setRoomInUrl } from './core/urls.js';
import { keepScreenAwake } from './core/wakeLock.js';
import { RoomConnection, createRoom, isMember, isValidCode, joinRoom, normalizeCode } from './core/room.js';
import { SetupScreen } from './screens/SetupScreen.js';
import { LandingScreen } from './screens/LandingScreen.js';
import { LobbyScreen } from './screens/LobbyScreen.js';
import { BigScreen } from './screens/BigScreen.js';

class App {
  connection = null;

  constructor(root) {
    this.router = new Router(root, this)
      .register('setup', SetupScreen)
      .register('landing', LandingScreen)
      .register('lobby', LobbyScreen)
      .register('bigScreen', BigScreen);
  }

  get player() {
    const { playerId, name, avatar } = session.get();
    return { id: playerId, name, avatar };
  }

  async start() {
    if (!isFirebaseConfigured) return this.router.show('setup');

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
    setRoomInUrl(code);
    keepScreenAwake();
    this.router.show('lobby');
  }

  async leave() {
    await this.connection?.leave();
    this.exitRoom();
  }

  async endParty() {
    await this.connection?.end();
    this.exitRoom();
  }

  exitRoom(message) {
    this.connection?.close();
    this.connection = null;
    session.update({ roomCode: null });
    setRoomInUrl(null);
    this.router.show('landing', message ? { notice: { tone: 'info', message } } : {});
  }
}

new App(document.getElementById('app')).start();
