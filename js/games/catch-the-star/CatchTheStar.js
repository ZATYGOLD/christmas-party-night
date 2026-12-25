import { Game } from '../Game.js';
import { h, cx } from '../../core/dom.js';
import { serverNow } from '../../core/clock.js';
import { pick } from '../../core/random.js';
import { sound } from '../../core/sound.js';
import { RecapSpotlight } from '../../components/Recap.js';

// Tap the moment the star appears. The fastest tap wins the round; the first to 3 stars wins the game.
const STARS_TO_WIN = 3;
const READY_MS = 2000;
const MIN_WAIT_MS = 2000;
const MAX_WAIT_MS = 6500;
const DECOY_CHANCE = 0.5;
const DECOY_MS = 900;
const DECOY_GAP_MS = 600;
const DECOYS = ['🎄', '🔔', '🍪', '❄️', '🎁', '🕯️', '🧦'];
const GRACE_MS = 500;
const STAR_TIMEOUT_MS = 4000;
const RESULT_MS = 5000;
const LOOP_MS = 120;
const CONNECT_TIMEOUT_MS = 5000;

const secs = (ms) => `${(ms / 1000).toFixed(3)}s`;
const starsFor = (wins) => '⭐'.repeat(Math.min(wins, STARS_TO_WIN)) + '☆'.repeat(Math.max(0, STARS_TO_WIN - wins));

