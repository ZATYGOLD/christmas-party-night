import { Game } from '../Game.js';
import { h } from '../../core/dom.js';
import { deadline, serverNow } from '../../core/clock.js';
import { loadData } from '../../core/data.js';
import { pick, shuffle } from '../../core/random.js';
import { cheer, penalize } from '../../core/outcomes.js';
import { isMatch } from '../../core/text.js';
import { countVotes, tallyRows, topVoted } from '../votes.js';
import { AnswerInput } from '../../components/AnswerInput.js';
import { Button } from '../../components/Button.js';
import { Countdown } from '../../components/Countdown.js';
import { OutcomeList } from '../../components/OutcomeList.js';
import { PlayerOrder } from '../../components/PlayerOrder.js';
import { PlayerStatus } from '../../components/PlayerStatus.js';
import { PromptCard } from '../../components/PromptCard.js';
import { SecretCard } from '../../components/SecretCard.js';
import { TallyList } from '../../components/TallyList.js';
import { VotePanel, playerOptions } from '../../components/VotePanel.js';
import { WaitingStatus } from '../../components/WaitingStatus.js';
import { SusMeter } from '../../components/SusMeter.js';
import { RecapSpotlight } from '../../components/Recap.js';

const TWO_ELVES_FROM = 8;
const GUESS_SECONDS = 30;
const ANSWER_KEY = 'answer';
const SUS_KEY = 'sus';
const DUEL_OPTIONS = [
  { id: 'elf', avatar: '🧝', name: 'Elf!' },
  { id: 'clear', avatar: '😇', name: 'Innocent' },
];

export class WhosTheElf extends Game {
  static async setup(ctx) {
    const { word, category, aliases = [] } = pick(await loadData('whos-the-elf'));
    const players = shuffle(ctx.onlinePlayers);
    const duel = players.length === 2;
    const elfCount = duel ? Math.round(Math.random()) : players.length >= TWO_ELVES_FROM ? 2 : 1;
    const elves = players.slice(0, elfCount).map((player) => player.id);

    const secrets = { [ANSWER_KEY]: { word, aliases } };
    for (const player of players) {
      secrets[player.id] = elves.includes(player.id) ? { role: 'elf' } : { role: 'helper', word };
    }

    return {
      game: {
        phase: 'roles',
        category,
        duel,
        elfCount: duel ? null : elfCount,
        order: shuffle(players).map((player) => player.id),
      },
      secrets,
    };
  }

  get participants() {
    return this.state.order.map((id) => this.ctx.player(id)).filter(Boolean);
  }

  get isParticipant() {
    return this.state.order.includes(this.ctx.meId);
  }

  get elves() {
    return this.state.order.filter((id) => this.ctx.hostSecret(id)?.role === 'elf');
  }

  opponent(id) {
    return this.state.order.find((other) => other !== id);
  }

  categoryCard() {
    const elfText = this.state.duel
      ? 'One of you might be the Elf… or maybe nobody is!'
      : this.state.elfCount === 2 ? 'There are 2 Elves hiding among you.' : 'One Elf is hiding among you.';
    return PromptCard({ eyebrow: 'Category', text: this.state.category, detail: elfText });
  }

  roleContent(secret) {
    return secret.role === 'elf'
      ? [h('span', { class: 'secret-card__title' }, '🧝 You are the Elf!'), h('span', {}, "You don't know the word. Blend in!")]
      : [h('span', { class: 'eyebrow' }, 'The secret word is'), h('span', { class: 'secret-card__title' }, secret.word)];
  }

  roleCard() {
    const secret = this.ctx.secret;
    if (!secret) return PromptCard({ text: "👀 You joined mid-round. You'll be dealt in next round!" });
    return SecretCard({ content: this.roleContent(secret) });
  }

  // On the host's phone: a card to pass to each player without a phone.
  phoneFreeCards() {
    const { ctx } = this;
    if (!ctx.isHost) return [];
    return this.participants
      .filter((player) => player.phoneFree && ctx.hostSecret(player.id))
      .map((player) => SecretCard({
        content: this.roleContent(ctx.hostSecret(player.id)),
        hint: `${player.avatar} ${player.name}'s card. Hand them the phone, then tap.`,
      }));
  }

  phoneFreeParticipants() {
    return this.participants.filter((player) => player.phoneFree);
  }

  readyIds() {
    return this.ctx.withPhones(this.onlineParticipants());
  }

