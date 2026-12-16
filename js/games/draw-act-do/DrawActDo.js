import { Game } from '../Game.js';
import { h } from '../../core/dom.js';
import { deadline, serverNow } from '../../core/clock.js';
import { loadData } from '../../core/data.js';
import { pick, shuffle } from '../../core/random.js';
import { award, penalize } from '../../core/scoring.js';
import { isMatch } from '../../core/text.js';
import { AnswerInput } from '../../components/AnswerInput.js';
import { Button } from '../../components/Button.js';
import { Countdown } from '../../components/Countdown.js';
import { DrawPad, DrawViewer } from '../../components/Drawing.js';
import { HostControls } from '../../components/HostControls.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PromptCard } from '../../components/PromptCard.js';
import { VotePanel } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';
import { Wheel } from '../../components/Wheel.js';

const PERFORM_SECONDS = 60;
const FEED_LENGTH = 6;
const ANSWER_KEY = 'answer';
const CATEGORIES = {
  draw: { label: '🎨', color: '#b8322a', verb: 'draw', instruction: 'Draw it! No letters or numbers.' },
  act: { label: '🎭', color: '#2f7a4b', verb: 'act out', instruction: 'Act it out! No talking or sounds.' },
  do: { label: '🏃', color: '#b8862a', verb: 'do', instruction: 'Complete the challenge before time runs out!' },
};
const WHEEL_SEGMENTS = Object.entries(CATEGORIES).map(([id, { label, color }]) => ({ id, label, color }));
const JUDGE_OPTIONS = [
  { id: 'pass', avatar: '✅', name: 'Pass' },
  { id: 'fail', avatar: '❌', name: 'Fail' },
];

export class DrawActDo extends Game {
  static minPlayers = 3;

  static async setup(ctx) {
    return { game: { phase: 'spin', order: shuffle(ctx.onlinePlayers).map((player) => player.id) } };
  }

  get performerId() {
    const { order } = this.state;
    return order[this.round % order.length];
  }

  get performer() {
    return this.ctx.player(this.performerId);
  }

  get isPerformer() {
    return this.ctx.meId === this.performerId;
  }

  get category() {
    return CATEGORIES[this.state.category];
  }

  get guessKey() {
    return `guess-${this.round}`;
  }

  get audience() {
    return this.ctx.onlinePlayers.filter((player) => player.id !== this.performerId);
  }

  performerCard(eyebrow) {
    const { avatar, name } = this.performer ?? { avatar: '❔', name: 'Someone' };
    return PromptCard({ eyebrow, text: `${avatar} ${name}` });
  }

  render(view) {
    const renderers = {
      spin: () => this.renderSpin(view),
      ready: () => this.renderReady(view),
      perform: () => this.renderPerform(view),
      judge: () => this.renderJudge(view),
      result: () => this.renderResult(view),
    };
    return renderers[this.phase]();
  }

  renderSpin(view) {
    return [
      this.performerCard("It's your turn,"),
      Wheel({ segments: WHEEL_SEGMENTS }),
      view.slot(() => (this.isPerformer
        ? Button({ label: '🎡 Spin the wheel!', onClick: () => this.ctx.submit('spin', true) })
        : h('p', { class: 'muted center' }, `Waiting for ${this.performer?.name} to spin…`))),
    ];
  }

  renderReady(view) {
    const { ctx } = this;
    const category = this.category;
    const prompt = this.state.challenge ?? ctx.secret?.prompt;
    const showPrompt = this.state.category === 'do' || this.isPerformer;

    return [
      Wheel({ segments: WHEEL_SEGMENTS, resultId: this.state.category }),
      h('div', { class: 'reveal-later stack' },
        PromptCard({
          eyebrow: `${category.label} ${this.performer?.name} will ${category.verb}…`,
          text: showPrompt ? prompt : '🤫 Top secret',
          detail: category.instruction,
          size: 'large',
        }),
        view.slot(() => (this.isPerformer
          ? Button({ label: '▶ Start the timer', onClick: () => ctx.submit('start', true) })
          : h('p', { class: 'muted center' }, 'Get ready! The timer starts when they tap Start.'))),
      ),
    ];
  }

