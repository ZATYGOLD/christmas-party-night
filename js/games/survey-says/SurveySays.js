import { Game } from '../Game.js';
import { h, cx } from '../../core/dom.js';
import { loadData } from '../../core/data.js';
import { sample, shuffle } from '../../core/random.js';
import { cheer, penalize } from '../../core/outcomes.js';
import { isMatch } from '../../core/text.js';
import { AnswerInput } from '../../components/AnswerInput.js';
import { HostControls } from '../../components/HostControls.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PromptCard } from '../../components/PromptCard.js';

const BOARDS = 4;
const MAX_STRIKES = 3;
const FEED_LENGTH = 6;
const TEAMS = {
  a: { name: 'Team Rudolph', emoji: '🔴' },
  b: { name: 'Team Frosty', emoji: '⚪' },
};
const RESULT_LABELS = {
  correct: '✅',
  strike: '❌',
  repeat: '🔁 Already up',
  wrong: '❌',
  ignored: '⏳ Not your turn',
};

const otherTeam = (team) => (team === 'a' ? 'b' : 'a');
const teamLabel = (team) => `${TEAMS[team].emoji} ${TEAMS[team].name}`;

export class SurveySays extends Game {
  static async setup(ctx) {
    const players = shuffle(ctx.onlinePlayers).map((player) => player.id);
    const teams = { a: players.filter((_, i) => i % 2 === 0), b: players.filter((_, i) => i % 2 === 1) };
    const boards = sample(await loadData('survey-says'), BOARDS);
    return { game: { ...SurveySays.boardState(0), boards, teams } };
  }

  static boardState(round) {
    return {
      phase: 'board',
      round,
      control: round % 2 === 0 ? 'a' : 'b',
      revealed: null,
      strikes: 0,
      handled: null,
      winner: null,
      outcome: null,
    };
  }

  get board() {
    return this.state.boards[this.round];
  }

  get guessKey() {
    return `guess-${this.round}`;
  }

  get guessingTeam() {
    return this.phase === 'steal' ? otherTeam(this.state.control) : this.state.control;
  }

  get myTeam() {
    const { teams } = this.state;
    return Object.keys(teams).find((team) => teams[team].includes(this.ctx.meId)) ?? null;
  }

  isRevealed(index) {
    return Boolean(this.state.revealed?.[index]);
  }

  render(view) {
    return [
      PromptCard({ eyebrow: `Board ${this.round + 1} of ${this.state.boards.length}`, text: this.board.question }),
      view.slot(() => this.renderTeams()),
      view.slot(() => this.renderBoard()),
      this.phase === 'result' ? this.renderResult(view) : this.renderPlay(view),
    ];
  }

  renderTeams() {
    const { control } = this.state;
    return h('div', { class: 'team-scores' }, Object.keys(TEAMS).map((team) =>
      h('div', { class: cx('team-score', team === this.guessingTeam && this.phase !== 'result' && 'is-active', team === this.myTeam && 'is-mine') },
        h('span', { class: 'team-score__name' }, teamLabel(team)),
        h('span', { class: 'team-score__members' }, this.state.teams[team].map((id) => this.ctx.player(id)?.avatar).filter(Boolean).join(' ')),
        team === this.myTeam && h('span', { class: 'badge' }, 'Your team'),
        team === control && this.phase === 'board' && h('span', { class: 'badge badge--gold' }, 'Guessing'),
      ),
    ));
  }

  renderBoard() {
    const showAll = this.phase === 'result';
    return h('div', { class: 'survey-board' },
      this.board.answers.map((answer, index) => {
        const revealed = this.isRevealed(index);
        return h('div', { class: cx('survey-answer', revealed && 'is-revealed', !revealed && showAll && 'is-missed') },
          h('span', { class: 'survey-answer__rank' }, index + 1),
          h('span', { class: 'survey-answer__text' }, revealed || showAll ? answer.text : '• • •'),
          h('span', { class: 'survey-answer__points' }, revealed || showAll ? answer.points : ''),
        );
      }),
      h('div', { class: 'survey-board__footer' },
        h('span', { class: 'strikes' }, '❌'.repeat(this.state.strikes ?? 0) || 'No strikes'),
      ),
    );
  }

  renderPlay(view) {
    const { ctx } = this;
    const team = this.guessingTeam;
    const banner = this.phase === 'steal'
      ? PromptCard({ eyebrow: '⚡ Steal!', text: `${teamLabel(team)} gets ONE guess to steal the board.` })
      : PromptCard({ eyebrow: 'Guessing now', text: teamLabel(team), detail: 'Name an answer on the board. Each miss is a strike (drink 1 each)!' });

    const input = AnswerInput({
      placeholder: 'Your team’s answer',
      buttonLabel: 'Guess',
      onSubmit: async (text) => {
        await ctx.pushInput(this.guessKey, { text });
        return null;
      },
    });
    const waiting = h('p', { class: 'muted center' }, `Waiting for ${teamLabel(team)}…`);
    const proxyInput = AnswerInput({
      placeholder: `Type their answer for ${TEAMS[team].name}`,
      buttonLabel: 'Guess',
      onSubmit: async (text) => {
        const member = this.phoneFreeMember(team);
        if (member) await ctx.pushInputFor(member, this.guessKey, { text });
        return null;
      },
    });
    const proxyLabel = h('p', { class: 'eyebrow' }, '📵 For players without phones');
    view.effect(() => {
      const canGuess = this.myTeam === team;
      const canProxy = ctx.isHost && !canGuess && Boolean(this.phoneFreeMember(team));
      input.hidden = !canGuess;
      waiting.hidden = canGuess;
      proxyInput.hidden = !canProxy;
      proxyLabel.hidden = !canProxy;
    });

    return [banner, input, waiting, proxyLabel, proxyInput, view.slot(() => this.renderFeed())];
  }

