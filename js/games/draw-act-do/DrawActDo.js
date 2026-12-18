import { Game } from '../Game.js';
import { h, cx } from '../../core/dom.js';
import { deadline, serverNow } from '../../core/clock.js';
import { loadData } from '../../core/data.js';
import { pick, shuffle } from '../../core/random.js';
import { cheer, penalize } from '../../core/outcomes.js';
import { isMatch } from '../../core/text.js';
import { AnswerInput } from '../../components/AnswerInput.js';
import { Button } from '../../components/Button.js';
import { Countdown } from '../../components/Countdown.js';
import { DrawPad, DrawReplay, DrawViewer } from '../../components/Drawing.js';
import { RecapSpotlight } from '../../components/Recap.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PlayerStatus } from '../../components/PlayerStatus.js';
import { PromptCard } from '../../components/PromptCard.js';
import { SecretCard } from '../../components/SecretCard.js';
import { VotePanel } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';
import { WHEEL_SPIN_MS, Wheel } from '../../components/Wheel.js';

const PERFORM_SECONDS = 60;
const STEAL_SECONDS = 10;
const STEAL_SIPS = 3;
const REPLAY_MS = 2600;
const FEED_LENGTH = 6;
const ANSWER_KEY = 'answer';
const CATEGORIES = {
  draw: { label: '🎨', name: 'Draw', color: '#D7263D', ink: '#FFF6E5', verb: 'draw', instruction: 'Draw it! No letters or numbers.' },
  act: { label: '🎭', name: 'Act', color: '#2EC4B6', ink: '#0E2A24', verb: 'act out', instruction: 'Act it out! No talking or sounds.' },
  do: { label: '🏃', name: 'Do', color: '#F2C14E', ink: '#0E2A24', verb: 'do', instruction: 'Complete the challenge before time runs out!' },
};
const PAPER_INSTRUCTION = 'Draw it on paper! No letters or numbers.';
const WHEEL_SEGMENTS = [1, 2].flatMap(() =>
  Object.entries(CATEGORIES).map(([id, { label, name, color, ink }]) => ({ id, label, sub: name, color, ink })));
const JUDGE_OPTIONS = [
  { id: 'pass', avatar: '✅', name: 'Pass' },
  { id: 'fail', avatar: '❌', name: 'Fail' },
];

export class DrawActDo extends Game {
  static async setup(ctx) {
    const order = shuffle(ctx.onlinePlayers).map((player) => player.id);
    return { game: { phase: 'spin', order, performerId: order[0] } };
  }

  get performerId() {
    return this.state.performerId;
  }

  get performer() {
    return this.ctx.player(this.performerId);
  }

  get isPerformer() {
    return this.ctx.meId === this.performerId;
  }

  // True on the performer's phone, or on the host's phone when the performer has no phone.
  get controlsPerformer() {
    return this.ctx.canActFor(this.performerId);
  }

  get performerIsPhoneFree() {
    return this.ctx.isPhoneFree(this.performerId);
  }

  get category() {
    return CATEGORIES[this.state.category];
  }

  get instruction() {
    return this.state.category === 'draw' && this.performerIsPhoneFree ? PAPER_INSTRUCTION : this.category.instruction;
  }

  get prompt() {
    return this.state.challenge ?? this.ctx.hostSecret(this.performerId)?.prompt ?? this.ctx.secret?.prompt;
  }

  get guessKey() {
    return `guess-${this.round}`;
  }

  get audience() {
    return this.ctx.onlinePlayers.filter((player) => player.id !== this.performerId);
  }

  performerName() {
    return this.performer?.name ?? 'Someone';
  }

  performerCard(eyebrow) {
    const { avatar, name } = this.performer ?? { avatar: '❔', name: 'Someone' };
    return PromptCard({ eyebrow, text: `${avatar} ${name}` });
  }

  // Pass-the-phone card so a performer without a phone can see their secret prompt.
  phoneFreePromptCard() {
    if (!this.ctx.isHost || !this.performerIsPhoneFree || this.state.category === 'do') return null;
    return SecretCard({
      content: [h('span', { class: 'eyebrow' }, `${this.category.label} ${this.instruction}`), h('span', { class: 'secret-card__title' }, this.prompt)],
      hint: `${this.performer?.avatar} ${this.performerName()}'s prompt. Hand them the phone, then tap.`,
    });
  }

  render(view) {
    const renderers = {
      spin: () => this.renderSpin(view),
      ready: () => this.renderReady(view),
      perform: () => this.renderPerform(view),
      steal: () => this.renderSteal(view),
      judge: () => this.renderJudge(view),
      result: () => this.renderResult(view),
    };
    return renderers[this.phase]();
  }