// Runs every animation frame while the element is on the page.
function eachFrame(el, run) {
  const createdAt = performance.now();
  let wasConnected = false;
  const frame = () => {
    if (el.isConnected) wasConnected = true;
    else if (wasConnected || performance.now() - createdAt > CONNECT_TIMEOUT_MS) return;
    run();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export class CatchTheStar extends Game {
  static async setup() {
    return { game: CatchTheStar.roundState(0, {}, {}) };
  }

  // The star's time is random, and half the rounds flash a decoy first to catch jumpy fingers.
  static roundState(round, wins, best) {
    const openAt = serverNow() + READY_MS;
    const starAt = Math.round(openAt + MIN_WAIT_MS + Math.random() * (MAX_WAIT_MS - MIN_WAIT_MS));
    const latestDecoy = starAt - DECOY_MS - DECOY_GAP_MS;
    const decoy = Math.random() < DECOY_CHANCE && latestDecoy > openAt
      ? { emoji: pick(DECOYS), at: Math.round(openAt + Math.random() * (latestDecoy - openAt)) }
      : null;
    return { phase: 'round', round, openAt, starAt, decoy, wins, best, taps: null, winner: null, nextAt: null, champion: null };
  }

  #loop = null;
  #tapped = null;

  get tapKey() {
    return `tap-${this.round}`;
  }

  get wins() {
    return this.state.wins ?? {};
  }

  get best() {
    return this.state.best ?? {};
  }

  stageAt(now) {
    const { openAt, starAt, decoy } = this.state;
    if (now >= starAt) return 'star';
    if (decoy && now >= decoy.at && now < decoy.at + DECOY_MS) return 'decoy';
    return now < openAt ? 'ready' : 'wait';
  }

  myTapAt() {
    if (this.#tapped?.round === this.round) return this.#tapped.at;
    return this.ctx.myInput(this.tapKey)?.at ?? null;
  }

  tap(playerId) {
    const at = serverNow();
    if (playerId === this.ctx.meId) {
      if (this.myTapAt() !== null) return;
      this.#tapped = { round: this.round, at };
    }
    this.ctx.submitFor(playerId, this.tapKey, { at });
    sound.play(at < this.state.starAt ? 'buzz' : 'pop');
  }

  render(view) {
    if (this.phase === 'round') {
      return [
        this.starPad(),
        view.slot(() => this.proxyPanel((player) => this.proxyRow(player), this.ctx.phoneFreePlayers, 'Tap for them the moment they shout “Star!”')),
        view.slot(() => this.tally()),
      ];
    }
    if (this.phase === 'result') return [this.roundResult(), view.slot(() => this.tally())];
    return this.renderChampion();
  }

  // The big tap pad. Phones can tap it; the TV just shows it.
  starPad() {
    const canTap = Boolean(this.ctx.me);
    const icon = h('span', { class: 'star-pad__icon', 'aria-hidden': 'true' });
    const label = h('span', { class: 'star-pad__label', 'aria-live': 'assertive' });
    const pad = h(canTap ? 'button' : 'div', { class: 'star-pad', type: canTap ? 'button' : null }, icon, label);
    let shown = null;

    const paint = () => {
      if (this.phase !== 'round') return;
      const tapAt = canTap ? this.myTapAt() : null;
      let mode = this.stageAt(serverNow());
      if (tapAt !== null) mode = tapAt < this.state.starAt ? 'early' : 'tapped';
      const key = `${mode}:${tapAt}`;
      if (key === shown) return;
      const previous = shown;
      shown = key;
      const looks = {
        ready: ['🤚', canTap ? 'Get ready… hands off!' : 'Get ready…'],
        wait: ['🌙', 'Wait for the star…'],
        decoy: [this.state.decoy?.emoji, 'Not a star! Don’t tap!'],
        star: ['⭐', canTap ? 'TAP!' : 'Tap your phones!'],
        early: ['❌', 'Too early! You’re out this round.'],
        tapped: ['✋', tapAt !== null ? secs(tapAt - this.state.starAt) : ''],
      };
      pad.className = cx('star-pad', `is-${mode}`);
      [icon.textContent, label.textContent] = looks[mode];
      if (mode === 'star' && previous !== null) sound.play('twinkle');
      if (mode === 'decoy') sound.play('blip');
    };

    if (canTap) {
      pad.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.tap(this.ctx.meId);
        paint();
      });
    }
    eachFrame(pad, paint);
    paint();
    return pad;
  }

  proxyRow(player) {
    const tap = this.ctx.inputs(this.tapKey)[player.id];
    if (tap) return { status: tap.at < this.state.starAt ? '❌ too early' : '✋ tapped' };
    return { control: h('button', { type: 'button', class: 'btn btn--secondary btn--small', onpointerdown: () => this.tap(player.id) }, '⭐ Star!') };
  }

  ranked(players) {
    return [...players].sort((a, b) =>
      (this.wins[b.id] ?? 0) - (this.wins[a.id] ?? 0) || (this.best[a.id] ?? Infinity) - (this.best[b.id] ?? Infinity));
  }

  // Everyone's stars so far. During a round it also shows who has jumped the gun.
  tally() {
    const taps = this.phase === 'round' ? this.ctx.inputs(this.tapKey) : {};
    const players = this.phase === 'round' ? this.ctx.onlinePlayers : this.ranked(this.ctx.onlinePlayers);
    return h('ul', { class: 'star-tally' }, players.map((player) => {
      const tap = taps[player.id];
      return h('li', { class: cx('star-tally__player', this.phase === 'result' && player.id === this.state.winner && 'is-winner') },
        h('span', { class: 'star-tally__avatar' }, player.avatar),
        h('span', { class: 'star-tally__name' }, player.name),
        h('span', { class: 'star-tally__stars', 'aria-label': `${this.wins[player.id] ?? 0} of ${STARS_TO_WIN} stars` }, starsFor(this.wins[player.id] ?? 0)),
        tap && h('span', { class: 'star-tally__tap' }, tap.at < this.state.starAt ? '❌' : '✋'));
    }));
  }

  roundResult() {
    const taps = this.state.taps ?? {};
    const winner = this.ctx.player(this.state.winner);
    const players = this.ctx.players.filter((player) => taps[player.id]);
    const order = (player) => (taps[player.id].early ? Infinity : taps[player.id].ms);
    const remaining = Math.max(0, this.state.nextAt - serverNow());
    return [
      h('section', { class: cx('star-result', !winner && 'is-empty') },
        h('p', { class: 'star-result__icon' }, winner ? winner.avatar : '🌙'),
        h('p', { class: 'star-result__title' }, winner ? `${winner.name} caught the star!` : 'Nobody caught it!'),
        winner && h('p', { class: 'star-result__time' }, `⭐ ${secs(taps[winner.id].ms)}`)),
      players.length > 0 && h('ol', { class: 'tap-times' }, players.sort((a, b) => order(a) - order(b)).map((player) =>
        h('li', { class: cx('tap-times__row', taps[player.id].early && 'is-early') },
          h('span', {}, player.avatar, ' ', player.name),
          h('span', { class: 'tap-times__time' }, taps[player.id].early ? 'Too early' : secs(taps[player.id].ms))))),
      h('div', { class: 'next-star' },
        h('span', { class: 'muted small' }, 'Next star coming…'),
        h('span', { class: 'next-star__bar' }, h('span', { style: `animation-duration: ${remaining}ms` }))),
    ];
  }

  renderChampion() {
    const champion = this.ctx.player(this.state.champion);
    const fastest = Object.entries(this.best).sort((a, b) => a[1] - b[1])[0];
    const fastestPlayer = fastest && this.ctx.player(fastest[0]);
    const standings = this.ranked(this.ctx.players.filter((player) => player.online || this.wins[player.id]));
    return [
      h('section', { class: 'champion' },
        h('span', { class: 'champion__crown', 'aria-hidden': 'true' }, '👑'),
        h('span', { class: 'champion__avatar' }, champion?.avatar ?? '⭐'),
        h('p', { class: 'champion__name' }, champion?.name ?? 'Someone'),
        h('p', { class: 'champion__label' }, 'wins Catch the Star!'),
        fastestPlayer && h('p', { class: 'muted' }, `Fastest catch of the game: ${secs(fastest[1])} by ${fastestPlayer.name}`)),
      h('ol', { class: 'standings' }, standings.map((player, rank) =>
        h('li', { class: cx('standings__row', rank === 0 && 'is-first') },
          h('span', { class: 'standings__rank' }, rank + 1),
          h('span', { class: 'standings__name' }, player.avatar, ' ', player.name),
          h('span', { class: 'standings__stars' }, starsFor(this.wins[player.id] ?? 0)),
          h('span', { class: 'muted small' }, this.best[player.id] != null ? `best ${secs(this.best[player.id])}` : '')))),
    ];
  }

  hostActions() {
    if (this.phase === 'round') return { waiting: '⭐ Watch for the star…' };
    if (this.phase === 'result') return { next: { label: 'Next star now', onClick: () => this.nextRound() } };
    return { next: { label: '⭐ Play again', onClick: () => this.restart() } };
  }

  recap() {
    if (this.phase !== 'champion') return null;
    return {
      key: 'champion',
      build: () => {
        const champion = this.ctx.player(this.state.champion);
        const best = this.best[this.state.champion];
        return {
          title: '👑 We have a winner!',
          body: RecapSpotlight({
            avatar: champion?.avatar ?? '⭐',
            name: champion?.name ?? 'Someone',
            stamp: 'CHAMPION',
            detail: best != null ? `Fastest catch: ${secs(best)}` : null,
          }),
        };
      },
    };
  }

  soundCues(prev, next) {
    if (prev.phase === 'round' && next.phase === 'result') return [next.winner ? 'ding' : 'buzz'];
    if (prev.phase !== 'champion' && next.phase === 'champion') return ['fanfare'];
    return [];
  }

  // Host only: a fast loop so the round ends right after the first tap, not on the next once-a-second tick.
  hostUpdate() {
    if (this.phase === 'champion') return this.stopLoop();
    this.#loop ??= setInterval(() => this.step(), LOOP_MS);
    this.step();
  }

  dispose() {
    this.stopLoop();
  }

  stopLoop() {
    clearInterval(this.#loop);
    this.#loop = null;
  }

  step() {
    if (this.phase === 'result' && serverNow() >= this.state.nextAt) return this.nextRound();
    if (this.phase !== 'round') return;
    const now = serverNow();
    const taps = Object.entries(this.ctx.inputs(this.tapKey));
    const caught = taps
      .filter(([, tap]) => tap.at >= this.state.starAt)
      .sort((a, b) => a[1].at - b[1].at || a[0].localeCompare(b[0]));
    const tappedIds = new Set(taps.map(([id]) => id));
    const allIn = this.ctx.withPhones(this.ctx.onlinePlayers.map((player) => player.id)).every((id) => tappedIds.has(id));
    const settled = caught.length > 0 && now >= caught[0][1].at + GRACE_MS;
    if (allIn || settled || now >= this.state.starAt + STAR_TIMEOUT_MS) this.resolve(taps, caught);
  }

  resolve(taps, caught) {
    this.transition(() => {
      const { starAt } = this.state;
      const results = Object.fromEntries(taps.map(([id, tap]) => [id, tap.at < starAt ? { early: true } : { ms: Math.round(tap.at - starAt) }]));
      const winner = caught[0]?.[0] ?? null;
      const wins = { ...this.wins };
      const best = { ...this.best };
      for (const [id, result] of Object.entries(results)) {
        if (result.ms != null && (best[id] == null || result.ms < best[id])) best[id] = result.ms;
      }
      if (winner) wins[winner] = (wins[winner] ?? 0) + 1;
      const base = { taps: results, winner, wins, best, step: this.nextStep() };
      if (winner && wins[winner] >= STARS_TO_WIN) return { game: { ...base, phase: 'champion', champion: winner } };
      return { game: { ...base, phase: 'result', nextAt: serverNow() + RESULT_MS } };
    });
  }

  nextRound() {
    this.transition(() => ({ game: CatchTheStar.roundState(this.round + 1, this.wins, this.best) }));
  }
}
