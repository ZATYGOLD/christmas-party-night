import { Game } from '../Game.js';
import { h } from '../../core/dom.js';
import { deadline, serverNow } from '../../core/clock.js';
import { loadData } from '../../core/data.js';
import { sample } from '../../core/random.js';
import { award, penalize } from '../../core/scoring.js';
import { isMatch } from '../../core/text.js';
import { AnswerInput } from '../../components/AnswerInput.js';
import { Button } from '../../components/Button.js';
import { Countdown } from '../../components/Countdown.js';
import { HostControls } from '../../components/HostControls.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PlayerStatus } from '../../components/PlayerStatus.js';
import { PromptCard } from '../../components/PromptCard.js';
import { VotePanel, playerOptions } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';

const ROUNDS = 10;
const ANSWER_SECONDS = 25;
const PLACE_POINTS = [3, 2];
const GIFT_SIPS = 2;
const WRONG_MESSAGES = ['Not quite! Try again.', 'Nope! Keep guessing.', 'Close? Try again!'];

export class EmojiCarols extends Game {
  static async setup() {
    const puzzles = sample(await loadData('emoji-carols'), ROUNDS);
    return { game: { phase: 'question', puzzles, endsAt: deadline(ANSWER_SECONDS) } };
  }

  get puzzle() {
    return this.state.puzzles[this.round];
  }

  get answerKey() {
    return `answer-${this.round}`;
  }

  get isLastRound() {
    return this.round >= this.state.puzzles.length - 1;
  }

  emojiCard() {
    return PromptCard({
      eyebrow: `${this.puzzle.type} ${this.round + 1} of ${this.state.puzzles.length}`,
      text: this.puzzle.emoji,
      size: 'emoji',
    });
  }

  render(view) {
    return this.phase === 'question' ? this.renderQuestion(view) : this.renderReveal(view);
  }

  renderScreen(view) {
    if (this.phase !== 'question') return this.renderReveal(view);
    return [
      this.emojiCard(),
      Countdown({ endsAt: this.state.endsAt, duration: ANSWER_SECONDS }),
      view.slot(() => PlayerStatus({
        players: this.ctx.onlinePlayers,
        doneIds: Object.keys(this.ctx.inputs(this.answerKey)),
        label: 'Type the title on your phone, or shout it to the host!',
      })),
    ];
  }

  renderQuestion(view) {
    const { ctx } = this;
    const input = AnswerInput({
      placeholder: 'Type the title',
      buttonLabel: 'Guess',
      onSubmit: async (text) => {
        if (!isMatch(text, [this.puzzle.answer, ...(this.puzzle.aliases ?? [])])) {
          return WRONG_MESSAGES[Math.floor(Math.random() * WRONG_MESSAGES.length)];
        }
        await ctx.submit(this.answerKey, { at: serverNow() });
        return null;
      },
    });
    const solved = h('p', { class: 'notice notice--info center' }, '🎉 You got it! Waiting for the others…');
    view.effect(() => {
      const hasSolved = Boolean(ctx.myInput(this.answerKey));
      input.hidden = hasSolved;
      solved.hidden = !hasSolved;
    });

    return [
      this.emojiCard(),
      Countdown({ endsAt: this.state.endsAt, duration: ANSWER_SECONDS }),
      input,
      solved,
      view.slot(() => this.proxyPanel((player) => (ctx.inputs(this.answerKey)[player.id]
        ? { status: 'got it ✅' }
        : {
          control: Button({
            label: `✅ ${player.name} said it`,
            variant: 'secondary',
            size: 'small',
            onClick: () => ctx.submitFor(player.id, this.answerKey, { at: serverNow() }),
          }),
        }), undefined, 'Tap when they shout the right answer.')),
      view.slot(() => WaitingStatus({
        done: Object.keys(ctx.inputs(this.answerKey)).length,
        total: ctx.onlinePlayers.length,
        verb: 'got it',
      })),
    ];
  }