  renderScreen(view) {
    const { ctx } = this;
    if (this.phase === 'perform') {
      const type = this.state.category;
      const parts = [Countdown({ endsAt: this.state.endsAt, duration: PERFORM_SECONDS })];
      if (type === 'do') {
        parts.push(PromptCard({ eyebrow: `${this.performerName()}'s challenge`, text: this.state.challenge, size: 'large' }));
        return parts;
      }
      parts.push(this.performerCard(type === 'draw' ? 'Guess the drawing by' : 'Guess what is being acted by'));
      if (type === 'draw' && !this.performerIsPhoneFree) {
        const viewer = DrawViewer();
        view.effect(() => viewer.update(ctx.room?.drawing));
        parts.push(h('div', { class: 'tv-drawing' }, viewer.el));
      } else {
        parts.push(PromptCard({ text: type === 'draw' ? '🖍️ Drawing on paper. Watch closely!' : '🎭 Watch closely!' }));
      }
      parts.push(PromptCard({ text: 'Type guesses on your phone, or shout them to the host!' }));
      parts.push(view.slot(() => this.renderFeed()));
      return parts;
    }
    if (this.phase === 'steal') {
      return [
        this.stealBanner(),
        Countdown({ endsAt: this.state.stealEndsAt, duration: STEAL_SECONDS }),
        this.stealView(view),
        view.slot(() => this.renderFeed()),
      ];
    }
    if (this.phase === 'judge') {
      return [
        PromptCard({ eyebrow: `Did ${this.performerName()} complete it?`, text: this.state.challenge, size: 'large' }),
        view.slot(() => PlayerStatus({
          players: this.audience,
          doneIds: Object.keys(ctx.inputs('judge')),
          label: 'Judge on your phones: pass or fail?',
        })),
      ];
    }
    return this.render(view);
  }

  spinHub() {
    const button = h('button', { type: 'button', class: 'wheel__spin' }, 'Spin');
    button.addEventListener('click', () => {
      button.disabled = true;
      button.textContent = '…';
      this.ctx.submitFor(this.performerId, 'spin', true);
    });
    return button;
  }

  renderSpin() {
    return [
      this.performerCard(this.isPerformer ? "It's your turn," : 'Next up:'),
      Wheel({ segments: WHEEL_SEGMENTS, hub: this.controlsPerformer ? this.spinHub() : null }),
      h('p', { class: 'muted center' }, this.controlsPerformer
        ? (this.isPerformer ? 'Tap the middle of the wheel to spin.' : `Tap the middle of the wheel to spin for ${this.performerName()}.`)
        : `Waiting for ${this.performerName()} to spin…`),
    ];
  }

  renderReady(view) {
    const showPrompt = this.state.category === 'do' || this.isPerformer;
    const animate = serverNow() - (this.state.spunAt ?? 0) < WHEEL_SPIN_MS;

    return h('div', { class: 'wheel-stage' },
      Wheel({ segments: WHEEL_SEGMENTS, resultId: this.state.category, animate }),
      h('div', { class: cx('stack', 'wheel-stage__result', animate && 'after-spin') },
        PromptCard({
          eyebrow: `${this.category.label} ${this.performerName()} will ${this.category.verb}…`,
          text: showPrompt ? this.prompt : '🤫 Top secret',
          detail: this.instruction,
          size: 'large',
        }),
        this.phoneFreePromptCard(),
        view.slot(() => (this.controlsPerformer
          ? Button({ label: '▶ Start the timer', onClick: () => this.ctx.submitFor(this.performerId, 'start', true) })
          : h('p', { class: 'muted center' }, 'Get ready! The timer starts when they tap Start.'))),
      ),
    );
  }