  renderPerform(view) {
    const { ctx } = this;
    const type = this.state.category;
    const parts = [Countdown({ endsAt: this.state.endsAt, duration: PERFORM_SECONDS })];

    if (type === 'do') {
      parts.push(PromptCard({ eyebrow: `${this.performer?.name}'s challenge`, text: this.state.challenge, size: 'large' }));
      parts.push(view.slot(() => this.isPerformer && Button({ label: '✋ Done!', onClick: () => ctx.submit('done', true) })));
      return parts;
    }

    if (this.isPerformer) {
      parts.push(PromptCard({ eyebrow: `You ${this.category.verb}`, text: ctx.secret?.prompt, detail: this.category.instruction }));
      if (type === 'draw') {
        parts.push(DrawPad({
          onStroke: (stroke) => { ctx.push('drawing/strokes', stroke); ctx.set('drawing/live', null); },
          onLive: (stroke) => ctx.set('drawing/live', stroke),
          onClear: () => ctx.set('drawing', null),
        }));
      }
    } else {
      parts.push(this.performerCard(type === 'draw' ? 'Guess the drawing by' : 'Guess what is being acted by'));
      if (type === 'draw') {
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

    parts.push(view.slot(() => this.renderFeed()));
    return parts;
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
      PromptCard({ eyebrow: `Did ${this.performer?.name} complete it?`, text: this.state.challenge }),
      view.slot(() => (this.isPerformer
        ? h('p', { class: 'muted center' }, 'Everyone else is judging you… 😬')
        : VotePanel({ options: JUDGE_OPTIONS, selectedId: ctx.myInput('judge'), onVote: (id) => ctx.submit('judge', id) }))),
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
      view.slot(() => ctx.isHost && HostControls({
        actions: [{ label: 'Next player →', onClick: () => this.nextTurn() }],
      })),
    ];
  }

  hostUpdate() {
    const { ctx } = this;
    const performerInput = (key) => ctx.inputs(key)[this.performerId];

    if (this.phase === 'spin' && performerInput('spin')) this.spin();
    if (this.phase === 'ready' && performerInput('start')) this.startTimer();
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

  spin() {
    this.transition(async () => {
      const data = await loadData('draw-act-do');
      const category = pick(Object.keys(CATEGORIES));
      const used = this.state.used?.[category] ?? [];
      const fresh = data[category].map((_, index) => index).filter((index) => !used.includes(index));
      const index = pick(fresh.length ? fresh : data[category].map((_, i) => i));
      const item = data[category][index];
      const usedPatch = { ...(this.state.used ?? {}), [category]: fresh.length ? [...used, index] : [index] };

      if (category === 'do') return { game: { phase: 'ready', category, challenge: item.text, used: usedPatch } };
      return {
        game: { phase: 'ready', category, challenge: null, used: usedPatch },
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
      const correct = guess.playerId !== this.performerId && answer && isMatch(guess.text, [answer.text, ...answer.aliases]);
      const patch = { handled: { ...handled, [guess.id]: correct ? 'correct' : 'wrong' }, step: this.nextStep() };
      if (!correct) return { game: patch };

      const guesser = this.ctx.player(guess.playerId);
      return this.withOutcome(
        { ...patch, phase: 'result', headline: `${guesser?.name} guessed it!`, reveal: answer.text },
        [award(guess.playerId, 2, 'Guessed it'), award(this.performerId, 2, 'Great performance')],
      );
    });
  }

  timeUp() {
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
        [passed ? award(this.performerId, 2, 'Passed the challenge') : penalize(this.performerId, 1, 'Failed the challenge')],
      );
    });
  }

  nextTurn() {
    this.transition(() => {
      const order = this.state.order;
      const online = new Set(this.ctx.onlineIds(order));
      let round = this.round + 1;
      while (!online.has(order[round % order.length]) && round < this.round + order.length) round += 1;
      return {
        game: { phase: 'spin', round, category: null, challenge: null, handled: null, headline: null, reveal: null, endsAt: null, outcome: null },
        secrets: null,
        clearInputs: true,
        extra: { drawing: null },
      };
    });
  }
}
