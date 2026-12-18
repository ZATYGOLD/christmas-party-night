import { Game } from '../Game.js';
import { h, cx } from '../../core/dom.js';
import { serverNow } from '../../core/clock.js';
import { loadData } from '../../core/data.js';
import { pick, shuffle } from '../../core/random.js';
import { PROMPT_TYPES, guestPrompts } from '../../core/prompts.js';
import { cheer, groupEntries, penalize, sipsLabel } from '../../core/outcomes.js';
import { AnswerInput } from '../../components/AnswerInput.js';
import { Button } from '../../components/Button.js';
import { Countdown } from '../../components/Countdown.js';
import { RecapSpotlight } from '../../components/Recap.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PlayerStatus } from '../../components/PlayerStatus.js';
import { PromptCard } from '../../components/PromptCard.js';
import { WHEEL_SPIN_MS, Wheel } from '../../components/Wheel.js';
import { VotePanel, playerOptions } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';

const DATA = 'santas-roulette';
const INTERACTIVE = ['buddy', 'give', 'challenge', 'truth', 'rule'];
// Twists that hurt the person picked, so a shield can bounce them.
const SHIELDABLE = ['drink', 'clear-rules', 'double', 'buddy', 'truth', 'challenge'];
const SHIELD_SECONDS = 7;
const RECAP_DELAY_MS = 2500;
const JUDGE_OPTIONS = [
  { id: 'pass', avatar: '✅', name: 'Pass' },
  { id: 'fail', avatar: '❌', name: 'Fail' },
];

function weightedPick(items) {
  const total = items.reduce((sum, item) => sum + (item.weight ?? 1), 0);
  let roll = Math.random() * total;
  return items.find((item) => (roll -= item.weight ?? 1) < 0) ?? items.at(-1);
}

export class SantasRoulette extends Game {
  static async setup(ctx) {
    return { game: { phase: 'ready', deck: shuffle(ctx.onlinePlayers.map((player) => player.id)) } };
  }

  get spin() {
    return this.state.spin ?? {};
  }

  get twist() {
    return this.spin.twist ?? {};
  }

  get victimId() {
    return this.spin.victimId;
  }

  get victim() {
    return this.ctx.player(this.victimId);
  }

  // One shield per player per night, so it's kept on the room rather than the game.
  hasShield(id) {
    return Boolean(id) && !this.ctx.room?.shields?.[id];
  }

  get shieldOpen() {
    return Boolean(this.state.shieldUntil) && !this.state.resolved;
  }

  // Built once per victim, so a bounce redraws them without replaying the flip on every update.
  memo(key, build) {
    if (this.memoKey !== key) {
      this.memoKey = key;
      this.memoEl = build();
    }
    return this.memoEl;
  }

  key(name) {
    return `${name}-${this.round}`;
  }

  label(id) {
    const player = this.ctx.player(id);
    return player ? `${player.avatar} ${player.name}` : 'someone';
  }

  fillText(text = '') {
    return text
      .replaceAll('{victim}', this.label(this.victimId))
      .replaceAll('{second}', this.label(this.spin.secondId))
      .replaceAll('{challenge}', this.spin.challenge ?? '')
      .replaceAll('{truth}', this.spin.truth ?? '')
      .replaceAll('{rule}', this.spin.rule ? `${this.spin.rule.title}: ${this.spin.rule.text}` : '')
      .replace(/\{drinks:(\d+)\}/g, 'drinks $1')
      .replace(/\{drink:(\d+)\}/g, 'drink $1')
      .replace(/\{sips:(\d+)\}/g, '$1 sips');
  }

  render(view) {
    return this.phase === 'ready' ? this.renderReady(view) : this.renderReveal(view);
  }

  wheelSegments(ids) {
    return ids.map((id) => this.ctx.player(id)).filter(Boolean)
      .map((player) => ({ id: player.id, label: player.avatar, sub: player.name }));
  }

  // The centre of the wheel is the Spin button on phones.
  spinHub() {
    const { ctx } = this;
    if (!ctx.me) return h('span', { class: 'wheel__hub-text' }, 'Spin on any phone');
    const button = h('button', { type: 'button', class: 'wheel__spin' }, 'Spin');
    button.addEventListener('click', () => {
      button.disabled = true;
      button.textContent = '…';
      ctx.submit(this.key('spin'), true);
    });
    return button;
  }