  render(view) {
    const renderers = {
      roles: () => this.renderRoles(view),
      clues: () => this.renderClues(view),
      vote: () => this.renderVote(view),
      guess: () => this.renderGuess(view),
      result: () => this.renderResult(view),
    };
    return renderers[this.phase]();
  }

  renderScreen(view) {
    const { ctx } = this;
    const status = (key, ids, label) => view.slot(() => PlayerStatus({
      players: ids.map((id) => ctx.player(id)).filter(Boolean),
      doneIds: Object.keys(ctx.inputs(key)),
      label,
    }));

    if (this.phase === 'roles') {
      return [
        this.categoryCard(),
        PromptCard({ text: '🎁 Check your secret card on your phone!', detail: 'Players without phones: the host will pass you theirs.' }),
        status('ready', this.readyIds(), 'Ready'),
      ];
    }
    if (this.phase === 'clues') {
      return [this.cluesPrompt(), this.categoryCard(), h('div', { class: 'tv-split' }, PlayerOrder({ players: this.participants }), this.susMeter(view))];
    }
    if (this.phase === 'vote') {
      return [
        PromptCard({
          eyebrow: 'Vote on your phones',
          text: this.state.duel ? 'Is there an Elf?' : 'Who is the Elf?',
          size: 'large',
        }),
        status('vote', this.onlineParticipants(), 'Voted'),
        this.susMeter(view),
      ];
    }
    return this.render(view);
  }

  cluesPrompt() {
    return PromptCard({
      eyebrow: 'Clue time',
      text: this.state.duel
        ? 'Take turns saying ONE word that hints at the secret word. Go around twice.'
        : 'Going in order, say ONE word out loud that hints at the secret word.',
      detail: 'Too obvious and the Elf learns the word. Elves: bluff!',
    });
  }

  renderRoles(view) {
    const { ctx } = this;
    return [
      this.categoryCard(),
      this.roleCard(),
      this.phoneFreeCards(),
      view.slot(() => this.isParticipant && (ctx.myInput('ready')
        ? h('p', { class: 'muted center' }, 'Waiting for everyone to check their card…')
        : Button({ label: "👍 Got it, I'm ready", onClick: () => ctx.submit('ready', true) }))),
      view.slot(() => WaitingStatus({ done: this.countDone('ready', this.readyIds()), total: this.readyIds().length, verb: 'ready' })),
    ];
  }

  // A live, anonymous meter of everyone's secret suspicions. Not used in a 2-player duel.
  susMeter(view) {
    if (this.state.duel) return null;
    const meter = SusMeter({ players: this.participants });
    view.effect(() => meter.update(countVotes(this.ctx.inputs(SUS_KEY))));
    return meter.el;
  }

  susPicker(view) {
    const { ctx } = this;
    if (this.state.duel || !this.isParticipant) return null;
    return h('section', { class: 'card stack' },
      h('h2', { class: 'card__title' }, '🤔 Who’s sus?'),
      h('p', { class: 'muted small' }, 'Tap who you suspect while the clues go round. It’s secret and you can change your mind.'),
      view.slot(() => VotePanel({
        compact: true,
        options: playerOptions(this.participants.filter((player) => player.id !== ctx.meId)),
        selectedId: ctx.myInput(SUS_KEY),
        onVote: (id) => ctx.submit(SUS_KEY, id),
      })),
    );
  }

  renderClues(view) {
    const { ctx } = this;
    return [
      this.cluesPrompt(),
      PlayerOrder({ players: this.participants }),
      this.susPicker(view),
      this.susMeter(view),
      this.categoryCard(),
      this.roleCard(),
      this.phoneFreeCards(),
    ];
  }

  renderVote(view) {
    return this.state.duel ? this.renderDuelVote(view) : this.renderGroupVote(view);
  }

  renderDuelVote(view) {
    const { ctx } = this;
    const other = ctx.player(this.opponent(ctx.meId));
    return [
      PromptCard({
        eyebrow: 'Vote',
        text: this.isParticipant && other ? `Is ${other.avatar} ${other.name} the Elf?` : 'Is there an Elf?',
        detail: 'Maybe there is no Elf at all…',
        size: 'large',
      }),
      view.slot(() => (this.isParticipant
        ? VotePanel({ options: DUEL_OPTIONS, selectedId: ctx.myInput('vote'), onVote: (id) => ctx.submit('vote', id) })
        : h('p', { class: 'muted center' }, 'Players are voting…'))),
      view.slot(() => this.proxyVotes((player) => DUEL_OPTIONS, (player) => {
        const other = ctx.player(this.opponent(player.id));
        return other && `Is ${other.name} the Elf?`;
      })),
      view.slot(() => WaitingStatus({ done: this.countDone('vote'), total: this.onlineParticipants().length, verb: 'voted' })),
    ];
  }

