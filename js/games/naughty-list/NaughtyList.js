import { Game } from '../Game.js';
import { loadData } from '../../core/data.js';
import { sample, shuffle } from '../../core/random.js';
import { PROMPT_TYPES, guestPrompts } from '../../core/prompts.js';
import { penalize } from '../../core/outcomes.js';
import { countVotes, tallyRows, topVoted } from '../votes.js';
import { PromptCard } from '../../components/PromptCard.js';
import { VotePanel, playerOptions } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';
import { TallyList } from '../../components/TallyList.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PlayerStatus } from '../../components/PlayerStatus.js';
import { RecapBars } from '../../components/Recap.js';

const ROUNDS = 8;
const MAX_ROUNDS = 15;
const MAX_PENALTY = 3;

export class NaughtyList extends Game {
  static async setup(ctx) {
    const guest = shuffle(guestPrompts(ctx.room, PROMPT_TYPES.naughty)).slice(0, MAX_ROUNDS).map((text) => ({ text, guest: true }));
    const fill = sample(await loadData('naughty-list'), Math.max(0, ROUNDS - guest.length)).map((text) => ({ text }));
    return { game: { phase: 'vote', prompts: shuffle([...guest, ...fill]) } };
  }

  get prompt() {
    return this.state.prompts[this.round];
  }

  get voteKey() {
    return `vote-${this.round}`;
  }

  get isLastRound() {
    return this.round >= this.state.prompts.length - 1;
  }

  promptCard() {
    return PromptCard({
      eyebrow: `Prompt ${this.round + 1} of ${this.state.prompts.length}`,
      text: `Who is most likely to ${this.prompt.text}?`,
      detail: this.prompt.guest && '✍️ Written by someone here',
      size: 'large',
    });
  }

  render(view) {
    return this.phase === 'vote' ? this.renderVote(view) : this.renderReveal(view);
  }

  renderScreen(view) {
    if (this.phase !== 'vote') return this.renderReveal(view);
    return [
      this.promptCard(),
      view.slot(() => PlayerStatus({
        players: this.ctx.onlinePlayers,
        doneIds: Object.keys(this.ctx.inputs(this.voteKey)),
        label: 'Vote on your phones!',
      })),
    ];
  }

  renderVote(view) {
    const { ctx } = this;
    return [
      this.promptCard(),
      view.slot(() => VotePanel({
        options: playerOptions(ctx.onlinePlayers, ctx.meId),
        selectedId: ctx.myInput(this.voteKey),
        onVote: (id) => ctx.submit(this.voteKey, id),
      })),
      view.slot(() => WaitingStatus({
        done: Object.keys(ctx.inputs(this.voteKey)).length,
        total: ctx.onlinePlayers.length,
        verb: 'voted',
      })),
      view.slot(() => this.proxyPanel((player) => ({
        control: VotePanel({
          compact: true,
          options: playerOptions(ctx.onlinePlayers),
          selectedId: ctx.inputs(this.voteKey)[player.id],
          onVote: (id) => ctx.submitFor(player.id, this.voteKey, id),
        }),
      }))),
    ];
  }

  renderReveal(view) {
    const { ctx } = this;
    return [
      this.promptCard(),
      view.slot(() => this.state.winners?.length
        ? TallyList({ rows: tallyRows(ctx, this.state.counts ?? {}, this.state.winners) })
        : PromptCard({ text: 'Nobody voted!' })),
      view.slot(() => OutcomeList({ outcome: this.state.outcome, ctx })),
    ];
  }

  hostActions() {
    if (this.phase === 'vote') return { next: { label: 'Reveal the votes', onClick: () => this.reveal() } };
    return this.isLastRound
      ? { next: { label: '🎁 Play again', onClick: () => this.restart() } }
      : { next: { label: 'Next prompt', onClick: () => this.next() } };
  }

  lastCall() {
    return this.phase === 'vote' ? { key: this.voteKey, onExpire: () => this.reveal() } : null;
  }

  recap() {
    if (this.phase !== 'reveal' || !this.state.winners?.length) return null;
    return {
      key: `reveal-${this.round}`,
      build: () => ({
        title: `Most likely to ${this.prompt.text}`,
        body: RecapBars({ rows: tallyRows(this.ctx, this.state.counts ?? {}, this.state.winners) }),
      }),
    };
  }

  soundCues(prev, next) {
    const cues = super.soundCues(prev, next);
    if (prev.round !== next.round) cues.push('pop');
    return cues;
  }

  hostUpdate() {
    if (this.phase !== 'vote') return;
    const voters = Object.keys(this.ctx.inputs(this.voteKey));
    const waitingOn = this.ctx.onlinePlayers.filter((player) => !voters.includes(player.id));
    if (voters.length && !waitingOn.length) this.reveal();
  }

  reveal() {
    this.transition(() => {
      const votes = this.ctx.inputs(this.voteKey);
      const counts = countVotes(votes);
      const { max, ids: winners } = topVoted(counts);
      const entries = winners.map((id) => penalize(id, Math.min(max, MAX_PENALTY), `${max} vote${max === 1 ? '' : 's'}`));
      return this.withOutcome({ phase: 'reveal', counts, winners }, entries);
    });
  }

  next() {
    this.transition(() => ({
      game: { phase: 'vote', round: this.round + 1, counts: null, winners: null, outcome: null },
    }));
  }
}