  renderReveal(view) {
    const { ctx } = this;
    return [
      this.emojiCard(),
      PromptCard({ eyebrow: 'Answer', text: this.puzzle.answer, size: 'large' }),
      view.slot(() => this.renderGift()),
      view.slot(() => OutcomeList({ outcome: this.state.outcome, ctx })),
      view.slot(() => ctx.isHost && HostControls({
        actions: this.isLastRound
          ? [{ label: '🎶 Play again', onClick: () => this.restart() }]
          : [{ label: 'Next song →', onClick: () => this.next() }],
      })),
    ];
  }

  renderGift() {
    const { ctx } = this;
    const { giverId, gift } = this.state;
    if (!giverId) return null;
    const giver = ctx.player(giverId);
    if (gift) {
      const target = ctx.player(gift.to);
      return PromptCard({ text: `🎁 ${giver?.name} gave ${GIFT_SIPS} sips to ${target?.avatar} ${target?.name}!` });
    }
    if (!ctx.canActFor(giverId)) {
      return h('p', { class: 'muted center' }, `${giver?.avatar} ${giver?.name} is choosing who gets ${GIFT_SIPS} sips…`);
    }
    const title = giverId === ctx.meId
      ? `🎁 Fastest! Give ${GIFT_SIPS} sips to…`
      : `🎁 ${giver?.name} was fastest! Ask who gets ${GIFT_SIPS} sips…`;
    return h('section', { class: 'card stack' },
      h('h2', { class: 'card__title' }, title),
      VotePanel({
        options: playerOptions(ctx.onlinePlayers.filter((player) => player.id !== giverId)),
        selectedId: ctx.inputs('gift')[giverId],
        onVote: (id) => ctx.submitFor(giverId, 'gift', id),
      }),
    );
  }

  hostUpdate() {
    if (this.phase === 'question') {
      const solved = Object.keys(this.ctx.inputs(this.answerKey));
      const everyone = this.ctx.onlinePlayers.every((player) => solved.includes(player.id));
      if ((solved.length && everyone) || serverNow() >= this.state.endsAt) this.reveal();
    }
    if (this.phase === 'reveal' && this.state.giverId && !this.state.gift) {
      const target = this.ctx.inputs('gift')[this.state.giverId];
      if (target) this.giveSips(target);
    }
  }

  reveal() {
    this.transition(() => {
      const answers = this.ctx.inputs(this.answerKey);
      const solvers = Object.entries(answers).sort((a, b) => a[1].at - b[1].at).map(([id]) => id);
      const missed = this.ctx.onlinePlayers.map((player) => player.id).filter((id) => !solvers.includes(id));
      const slowest = !missed.length && solvers.length > 1 ? [solvers.at(-1)] : [];

      const entries = [
        ...solvers.map((id, index) => award(id, PLACE_POINTS[index] ?? 1, index === 0 ? 'Fastest' : 'Got it')),
        ...missed.map((id) => penalize(id, 1, 'Missed it')),
        ...slowest.map((id) => penalize(id, 1, 'Slowest')),
      ];
      const giverId = this.ctx.drinkingMode && solvers.length ? solvers[0] : null;
      return this.withOutcome({ phase: 'reveal', giverId }, entries);
    });
  }

  giveSips(targetId) {
    this.transition(() => {
      const giver = this.ctx.player(this.state.giverId);
      const entries = [...(this.state.outcome?.entries ?? []), penalize(targetId, GIFT_SIPS, `Gift from ${giver?.name}`)];
      return {
        game: {
          gift: { to: targetId },
          outcome: { ...this.state.outcome, entries },
          step: this.nextStep(),
        },
      };
    });
  }

  next() {
    this.transition(() => ({
      game: {
        phase: 'question',
        round: this.round + 1,
        endsAt: deadline(ANSWER_SECONDS),
        giverId: null,
        gift: null,
        outcome: null,
      },
      clearInputs: true,
    }));
  }
}