  proxyVotes(optionsFor, statusFor = () => null) {
    const { ctx } = this;
    return this.proxyPanel((player) => ({
      status: statusFor(player),
      control: VotePanel({
        compact: true,
        options: optionsFor(player),
        selectedId: ctx.inputs('vote')[player.id],
        onVote: (id) => ctx.submitFor(player.id, 'vote', id),
      }),
    }), this.phoneFreeParticipants());
  }

  renderGroupVote(view) {
    const { ctx } = this;
    return [
      PromptCard({ eyebrow: 'Vote', text: 'Who is the Elf?', size: 'large' }),
      view.slot(() => (this.isParticipant
        ? VotePanel({
          options: playerOptions(this.participants.filter((player) => player.id !== ctx.meId)),
          selectedId: ctx.myInput('vote'),
          onVote: (id) => ctx.submit('vote', id),
        })
        : h('p', { class: 'muted center' }, 'Players are voting…'))),
      view.slot(() => this.proxyVotes((player) => playerOptions(this.participants.filter((other) => other.id !== player.id)))),
      view.slot(() => WaitingStatus({ done: this.countDone('vote'), total: this.onlineParticipants().length, verb: 'voted' })),
    ];
  }

  renderGuess(view) {
    const { ctx } = this;
    const caught = this.state.caught.map((id) => ctx.player(id)).filter(Boolean);
    const isCaught = this.state.caught.includes(ctx.meId);
    const names = caught.map((player) => `${player.avatar} ${player.name}`).join(' & ');

    return [
      PromptCard({
        eyebrow: 'Caught!',
        text: `${names} ${caught.length === 1 ? 'is' : 'are'} the Elf!`,
        detail: 'One guess at the secret word. Get it right and they don’t drink!',
        size: 'large',
      }),
      Countdown({ endsAt: this.state.endsAt, duration: GUESS_SECONDS }),
      isCaught && AnswerInput({
        placeholder: 'Guess the secret word',
        buttonLabel: 'Guess',
        onSubmit: async (text) => {
          if (ctx.myInput('guess')) return 'You already guessed!';
          await ctx.submit('guess', text);
          return 'Locked in! 🤞';
        },
      }),
      !isCaught && h('p', { class: 'muted center' }, 'Waiting for the Elf to guess…'),
      ctx.isHost && caught.filter((player) => player.phoneFree).map((player) => AnswerInput({
        placeholder: `Type ${player.name}'s guess`,
        buttonLabel: 'Guess',
        onSubmit: async (text) => {
          if (ctx.inputs('guess')[player.id]) return `${player.name} already guessed!`;
          await ctx.submitFor(player.id, 'guess', text);
          return 'Locked in! 🤞';
        },
      })),
    ];
  }

  renderResult(view) {
    const { ctx } = this;
    const { word, elves = [], caught = [], counts = {}, accused = [] } = this.state;
    const elfNames = elves.map((id) => ctx.player(id)).filter(Boolean)
      .map((player) => `${player.avatar} ${player.name}${caught.includes(player.id) ? '' : ' (escaped!)'}`);
    const elfText = elfNames.length ? elfNames.join(' & ') : 'Nobody! 😇 There was no Elf.';

    return [
      PromptCard({ eyebrow: 'The secret word was', text: word, size: 'large' }),
      PromptCard({ eyebrow: elves.length > 1 ? 'The Elves were' : 'The Elf was', text: elfText }),
      Object.keys(counts).length > 0 && TallyList({ rows: tallyRows(ctx, counts, accused) }),
      view.slot(() => OutcomeList({ outcome: this.state.outcome, ctx })),
    ];
  }

  hostActions() {
    const actions = {
      roles: { next: { label: 'Start the clues', onClick: () => this.goTo('clues') } },
      clues: { next: { label: 'Start the vote', onClick: () => this.goTo('vote') } },
      vote: { next: { label: 'Reveal the votes', onClick: () => this.resolveVote() } },
      guess: { waiting: '🧝 The Elf is guessing…' },
      result: { next: { label: '🧝 Play again', onClick: () => this.restart() } },
    };
    return actions[this.phase];
  }

  lastCall() {
    if (this.phase === 'roles') return { key: 'roles', onExpire: () => this.goTo('clues') };
    if (this.phase === 'vote') return { key: 'vote', onExpire: () => this.resolveVote() };
    return null;
  }

