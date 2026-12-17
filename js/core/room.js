import { db, ref, get, set, push, update, remove, onValue, onDisconnect, runTransaction } from './firebase.js';
import { MAX_PLAYERS, ROOM_CODE_LENGTH } from '../config/constants.js';
import { serverNow } from './clock.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_CODE_ATTEMPTS = 8;

export class RoomError extends Error {}

const roomRef = (code, path) => ref(db, path ? `rooms/${code}/${path}` : `rooms/${code}`);

export const normalizeCode = (value = '') =>
  value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, ROOM_CODE_LENGTH);

export const isValidCode = (code) => code.length === ROOM_CODE_LENGTH;

export function listPlayers(room) {
  return Object.entries(room?.players ?? {})
    .filter(([, player]) => player?.name)
    .map(([id, player]) => ({ id, ...player }))
    .sort((a, b) => a.joinedAt - b.joinedAt);
}

function randomCode() {
  return Array.from(
    { length: ROOM_CODE_LENGTH },
    () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)],
  ).join('');
}

function createRoomData(code, hostId) {
  return {
    code,
    hostId,
    createdAt: Date.now(),
  };
}

export async function createRoom(player) {
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
    const code = randomCode();
    const { committed } = await runTransaction(roomRef(code), (current) =>
      current === null ? createRoomData(code, player.id) : undefined,
    );
    if (committed) {
      await joinRoom(code, player);
      return code;
    }
  }
  throw new RoomError('Could not create a party. Please try again.');
}

export async function joinRoom(code, player) {
  const snapshot = await get(roomRef(code));
  if (!snapshot.exists()) throw new RoomError(`No party found with code ${code}.`);

  const room = snapshot.val();
  const existing = room.players?.[player.id];
  if (!existing && listPlayers(room).length >= MAX_PLAYERS) {
    throw new RoomError('This party is full.');
  }

  await update(roomRef(code, `players/${player.id}`), {
    name: player.name,
    avatar: player.avatar,
    online: true,
    joinedAt: existing?.joinedAt ?? Date.now(),
  });
}

export async function isMember(code, playerId) {
  const snapshot = await get(roomRef(code, `players/${playerId}/name`));
  return snapshot.exists();
}

function trackPresence(code, playerId) {
  const onlineRef = roomRef(code, `players/${playerId}/online`);
  const stopListening = onValue(ref(db, '.info/connected'), async (snapshot) => {
    if (!snapshot.val()) return;
    await onDisconnect(onlineRef).set(false);
    set(onlineRef, true).catch(() => {});
  });

  return () => {
    stopListening();
    onDisconnect(onlineRef).cancel();
  };
}

export class RoomConnection {
  #listeners = new Set();
  #stops = [];
  #loaded = false;

  room = null;

  constructor(code, playerId = null) {
    this.code = code;
    this.playerId = playerId;
  }

  open({ presence = true } = {}) {
    this.#stops.push(
      onValue(roomRef(this.code), (snapshot) => {
        this.room = snapshot.val();
        this.#loaded = true;
        this.#listeners.forEach((listener) => listener(this.room));
      }),
    );
    if (presence && this.playerId) this.#stops.push(trackPresence(this.code, this.playerId));
    return this;
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    if (this.#loaded) listener(this.room);
    return () => this.#listeners.delete(listener);
  }

  get isHost() {
    return Boolean(this.room) && this.room.hostId === this.playerId;
  }

  get me() {
    const player = this.room?.players?.[this.playerId];
    return player?.name ? { id: this.playerId, ...player } : null;
  }

  write(patch) {
    return update(roomRef(this.code), patch);
  }

  set(path, value) {
    return set(roomRef(this.code, path), value);
  }

  push(path, value) {
    return push(roomRef(this.code, path), value);
  }

  async addPhoneFreePlayer({ name, avatar }) {
    if (listPlayers(this.room).length >= MAX_PLAYERS) throw new RoomError('This party is full.');
    const id = `guest-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await set(roomRef(this.code, `players/${id}`), {
      name,
      avatar,
      online: true,
      phoneFree: true,
      joinedAt: Date.now(),
    });
  }

  react(emoji) {
    return push(roomRef(this.code, 'reactions'), { emoji, playerId: this.playerId, at: serverNow() });
  }

  addPrompt(type, text) {
    return push(roomRef(this.code, 'prompts'), { type, text, by: this.playerId, at: Date.now() });
  }

  removePlayer(playerId) {
    return remove(roomRef(this.code, `players/${playerId}`));
  }

  async leave() {
    this.close();
    await remove(roomRef(this.code, `players/${this.playerId}`));
  }

  async end() {
    this.close();
    await remove(roomRef(this.code));
  }

  close() {
    this.#stops.splice(0).forEach((stop) => stop());
    this.#listeners.clear();
  }
}