  renderReady(view) {
    return h('div', { class: 'wheel-stage' },
      Wheel({ segments: this.wheelSegments(this.ctx.onlinePlayers.map((player) => player.id)), hub: this.spinHub() }),
      h('div', { class: 'stack wheel-stage__result' },
        h('p', { class: 'muted center' }, 'Anyone can spin. Everyone gets picked once before anyone gets picked twice.'),
        view.slot(() => this.shieldRoster()),
      ),
    );
  }

  shieldRoster() {
    const players = this.ctx.onlinePlayers;
    const ready = players.filter((player) => this.hasShield(player.id));
    return h('section', { class: 'shield-roster' },
      h('p', { class: 'shield-roster__title' }, '🛡️ Shields'),
      h('p', { class: 'muted small' }, 'Everyone gets one per night. If the wheel lands on you, block it and it bounces to someone random.'),
      h('ul', { class: 'shield-roster__list' }, players.map((player) =>
        h('li', { class: cx('shield-roster__player', !this.hasShield(player.id) && 'is-used'), title: player.name },
          player.avatar, h('small', {}, player.name)))),
      h('p', { class: 'muted small' }, `${ready.length} of ${players.length} still have one`),
    );
  }

  renderReveal(view) {
    const animate = serverNow() - (this.spin.spunAt ?? 0) < WHEEL_SPIN_MS;
    const wheelIds = this.spin.wheelIds ?? this.ctx.onlinePlayers.map((player) => player.id);

    return h('div', { class: 'wheel-stage' },
      Wheel({ segments: this.wheelSegments(wheelIds), resultId: this.victimId, animate }),
      h('div', { class: cx('stack', 'wheel-stage__result', animate && 'after-spin') },
        view.slot(() => this.memo(`${this.round}:${this.victimId}`, () => [
          this.renderSpotlight(),
          this.renderTwistCard(animate && !this.spin.shieldedBy),
        ])),
        view.slot(() => this.renderShield()),
        this.renderRuleInput(view),
        view.slot(() => (this.state.resolved ? this.renderResolved() : this.renderAction())),
        view.slot(() => this.state.resolved && this.spinAgainButton()),
      ),
    );
  }

  renderSpotlight() {
    const victim = this.victim;
    const second = this.ctx.player(this.spin.secondId);
    const blocker = this.ctx.player(this.spin.shieldedBy);
    return h('section', { class: cx('spotlight', blocker && 'is-bounced') },
      blocker && h('p', { class: 'spotlight__shield' }, `🛡️ ${blocker.name} blocked it!`),
      h('p', { class: 'spotlight__label' }, blocker ? 'It bounced to' : 'Santa picked'),
      h('p', { class: 'spotlight__who' },
        h('span', { class: 'spotlight__avatar' }, victim?.avatar ?? '🎅'),
        h('span', { class: 'spotlight__name' }, victim?.name ?? 'Someone'),
      ),
      second && h('p', { class: 'spotlight__also' }, `…and ${second.avatar} ${second.name}`),
    );
  }

  renderTwistCard(animate) {
    const front = h('div', { class: 'twist-card__face twist-card__front' },
      h('p', { class: 'twist-card__emoji', 'aria-hidden': 'true' }, this.twist.emoji),
      h('h2', { class: 'twist-card__title' }, this.twist.title),
      h('p', { class: 'twist-card__text' }, this.fillText(this.twist.text)),
      this.twist.kind === 'coin' && h('p', { class: 'twist-card__coin' },
        this.spin.coin === 'nice' ? '😇 Nice! Safe this time.' : '😈 Naughty! Drink 4.'),
    );
    const back = h('div', { class: 'twist-card__face twist-card__back', 'aria-hidden': 'true' }, h('span', {}, '🎁'));
    return h('div', { class: cx('twist-card', animate && 'is-flipping') }, h('div', { class: 'twist-card__inner' }, front, back));
  }

