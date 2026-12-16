import { Game } from '../Game.js';
import { h } from '../../core/dom.js';
import { HostControls } from '../../components/HostControls.js';
import { Leaderboard } from '../../components/Leaderboard.js';

export class Finale extends Game {
  static minPlayers = 1;

  static async setup() {
    return { game: { phase: 'scores' } };
  }

  render(view) {
    const { ctx } = this;
    return [
      h('header', { class: 'hero' },
        h('p', { class: 'hero__emoji', 'aria-hidden': 'true' }, '🏆🎄🏆'),
        h('h2', { class: 'title' }, 'Final Scores'),
      ),
      view.slot(() => Leaderboard({ players: ctx.players, meId: ctx.meId, showAwards: true })),
      view.slot(() => ctx.isHost && HostControls({
        actions: [
          { label: '↩ Back to lobby', variant: 'secondary', onClick: () => ctx.endGame() },
          { label: '🔄 Reset all scores', variant: 'danger', onClick: () => this.resetScores() },
        ],
      })),
    ];
  }

  resetScores() {
    if (confirm('Reset everyone’s score to 0?')) this.ctx.resetScores();
  }
}