  recap() {
    if (this.phase !== 'result') return null;
    const { elves = [], caught = [], word } = this.state;
    return {
      key: 'result',
      build: () => {
        const found = elves.map((id) => this.ctx.player(id)).filter(Boolean);
        if (!found.length) {
          return { title: 'There was no Elf!', body: RecapSpotlight({ avatar: '😇', name: 'Nobody', stamp: 'NO ELF', detail: `The word was ${word}` }) };
        }
        return {
          title: found.length > 1 ? 'The Elves were…' : 'The Elf was…',
          body: h('div', { class: 'recap-row' }, found.map((player) => RecapSpotlight({
            avatar: player.avatar,
            name: player.name,
            stamp: caught.includes(player.id) ? 'CAUGHT' : 'ESCAPED',
            detail: found.length === 1 ? `The word was ${word}` : null,
          }))),
        };
      },
    };
  }

  onlineParticipants() {
    return this.ctx.onlineIds(this.state.order);
  }

  countDone(key, ids = this.onlineParticipants()) {
    const done = Object.keys(this.ctx.inputs(key));
    return ids.filter((id) => done.includes(id)).length;
  }

  allDone(key, ids = this.onlineParticipants()) {
    const done = Object.keys(this.ctx.inputs(key));
    return ids.length > 0 && ids.every((id) => done.includes(id));
  }

  hostUpdate() {
    if (this.phase === 'roles' && this.allDone('ready', this.readyIds())) this.goTo('clues');
    if (this.phase === 'vote' && this.allDone('vote')) this.resolveVote();
    if (this.phase === 'guess') {
      const caught = this.ctx.onlineIds(this.state.caught);
      if (this.allDone('guess', caught) || serverNow() >= this.state.endsAt) this.finish();
    }
  }

  goTo(phase) {
    this.transition(() => ({ game: { phase } }));
  }

  groupVerdict() {
    const counts = countVotes(this.ctx.inputs('vote'));
    const { ids: accused } = topVoted(counts);
    return { counts, accused };
  }

  duelVerdict() {
    const votes = this.ctx.inputs('vote');
    const accused = this.state.order.filter((id) => votes[this.opponent(id)] === 'elf');
    return { counts: {}, accused };
  }

  resolveVote() {
    this.transition(() => {
      const { counts, accused } = this.state.duel ? this.duelVerdict() : this.groupVerdict();
      const caught = this.elves.filter((id) => accused.includes(id));
      if (caught.length) {
        return { game: { phase: 'guess', counts, accused, caught, endsAt: deadline(GUESS_SECONDS) } };
      }
      return this.resultPayload({ counts, accused, caught });
    });
  }

  finish() {
    this.transition(() => {
      const { counts, accused, caught } = this.state;
      return this.resultPayload({ counts, accused, caught });
    });
  }

  resultPayload({ counts = {}, accused = [], caught = [] }) {
    const elves = this.elves;
    const { word, aliases } = this.ctx.hostSecret(ANSWER_KEY);
    const guesses = this.ctx.inputs('guess');
    const escaped = elves.filter((id) => !caught.includes(id));
    const savedByGuess = caught.filter((id) => guesses[id] && isMatch(guesses[id], [word, ...aliases]));

    const entries = [
      ...(this.state.duel ? this.duelEntries(elves) : this.groupEntries(elves, caught, accused)),
      ...caught.map((id) => (savedByGuess.includes(id)
        ? cheer(id, 'Caught, but guessed the word!')
        : penalize(id, this.state.duel ? 2 : 3, 'Caught being the Elf'))),
      ...escaped.map((id) => cheer(id, 'Escaped as the Elf')),
    ];

    return this.withOutcome({ phase: 'result', word, elves, counts, accused, caught }, entries);
  }

  duelEntries(elves) {
    const votes = this.ctx.inputs('vote');
    const helpers = this.state.order.filter((id) => !elves.includes(id) && votes[id]);
    return helpers.map((id) => {
      const truth = elves.includes(this.opponent(id)) ? 'elf' : 'clear';
      return votes[id] === truth ? cheer(id, 'Called it') : penalize(id, 1, 'Got fooled');
    });
  }

  groupEntries(elves, caught, accused) {
    const helpers = this.state.order.filter((id) => !elves.includes(id));
    const wronglyAccused = accused.filter((id) => !elves.includes(id));
    return [
      ...(caught.length ? [] : helpers.map((id) => penalize(id, 1, 'The Elf escaped'))),
      ...wronglyAccused.map((id) => penalize(id, 1, 'Wrongly accused')),
    ];
  }

}