  renderShield() {
    if (!this.shieldOpen) return null;
    return h('section', { class: 'shield-offer' },
      h('p', {}, `🛡️ Will ${this.victim?.name ?? 'Someone'} use their shield?`),
      Countdown({ endsAt: this.state.shieldUntil, duration: SHIELD_SECONDS }));
  }

  // The shield button sits in the dock so the victim sees it without scrolling past the wheel.
  renderDock(view) {
    if (this.phase !== 'reveal' || !this.ctx.me) return null;
    return view.slot(() => this.shieldButton());
  }

  shieldButton() {
    const { ctx } = this;
    if (!this.shieldOpen || !ctx.canActFor(this.victimId)) return null;
    const victimName = this.victim?.name ?? 'Someone';
    const label = this.victimId === ctx.meId ? '🛡️ Use my shield' : `🛡️ Use ${victimName}'s shield`;
    const button = h('button', { type: 'button', class: 'shield-button' }, label, h('small', {}, 'Bounce it to someone random. One per night!'));
    button.addEventListener('click', () => {
      button.disabled = true;
      ctx.submitFor(this.victimId, this.key('shield'), true);
    });
    return button;
  }

  spinAgainButton() {
    const { ctx } = this;
    if (!ctx.me) return PromptCard({ text: 'Spin again on any phone' });
    if (ctx.myInput(this.key('spin'))) return h('p', { class: 'muted center' }, 'Spinning…');
    return Button({ label: 'Spin again', onClick: () => ctx.submit(this.key('spin'), true) });
  }

  renderResolved() {
    const { outcome } = this.state;
    const kind = this.twist.kind;
    const parts = [];
    if (kind === 'rule' || kind === 'preset-rule') parts.push(PromptCard({ eyebrow: '📜 New house rule', text: this.state.newRule ?? '' }));
    if (outcome?.entries?.length) parts.push(OutcomeList({ outcome, ctx: this.ctx }));
    else if (kind !== 'rule' && kind !== 'preset-rule') parts.push(PromptCard({ text: 'Nobody pays this time! 😇' }));
    return parts;
  }

  renderAction() {
    const { ctx } = this;
    if (this.shieldOpen) return null;
    const victimName = this.victim?.name ?? 'Someone';
    const canChoose = ctx.canActFor(this.victimId);
    const asVictim = this.victimId === ctx.meId ? '' : ` (for ${victimName})`;

    switch (this.twist.kind) {
      case 'buddy':
      case 'give':
        if (!canChoose) return h('p', { class: 'muted center' }, `Waiting for ${victimName} to choose…`);
        return h('section', { class: 'card stack' },
          h('h2', { class: 'card__title' }, (this.twist.kind === 'buddy' ? 'Pick a buddy' : 'Who gets them?') + asVictim),
          VotePanel({
            options: playerOptions(ctx.onlinePlayers.filter((player) => player.id !== this.victimId)),
            selectedId: ctx.inputs(this.key('choice'))[this.victimId],
            onVote: (id) => ctx.submitFor(this.victimId, this.key('choice'), id),
          }),
        );
      case 'truth':
        if (!canChoose) return h('p', { class: 'muted center' }, `${victimName} is deciding… truth or drink?`);
        return h('section', { class: 'card stack' },
          h('h2', { class: 'card__title' }, `Answer out loud or refuse${asVictim}`),
          VotePanel({
            options: [
              { id: 'answered', avatar: '🗣️', name: 'Answered' },
              { id: 'refused', avatar: '🍺', name: 'Refuse' },
            ],
            selectedId: ctx.inputs(this.key('truth'))[this.victimId],
            onVote: (id) => ctx.submitFor(this.victimId, this.key('truth'), id),
          }),
        );
      case 'challenge':
        return this.renderJudging();
      case 'rule':
        return canChoose ? null : h('p', { class: 'muted center' }, `${victimName} is writing a new rule…`);
      default:
        return null;
    }
  }