  renderPerform(view) {
    const { ctx } = this;
    const type = this.state.category;
    const parts = [Countdown({ endsAt: this.state.endsAt, duration: PERFORM_SECONDS })];

    if (type === 'do') {
      parts.push(PromptCard({ eyebrow: `${this.performerName()}'s challenge`, text: this.state.challenge, size: 'large' }));
      parts.push(view.slot(() => this.controlsPerformer && Button({
        label: '✋ Done!',
        onClick: () => ctx.submitFor(this.performerId, 'done', true),
      })));
      return parts;
    }

    if (this.isPerformer) {
      parts.push(PromptCard({ eyebrow: `You ${this.category.verb}`, text: this.prompt, detail: this.instruction }));
      if (type === 'draw') {
        parts.push(DrawPad({
          onStroke: (stroke) => { ctx.push('drawing/strokes', stroke); ctx.set('drawing/live', null); },
          onLive: (stroke) => ctx.set('drawing/live', stroke),
          onClear: () => ctx.set('drawing', null),
        }));
      }
    } else {
      parts.push(this.performerCard(type === 'draw' ? 'Guess the drawing by' : 'Guess what is being acted by'));
      parts.push(this.phoneFreePromptCard());
      if (type === 'draw' && this.performerIsPhoneFree) {
        parts.push(PromptCard({ text: '🖍️ Drawing on paper. Watch closely!' }));
      } else if (type === 'draw') {
        const viewer = DrawViewer();
        view.effect(() => viewer.update(ctx.room?.drawing));
        parts.push(viewer.el);
      }
      parts.push(AnswerInput({
        placeholder: 'Your guess',
        buttonLabel: 'Guess',
        onSubmit: async (text) => {
          await ctx.pushInput(this.guessKey, { text });
          return null;
        },
      }));
    }

    parts.push(this.guesserProxies(view));
    parts.push(view.slot(() => this.renderFeed()));
    return parts;
  }

  stealBanner() {
    return h('section', { class: 'steal-banner' },
      h('p', { class: 'steal-banner__title' }, '⚡ STEAL!'),
      h('p', {}, `Nobody got it. ${STEAL_SECONDS} seconds for anyone to steal it and hand out ${STEAL_SIPS} sips!`));
  }

  // The drawing stays up during a steal, but the pens are down.
  stealView(view) {
    if (this.state.category !== 'draw') return PromptCard({ text: `🎭 Shout it, type it: what was ${this.performerName()} acting?` });
    if (this.performerIsPhoneFree) return PromptCard({ text: '🖍️ Hold up the paper drawing!' });
    const viewer = DrawViewer();
    view.effect(() => viewer.update(this.ctx.room?.drawing));
    return h('div', { class: 'tv-drawing' }, viewer.el);
  }

  renderSteal(view) {
    const { ctx } = this;
    const parts = [this.stealBanner(), Countdown({ endsAt: this.state.stealEndsAt, duration: STEAL_SECONDS })];
    if (this.isPerformer) {
      parts.push(PromptCard({ text: 'Pens down! Everyone is trying to steal it… 😬' }));
    } else {
      parts.push(AnswerInput({
        placeholder: 'Quick! Your guess',
        buttonLabel: 'Steal',
        onSubmit: async (text) => {
          await ctx.pushInput(this.guessKey, { text });
          return null;
        },
      }));
      parts.push(this.stealView(view));
    }
    parts.push(this.guesserProxies(view));
    parts.push(view.slot(() => this.renderFeed()));
    return parts;
  }

  guesserProxies(view) {
    const { ctx } = this;
    return view.slot(() => this.proxyPanel((player) => ({
      control: Button({
        label: `✅ ${player.name} guessed it`,
        variant: 'secondary',
        size: 'small',
        onClick: () => ctx.pushInputFor(player.id, this.guessKey, { text: 'Said it out loud', confirmed: true }),
      }),
    }), this.audience.filter((player) => player.phoneFree), 'Tap when they shout the right answer.'));
  }

  renderFeed() {
    const handled = this.state.handled ?? {};
    const guesses = this.ctx.inputList(this.guessKey).slice(-FEED_LENGTH).reverse();
    if (!guesses.length) return null;
    return h('ul', { class: 'feed' }, guesses.map((guess) =>
      h('li', { class: 'feed__item' },
        h('span', {}, this.ctx.player(guess.playerId)?.avatar ?? '❔'),
        h('span', { class: 'feed__text' }, guess.text),
        h('span', { class: 'feed__result' }, handled[guess.id] === 'correct' ? '✅' : handled[guess.id] ? '❌' : '…'),
      ),
    ));
  }

  renderJudge(view) {
    const { ctx } = this;
    return [
      PromptCard({ eyebrow: `Did ${this.performerName()} complete it?`, text: this.state.challenge }),
      view.slot(() => (this.isPerformer
        ? h('p', { class: 'muted center' }, 'Everyone else is judging you… 😬')
        : VotePanel({ options: JUDGE_OPTIONS, selectedId: ctx.myInput('judge'), onVote: (id) => ctx.submit('judge', id) }))),
      view.slot(() => this.proxyPanel((player) => ({
        control: VotePanel({
          compact: true,
          options: JUDGE_OPTIONS,
          selectedId: ctx.inputs('judge')[player.id],
          onVote: (id) => ctx.submitFor(player.id, 'judge', id),
        }),
      }), this.audience.filter((player) => player.phoneFree))),
      view.slot(() => WaitingStatus({
        done: Object.keys(ctx.inputs('judge')).length,
        total: this.audience.length,
        verb: 'judged',
      })),
    ];
  }

