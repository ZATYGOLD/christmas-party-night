import { increment } from '../core/firebase.js';
import { listPlayers } from '../core/room.js';
import { serverNow } from '../core/clock.js';
import { findGame } from './registry.js';

const clean = (value) => JSON.parse(JSON.stringify(value));

export class GameError extends Error {}

export class GameContext {
  constructor(connection) {
    this.connection = connection;
  }

  get room() {
    return this.connection.room;
  }

  get game() {
    return this.room?.game ?? null;
  }

  get meId() {
    return this.connection.playerId;
  }

  get me() {
    return this.connection.me;
  }

  get isHost() {
    return this.connection.isHost;
  }

  get drinkingMode() {
    return Boolean(this.room?.settings?.drinkingMode);
  }

  get players() {
    return listPlayers(this.room);
  }

  get onlinePlayers() {
    return this.players.filter((player) => player.online !== false);
  }

  get adventRules() {
    return this.room?.advent?.rules ?? {};
  }

  get phoneFreePlayers() {
    return this.onlinePlayers.filter((player) => player.phoneFree);
  }

  isPhoneFree(id) {
    return Boolean(this.room?.players?.[id]?.phoneFree);
  }

  withPhones(ids) {
    return ids.filter((id) => !this.isPhoneFree(id));
  }

  // The host acts for players without phones.
  canActFor(id) {
    return id === this.meId || (this.isHost && this.isPhoneFree(id));
  }

  player(id) {
    return this.players.find((player) => player.id === id) ?? null;
  }

  onlineIds(ids) {
    const online = new Set(this.onlinePlayers.map((player) => player.id));
    return ids.filter((id) => online.has(id));
  }

  get secret() {
    return this.room?.secrets?.[this.meId] ?? null;
  }

  hostSecret(key) {
    return this.room?.secrets?.[key] ?? null;
  }

  inputs(key) {
    return this.room?.inputs?.[key] ?? {};
  }

  myInput(key) {
    return this.inputs(key)[this.meId] ?? null;
  }

  // Inputs pushed as a list, oldest first.
  inputList(key) {
    return Object.entries(this.inputs(key))
      .map(([id, value]) => ({ id, ...value }))
      .sort((a, b) => a.at - b.at);
  }

  submit(key, value) {
    return this.submitFor(this.meId, key, value);
  }

  submitFor(playerId, key, value) {
    return this.connection.set(`inputs/${key}/${playerId}`, value);
  }

  pushInput(key, value) {
    return this.pushInputFor(this.meId, key, value);
  }

  pushInputFor(playerId, key, value) {
    return this.connection.push(`inputs/${key}`, { ...value, playerId, at: serverNow() });
  }

  set(path, value) {
    return this.connection.set(path, value);
  }

  push(path, value) {
    return this.connection.push(path, value);
  }

  commit({ game, replaceGame, scores, secrets, clearInputs, extra = {} }) {
    const patch = { ...extra };
    if (replaceGame) patch.game = clean(replaceGame);
    for (const [key, value] of Object.entries(game ?? {})) {
      patch[`game/${key}`] = value === undefined ? null : clean(value);
    }
    if (secrets !== undefined) patch.secrets = secrets && clean(secrets);
    if (clearInputs) patch.inputs = null;
    for (const [playerId, delta] of Object.entries(scores ?? {})) {
      if (this.room?.players?.[playerId]) patch[`players/${playerId}/score`] = increment(delta);
    }
    return this.connection.write(patch);
  }

  async startGame(id) {
    const entry = findGame(id);
    if (!entry) throw new GameError('Unknown game.');
    const { Game } = entry;
    if (this.onlinePlayers.length < Game.minPlayers) {
      throw new GameError(`${entry.title} needs at least ${Game.minPlayers} players.`);
    }
    const { game, secrets = null, extra = {} } = await Game.setup(this);
    await this.commit({
      replaceGame: { id, step: 0, round: 0, startedAt: serverNow(), ...game },
      secrets,
      clearInputs: true,
      extra: { drawing: null, ...extra },
    });
  }

  endGame() {
    return this.connection.write({ game: null, secrets: null, inputs: null, drawing: null });
  }

  resetScores() {
    const patch = {};
    for (const player of this.players) patch[`players/${player.id}/score`] = 0;
    return this.connection.write(patch);
  }
}