  renderJudging() {
    const { ctx } = this;
    const judges = this.judges();
    const votes = ctx.inputs(this.key('judge'));
    const parts = [];
    if (!ctx.me) {
      parts.push(PlayerStatus({ players: judges, doneIds: Object.keys(votes), label: 'Judge on your phones: pass or fail?' }));
      return parts;
    }
    if (ctx.meId === this.victimId) parts.push(PromptCard({ text: 'Do it now! Everyone is judging you 😬' }));
    else {
      parts.push(VotePanel({
        options: JUDGE_OPTIONS,
        selectedId: votes[ctx.meId],
        onVote: (id) => ctx.submit(this.key('judge'), id),
      }));
    }
    parts.push(this.proxyPanel((player) => ({
      control: VotePanel({
        compact: true,
        options: JUDGE_OPTIONS,
        selectedId: votes[player.id],
        onVote: (id) => ctx.submitFor(player.id, this.key('judge'), id),
      }),
    }), judges.filter((player) => player.phoneFree)));
    parts.push(WaitingStatus({ done: Object.keys(votes).length, total: judges.length, verb: 'judged' }));
    return parts;
  }

  // Static so the text box keeps focus while the room updates.
  renderRuleInput(view) {
    if (this.twist.kind !== 'rule') return null;
    const { ctx } = this;
    const input = AnswerInput({
      placeholder: ctx.meId === this.victimId ? 'Type your new rule' : `Type ${this.victim?.name}'s new rule`,
      buttonLabel: 'Add',
      onSubmit: async (text) => {
        await ctx.submitFor(this.victimId, this.key('rule'), text);
        return null;
      },
    });
    view.effect(() => {
      input.hidden = Boolean(this.state.resolved) || !ctx.canActFor(this.victimId);
    });
    return input;
  }

  hostActions() {
    const spin = { label: this.phase === 'ready' ? '🎡 Spin the wheel' : '🎡 Spin again', onClick: () => this.ctx.submit(this.key('spin'), true) };
    if (this.phase === 'ready' || this.state.resolved) return { next: spin };
    if (this.shieldOpen) return { waiting: '🛡️ Shield or not…' };
    if (this.twist.kind === 'challenge') return { next: { label: 'Decide the challenge', onClick: () => this.finalize() } };
    return { waiting: `Waiting for ${this.victim?.name ?? 'them'}…` };
  }

  lastCall() {
    if (this.phase !== 'reveal' || this.state.resolved || this.shieldOpen || !INTERACTIVE.includes(this.twist.kind)) return null;
    return { key: `twist-${this.round}-${this.victimId}`, onExpire: () => this.finalize() };
  }

  recap() {
    if (this.phase !== 'reveal' || !this.state.resolved) return null;
    return {
      key: `spin-${this.round}`,
      at: Math.max((this.spin.spunAt ?? 0) + WHEEL_SPIN_MS, this.state.resolvedAt ?? 0) + RECAP_DELAY_MS,
      build: () => {
        const paid = groupEntries(this.state.outcome?.entries ?? [])
          .map((entry) => `${this.ctx.player(entry.playerId)?.name ?? '?'}: ${entry.penalty ? sipsLabel(entry.penalty) : entry.notes.join(', ')}`);
        return {
          title: `${this.twist.emoji} ${this.twist.title}`,
          body: RecapSpotlight({
            avatar: this.victim?.avatar ?? '🎅',
            name: this.victim?.name ?? 'Someone',
            stamp: this.spin.shieldedBy ? '🛡️ BOUNCED' : null,
            detail: paid.join(' · ') || this.state.newRule || 'Nobody pays this time!',
          }),
        };
      },
    };
  }

  judges() {
    return this.ctx.onlinePlayers.filter((player) => player.id !== this.victimId);
  }

  soundCues(prev, next) {
    // The wheel plays its own ticks and landing chime.
    const cues = super.soundCues(prev, next).filter((cue) => cue !== 'whoosh');
    if (!prev.spin?.shieldedBy && next.spin?.shieldedBy && prev.round === next.round) cues.unshift('shield');
    return cues;
  }