  renderResult(view) {
    const { ctx } = this;
    return [
      PromptCard({ eyebrow: this.state.headline, text: this.state.reveal, size: 'large' }),
      view.slot(() => OutcomeList({ outcome: this.state.outcome, ctx })),
    ];
  }

  hostActions() {
    const { ctx } = this;
    const name = this.performerName();
    switch (this.phase) {
      case 'spin': return { next: { label: `🎡 Spin for ${name}`, onClick: () => ctx.submitFor(this.performerId, 'spin', true) } };
      case 'ready': return { next: { label: '▶ Start the timer', onClick: () => ctx.submitFor(this.performerId, 'start', true) } };
      case 'perform':
        return this.state.category === 'do'
          ? { next: { label: '✋ Done, judge it', onClick: () => this.transition(() => ({ game: { phase: 'judge' } })) } }
          : { waiting: '⏱ Guessing…' };
      case 'steal': return { waiting: '⚡ Steal!' };
      case 'judge': return { next: { label: 'Decide the challenge', onClick: () => this.judge() } };
      default: return { next: { label: 'Next player', onClick: () => this.nextTurn() } };
    }
  }

  lastCall() {
    const name = this.performerName();
    if (this.phase === 'spin') return { key: `spin-${this.round}`, label: `${name} spins in`, onExpire: () => this.spin() };
    if (this.phase === 'ready') return { key: `ready-${this.round}`, label: 'Timer starts in', onExpire: () => this.startTimer() };
    if (this.phase === 'judge') return { key: `judge-${this.round}`, onExpire: () => this.judge() };
    return null;
  }

  recap() {
    if (this.phase !== 'result') return null;
    const drawing = this.ctx.room?.drawing;
    const replayDrawing = this.state.category === 'draw' && drawing?.strokes;
    return {
      key: `turn-${this.round}`,
      build: () => ({
        title: this.state.headline,
        body: replayDrawing
          ? h('div', { class: 'recap-drawing' }, DrawReplay({ drawing, duration: REPLAY_MS }), h('p', { class: 'recap-drawing__answer' }, this.state.reveal))
          : RecapSpotlight({ avatar: this.performer?.avatar ?? '🎭', name: this.performerName(), detail: this.state.reveal }),
      }),
    };
  }

  soundCues(prev, next) {
    const cues = super.soundCues(prev, next).filter((cue) => !(cue === 'whoosh' && next.phase === 'ready'));
    const before = prev.handled ?? {};
    const added = Object.entries(next.handled ?? {}).filter(([id]) => !before[id]).map(([, result]) => result);
    if (added.includes('wrong')) cues.unshift('blip');
    if (added.includes('correct')) cues.unshift(next.phase === 'result' && prev.phase === 'steal' ? 'steal' : 'ding');
    if (prev.phase === 'perform' && next.phase === 'steal') cues.push('buzz');
    return cues;
  }

  hostUpdate() {
    const { ctx } = this;
    if (this.addLateJoiners()) return;
    const performerInput = (key) => ctx.inputs(key)[this.performerId];

    if (this.phase === 'spin' && performerInput('spin')) this.spin();
    if (this.phase === 'ready' && performerInput('start')) this.startTimer();
    if (this.phase === 'steal') {
      const handled = this.state.handled ?? {};
      const pending = ctx.inputList(this.guessKey).find((guess) => !handled[guess.id]);
      if (pending) this.processGuess(pending);
      else if (serverNow() >= this.state.stealEndsAt) this.endSteal();
    }
    if (this.phase === 'perform') {
      const timeUp = serverNow() >= this.state.endsAt;
      if (this.state.category === 'do') {
        if (timeUp || performerInput('done')) this.transition(() => ({ game: { phase: 'judge' } }));
      } else {
        const handled = this.state.handled ?? {};
        const pending = ctx.inputList(this.guessKey).find((guess) => !handled[guess.id]);
        if (pending) this.processGuess(pending);
        else if (timeUp) this.timeUp();
      }
    }
    if (this.phase === 'judge') {
      const judged = Object.keys(ctx.inputs('judge'));
      if (judged.length && this.audience.every((player) => judged.includes(player.id))) this.judge();
    }
  }