  renderFeed() {
    const handled = this.state.handled ?? {};
    const guesses = this.ctx.inputList(this.guessKey).slice(-FEED_LENGTH).reverse();
    if (!guesses.length) return null;
    return h('ul', { class: 'feed' }, guesses.map((guess) => {
      const player = this.ctx.player(guess.playerId);
      return h('li', { class: 'feed__item' },
        h('span', {}, player?.avatar ?? '❔'),
        h('span', { class: 'feed__text' }, guess.text),
        h('span', { class: 'feed__result' }, RESULT_LABELS[handled[guess.id]] ?? '…'),
      );
    }));
  }

  renderResult(view) {
    const { ctx } = this;
    const isLast = this.round >= this.state.boards.length - 1;
    return [
      PromptCard({ eyebrow: 'Board won by', text: teamLabel(this.state.winner), size: 'large' }),
      view.slot(() => OutcomeList({ outcome: this.state.outcome, ctx })),
      view.slot(() => ctx.isHost && HostControls({
        actions: isLast
          ? [{ label: '📋 Play again', onClick: () => this.restart() }]
          : [{ label: 'Next board →', onClick: () => this.nextBoard() }],
      })),
    ];
  }

  phoneFreeMember(team) {
    return this.state.teams[team].find((id) => this.ctx.isPhoneFree(id)) ?? null;
  }

  assignLateJoiners() {
    const { teams } = this.state;
    const assigned = new Set([...teams.a, ...teams.b]);
    const newcomers = this.ctx.onlinePlayers.filter((player) => !assigned.has(player.id));
    if (!newcomers.length) return false;

    this.transition(() => {
      const next = { a: [...teams.a], b: [...teams.b] };
      for (const player of newcomers) (next.a.length <= next.b.length ? next.a : next.b).push(player.id);
      return { game: { teams: next, step: this.nextStep() } };
    });
    return true;
  }

  soundCues(prev, next) {
    const cues = super.soundCues(prev, next).filter((cue) => cue !== 'whoosh');
    const before = prev.handled ?? {};
    const added = Object.entries(next.handled ?? {}).filter(([id]) => !before[id]).map(([, result]) => result);
    if (added.includes('correct')) cues.unshift('ding');
    if (added.some((result) => result === 'strike' || result === 'wrong')) cues.unshift('buzz');
    if (prev.phase !== 'steal' && next.phase === 'steal') cues.push('whoosh');
    return cues;
  }

  hostUpdate() {
    if (this.assignLateJoiners()) return;
    if (this.phase === 'result') return;
    const handled = this.state.handled ?? {};
    const pending = this.ctx.inputList(this.guessKey).find((guess) => !handled[guess.id]);
    if (pending) this.processGuess(pending);
  }

  processGuess(guess) {
    this.transition(() => {
      const team = this.guessingTeam;
      const mark = (result) => ({ ...(this.state.handled ?? {}), [guess.id]: result });
      const base = { step: this.nextStep() };

      if (!this.state.teams[team].includes(guess.playerId)) {
        return { game: { ...base, handled: mark('ignored') } };
      }

      const answers = this.board.answers;
      const matchIndex = answers.findIndex((answer) => isMatch(guess.text, [answer.text, ...(answer.aliases ?? [])]));
      const isNew = matchIndex >= 0 && !this.isRevealed(matchIndex);
      const revealed = answers.map((_, index) => index === matchIndex || this.isRevealed(index));

      if (this.phase === 'steal') {
        const winner = isNew ? team : this.state.control;
        return this.finishBoard({ ...base, revealed, handled: mark(isNew ? 'correct' : 'wrong') }, winner, !isNew);
      }

      if (matchIndex >= 0 && !isNew) return { game: { ...base, handled: mark('repeat') } };

      if (isNew) {
        const allRevealed = answers.every((_, index) => revealed[index]);
        const patch = { ...base, revealed, handled: mark('correct') };
        return allRevealed ? this.finishBoard(patch, team, false) : { game: patch };
      }

      const strikes = (this.state.strikes ?? 0) + 1;
      const patch = { ...base, strikes, handled: mark('strike') };
      return { game: strikes >= MAX_STRIKES ? { ...patch, phase: 'steal' } : patch };
    });
  }

  finishBoard(patch, winner, stealFailed) {
    const { teams, control } = this.state;
    const loser = otherTeam(winner);
    const stealTeam = otherTeam(control);
    const strikes = patch.strikes ?? this.state.strikes ?? 0;

    const entries = [
      ...teams[winner].map((id) => cheer(id, 'Won the board')),
      ...teams[loser].map((id) => penalize(id, 2, 'Lost the board')),
      ...(strikes ? teams[control].map((id) => penalize(id, strikes, `${strikes} strike${strikes === 1 ? '' : 's'}`)) : []),
      ...(stealFailed ? teams[stealTeam].map((id) => penalize(id, 1, 'Missed the steal')) : []),
    ];

    return this.withOutcome({
      ...patch,
      phase: 'result',
      winner,
    }, entries);
  }

  nextBoard() {
    this.transition(() => ({ game: SurveySays.boardState(this.round + 1) }));
  }
}