  hostUpdate() {
    const { ctx } = this;
    const canSpin = this.phase === 'ready' || this.state.resolved;
    if (canSpin && Object.keys(ctx.inputs(this.key('spin'))).length) {
      this.spinWheel();
      return;
    }
    if (this.phase !== 'reveal' || this.state.resolved) return;
    if (this.shieldOpen) {
      if (ctx.inputs(this.key('shield'))[this.victimId]) this.bounce();
      else if (serverNow() >= this.state.shieldUntil) this.closeShield();
      return;
    }

    const victimInput = (name) => ctx.inputs(this.key(name))[this.victimId];
    const kind = this.twist.kind;
    if ((kind === 'buddy' || kind === 'give') && victimInput('choice')) this.finalize();
    if (kind === 'truth' && victimInput('truth')) this.finalize();
    if (kind === 'rule' && victimInput('rule')) this.finalize();
    if (kind === 'challenge') {
      const votes = Object.keys(ctx.inputs(this.key('judge')));
      const judges = this.judges();
      if (judges.length && judges.every((player) => votes.includes(player.id))) this.finalize();
    }
  }

  drawFromDeck(deck, onlineIds, lastId) {
    let next = deck.filter((id) => onlineIds.includes(id));
    if (!next.length) {
      const fresh = shuffle(onlineIds.filter((id) => id !== lastId));
      next = lastId && onlineIds.includes(lastId) ? [lastId, ...fresh] : fresh;
    }
    const id = next.pop();
    return { id, deck: next };
  }

  spinWheel() {
    this.transition(async () => {
      const data = await loadData(DATA);
      const onlineIds = this.ctx.onlinePlayers.map((player) => player.id);
      const hasRules = Object.keys(this.ctx.houseRules).length > 0;

      const first = this.drawFromDeck(this.state.deck ?? [], onlineIds, this.victimId);
      const candidates = data.twists
        .map((twist, index) => ({ ...twist, index }))
        .filter((twist) => twist.index !== this.state.lastTwist)
        .filter((twist) => twist.kind !== 'clear-rules' || hasRules);
      const twist = weightedPick(candidates);

      let deck = first.deck;
      let secondId = null;
      if (twist.kind === 'double') {
        const second = this.drawFromDeck(deck, onlineIds.filter((id) => id !== first.id), first.id);
        secondId = second.id ?? null;
        deck = second.deck;
      }

      const spin = {
        wheelIds: shuffle(onlineIds),
        victimId: first.id,
        secondId,
        twist,
        spunAt: serverNow(),
        challenge: twist.kind === 'challenge' ? pick(data.challenges) : null,
        truth: twist.kind === 'truth' ? this.pickTruth(data.truths) : null,
        rule: twist.kind === 'preset-rule' ? pick(data.rules) : null,
        coin: twist.kind === 'coin' ? pick(['nice', 'naughty']) : null,
      };
      const game = {
        phase: 'reveal',
        round: this.round + 1,
        deck,
        spin,
        lastTwist: twist.index,
        askedTruths: spin.truth ? [...(this.state.askedTruths ?? []), spin.truth] : (this.state.askedTruths ?? null),
        resolved: false,
        newRule: null,
        outcome: null,
      };

      if (this.canShield(spin)) return { game: { ...game, shieldUntil: spin.spunAt + WHEEL_SPIN_MS + SHIELD_SECONDS * 1000 } };
      if (INTERACTIVE.includes(twist.kind)) return { game: { ...game, shieldUntil: null } };
      return this.resolvedPayload({ ...game, shieldUntil: null }, spin, this.immediateEntries(spin, onlineIds));
    });
  }

  canShield({ victimId, twist, coin }) {
    const hurts = SHIELDABLE.includes(twist.kind) || (twist.kind === 'coin' && coin === 'naughty');
    return hurts && this.hasShield(victimId);
  }

  // No shield used: the twist plays out as normal.
  closeShield() {
    this.transition(() => {
      const base = { step: this.nextStep(), shieldUntil: null };
      if (INTERACTIVE.includes(this.twist.kind)) return { game: base };
      return this.resolvedPayload(base, this.spin, this.immediateEntries(this.spin, this.ctx.onlinePlayers.map((player) => player.id)));
    });
  }