  addLateJoiners() {
    const { order } = this.state;
    const newcomers = this.ctx.onlinePlayers.filter((player) => !order.includes(player.id)).map((player) => player.id);
    if (!newcomers.length) return false;
    this.transition(() => ({ game: { order: [...order, ...newcomers], step: this.nextStep() } }));
    return true;
  }

  spin() {
    this.transition(async () => {
      const data = await loadData('draw-act-do');
      const category = pick(Object.keys(CATEGORIES));
      const used = this.state.used?.[category] ?? [];
      const fresh = data[category].map((_, index) => index).filter((index) => !used.includes(index));
      const index = pick(fresh.length ? fresh : data[category].map((_, i) => i));
      const item = data[category][index];
      const usedPatch = { ...(this.state.used ?? {}), [category]: fresh.length ? [...used, index] : [index] };

      const spunAt = serverNow();
      if (category === 'do') return { game: { phase: 'ready', category, challenge: item.text, used: usedPatch, spunAt } };
      return {
        game: { phase: 'ready', category, challenge: null, used: usedPatch, spunAt },
        secrets: {
          [this.performerId]: { prompt: item.text },
          [ANSWER_KEY]: { text: item.text, aliases: item.aliases ?? [] },
        },
      };
    });
  }

  startTimer() {
    this.transition(() => ({ game: { phase: 'perform', endsAt: deadline(PERFORM_SECONDS) } }));
  }

  processGuess(guess) {
    this.transition(() => {
      const handled = this.state.handled ?? {};
      const answer = this.ctx.hostSecret(ANSWER_KEY);
      const isOwnGuess = guess.playerId === this.performerId;
      const correct = !isOwnGuess && answer && (guess.confirmed || isMatch(guess.text, [answer.text, ...answer.aliases]));
      const patch = { handled: { ...handled, [guess.id]: correct ? 'correct' : 'wrong' }, step: this.nextStep() };
      if (!correct) return { game: patch };

      const guesser = this.ctx.player(guess.playerId);
      if (this.phase === 'steal') {
        return this.withOutcome(
          { ...patch, phase: 'result', headline: `🦹 ${guesser?.name} stole it!`, reveal: answer.text },
          [cheer(guess.playerId, `Stole it! Hand out ${STEAL_SIPS} sips`), penalize(this.performerId, 2, 'Nobody guessed in time')],
        );
      }
      return this.withOutcome(
        { ...patch, phase: 'result', headline: `${guesser?.name} guessed it!`, reveal: answer.text },
        [cheer(guess.playerId, 'Guessed it'), cheer(this.performerId, 'Great performance')],
      );
    });
  }

  // Out of time: everyone else gets a few seconds to steal it.
  timeUp() {
    this.transition(() => ({ game: { phase: 'steal', stealEndsAt: deadline(STEAL_SECONDS) } }));
  }

  endSteal() {
    this.transition(() => {
      const answer = this.ctx.hostSecret(ANSWER_KEY);
      return this.withOutcome(
        { phase: 'result', headline: "Time's up! It was…", reveal: answer?.text ?? '' },
        [penalize(this.performerId, 2, 'Nobody guessed it')],
      );
    });
  }

  judge() {
    this.transition(() => {
      const votes = Object.values(this.ctx.inputs('judge'));
      const passed = votes.filter((vote) => vote === 'pass').length >= votes.filter((vote) => vote === 'fail').length;
      return this.withOutcome(
        { phase: 'result', headline: passed ? 'Challenge passed! 🎉' : 'Challenge failed! 😬', reveal: this.state.challenge },
        [passed ? cheer(this.performerId, 'Passed the challenge') : penalize(this.performerId, 2, 'Failed the challenge')],
      );
    });
  }

  nextPerformer() {
    const { order } = this.state;
    const online = new Set(this.ctx.onlineIds(order));
    const start = order.indexOf(this.performerId);
    for (let offset = 1; offset <= order.length; offset += 1) {
      const id = order[(start + offset) % order.length];
      if (online.has(id)) return id;
    }
    return this.performerId;
  }

  nextTurn() {
    this.transition(() => ({
      game: {
        phase: 'spin',
        round: this.round + 1,
        performerId: this.nextPerformer(),
        category: null,
        challenge: null,
        handled: null,
        headline: null,
        reveal: null,
        endsAt: null,
        stealEndsAt: null,
        outcome: null,
      },
      secrets: null,
      clearInputs: true,
      extra: { drawing: null },
    }));
  }
}
