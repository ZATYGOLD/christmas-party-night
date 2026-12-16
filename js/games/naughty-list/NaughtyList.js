import { Game } from '../Game.js';
import { loadData } from '../../core/data.js';
import { sample } from '../../core/random.js';
import { award, penalize } from '../../core/scoring.js';
import { countVotes, tallyRows, topVoted } from '../votes.js';
import { PromptCard } from '../../components/PromptCard.js';
import { VotePanel, playerOptions } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';
import { HostControls } from '../../components/HostControls.js';
import { TallyList } from '../../components/TallyList.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PlayerStatus } from '../../components/PlayerStatus.js';

const ROUNDS = 8;
const MAX_PENALTY = 3;

export class NaughtyList extends Game {
  static async setup() {
    const prompts = sample(await loadData('naughty-list'), ROUNDS);
    return { game: { phase: 'vote', prompts } };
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
      text: `Who is most likely to ${this.prompt}?`,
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
      view.slot(() => ctx.isHost && HostControls({
        actions: [{ label: 'Reveal votes now', variant: 'secondary', onClick: () => this.reveal() }],
      })),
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
      view.slot(() => ctx.isHost && HostControls({
        actions: this.isLastRound
          ? [{ label: '🎁 Play again', onClick: () => this.restart() }]
          : [{ label: 'Next prompt →', onClick: () => this.next() }],
      })),
    ];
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
      const entries = [
        ...winners.map((id) => penalize(id, Math.min(max, MAX_PENALTY), 'Most votes')),
        ...Object.entries(votes)
          .filter(([, target]) => winners.includes(target))
          .map(([voter]) => award(voter, 1, 'Voted with the crowd')),
      ];
      return this.withOutcome({ phase: 'reveal', counts, winners }, entries);
    });
  }

  next() {
    this.transition(() => ({
      game: { phase: 'vote', round: this.round + 1, counts: null, winners: null, outcome: null },
    }));
  }
}