  // The shield is spent and the twist lands on someone random instead.
  bounce() {
    this.transition(() => {
      const from = this.victimId;
      const onlineIds = this.ctx.onlinePlayers.map((player) => player.id);
      const targets = onlineIds.filter((id) => id !== from && id !== this.spin.secondId);
      const spin = { ...this.spin, victimId: targets.length ? pick(targets) : null, shieldedBy: from };
      const base = { step: this.nextStep(), shieldUntil: null, spin };
      const extra = { [`shields/${from}`]: true };
      if (!spin.victimId) return { ...this.resolvedPayload(base, spin, []), extra };
      if (INTERACTIVE.includes(this.twist.kind)) return { game: base, extra };
      const payload = this.resolvedPayload(base, spin, this.immediateEntries(spin, onlineIds));
      return { ...payload, extra: { ...payload.extra, ...extra } };
    });
  }

  // Prefers guest-written truth questions that haven't been asked yet.
  pickTruth(defaults) {
    const asked = this.state.askedTruths ?? [];
    const fresh = (list) => list.filter((text) => !asked.includes(text));
    const guest = fresh(guestPrompts(this.ctx.room, PROMPT_TYPES.truth));
    if (guest.length && Math.random() < 0.7) return pick(guest);
    return pick(fresh(defaults).length ? fresh(defaults) : defaults);
  }

  immediateEntries({ victimId, secondId, twist, coin }, onlineIds) {
    const { amount = 1, title } = twist;
    switch (twist.kind) {
      case 'drink':
      case 'clear-rules':
        return [penalize(victimId, amount, title)];
      case 'everyone-else':
        return onlineIds.filter((id) => id !== victimId).map((id) => penalize(id, amount, title));
      case 'everyone':
        return onlineIds.map((id) => penalize(id, amount, title));
      case 'double':
        return [victimId, secondId].filter(Boolean).map((id) => penalize(id, amount, title));
      case 'coin':
        return coin === 'naughty' ? [penalize(victimId, amount * 2, 'Naughty!')] : [];
      case 'lucky':
        return [cheer(victimId, title)];
      default:
        return [];
    }
  }

  resolvedPayload(game, spin, entries, newRuleText = null) {
    const round = game.round ?? this.round;
    const extra = {};
    let newRule = newRuleText;
    if (spin.twist.kind === 'preset-rule' && spin.rule) {
      extra[`rules/r${round}`] = spin.rule;
      newRule = `${spin.rule.title}: ${spin.rule.text}`;
    }
    if (newRuleText) extra[`rules/r${round}`] = { title: `${this.ctx.player(spin.victimId)?.name ?? 'House'}'s rule`, text: newRuleText };
    if (spin.twist.kind === 'clear-rules') extra.rules = null;

    const payload = this.withOutcome({ ...game, resolved: true, resolvedAt: serverNow(), newRule }, entries);
    return { ...payload, extra };
  }

  finalize() {
    this.transition(() => {
      const { ctx } = this;
      const { amount = 1, title, kind } = this.twist;
      const victimId = this.victimId;
      const input = (name) => ctx.inputs(this.key(name))[victimId];
      const victimName = this.victim?.name ?? 'someone';
      let entries = [];
      let ruleText = null;

      const others = ctx.onlinePlayers.map((player) => player.id).filter((id) => id !== victimId);
      const choice = input('choice') ?? (others.length ? pick(others) : null);
      if (kind === 'buddy') entries = [victimId, choice].filter(Boolean).map((id) => penalize(id, amount, title));
      if (kind === 'give' && choice) entries = [penalize(choice, amount, `Gift from ${victimName}`)];
      if (kind === 'truth') {
        entries = input('truth') === 'answered' ? [cheer(victimId, 'Told the truth')] : [penalize(victimId, amount, 'Refused to answer')];
      }
      if (kind === 'challenge') {
        const votes = Object.values(ctx.inputs(this.key('judge')));
        const passed = votes.filter((vote) => vote === 'pass').length >= votes.filter((vote) => vote === 'fail').length;
        entries = passed ? [cheer(victimId, 'Passed the challenge')] : [penalize(victimId, amount, 'Failed the challenge')];
      }
      if (kind === 'rule') ruleText = input('rule') ?? null;

      return this.resolvedPayload({ step: this.nextStep() }, this.spin, entries, ruleText);
    });
  }
}
