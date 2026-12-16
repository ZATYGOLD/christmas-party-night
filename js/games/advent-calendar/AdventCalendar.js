import { Game } from '../Game.js';
import { h, cx } from '../../core/dom.js';
import { loadData } from '../../core/data.js';
import { pick, shuffle } from '../../core/random.js';
import { penaltyLabel } from '../../core/scoring.js';
import { HostControls } from '../../components/HostControls.js';
import { PromptCard } from '../../components/PromptCard.js';

const DOOR_COUNT = 24;
const TYPES = {
  rule: { emoji: '📜', label: 'New house rule! (lasts all night)' },
  event: { emoji: '⚡', label: 'Right now!' },
  gift: { emoji: '🎁', label: 'A gift!' },
  clear: { emoji: '🧹', label: 'Clean slate' },
};

const doorKey = (door) => `door-${door}`;

export class AdventCalendar extends Game {
  static minPlayers = 2;

  static async setup(ctx) {
    const items = await loadData('advent-calendar');
    const hasOrder = Array.isArray(ctx.room?.advent?.order);
    const extra = hasOrder ? {} : { 'advent/order': shuffle(items.map((_, index) => index)).slice(0, DOOR_COUNT) };
    return { game: { phase: 'calendar' }, extra };
  }

  get advent() {
    return this.ctx.room?.advent ?? {};
  }

  isOpened(door) {
    return Boolean(this.advent.opened?.[doorKey(door)]);
  }

  renderKey() {
    return `${this.phase}:${this.state.door ?? 0}`;
  }

  render(view) {
    return this.phase === 'door' ? this.renderDoor(view) : this.renderCalendar(view);
  }

  renderCalendar(view) {
    const { ctx } = this;
    return [
      PromptCard({
        eyebrow: 'Advent Calendar',
        text: ctx.isHost ? 'Pick a door to open!' : 'The host is picking a door…',
        detail: 'Doors hide new house rules, instant challenges and gifts.',
      }),
      view.slot(() => h('div', { class: 'advent-grid' }, Array.from({ length: DOOR_COUNT }, (_, index) => {
        const door = index + 1;
        const opened = this.isOpened(door);
        return h(ctx.isHost && !opened ? 'button' : 'div', {
          type: ctx.isHost && !opened ? 'button' : null,
          class: cx('advent-door', opened && 'is-opened'),
          onclick: ctx.isHost && !opened ? () => this.openDoor(door) : null,
        }, opened ? '✨' : door);
      }))),
    ];
  }

  renderDoor(view) {
    const { ctx } = this;
    const { item, door } = this.state;
    const type = TYPES[item.type];
    const remaining = Array.from({ length: DOOR_COUNT }, (_, i) => i + 1).some((d) => !this.isOpened(d));

    return [
      h('section', { class: 'card stack advent-reveal' },
        h('p', { class: 'eyebrow' }, `Door ${door} · ${type.label}`),
        h('p', { class: 'advent-reveal__emoji' }, type.emoji),
        h('h2', { class: 'advent-reveal__title' }, item.title),
        h('p', { class: 'advent-reveal__text' }, item.text),
        item.penalty > 0 && h('span', { class: 'badge badge--red advent-reveal__badge' },
          penaltyLabel(item.penalty, ctx.drinkingMode)),
      ),
      view.slot(() => ctx.isHost && HostControls({
        actions: [
          remaining && { label: '🗓️ Back to the calendar', onClick: () => this.goToCalendar() },
          !remaining && { label: 'All doors opened! Back to lobby', onClick: () => ctx.endGame() },
        ],
      })),
    ];
  }

  openDoor(door) {
    this.transition(async () => {
      const items = await loadData('advent-calendar');
      const order = this.advent.order ?? [];
      const source = items[order[door - 1]] ?? pick(items);
      const player = pick(this.ctx.onlinePlayers);
      const fill = (text = '') => text.replaceAll('{player}', player ? `${player.avatar} ${player.name}` : 'someone');
      const item = { ...source, title: fill(source.title), text: fill(source.text) };

      const extra = { [`advent/opened/${doorKey(door)}`]: true };
      if (item.type === 'rule') extra[`advent/rules/${doorKey(door)}`] = { title: item.title, text: item.text };
      if (item.type === 'clear') extra['advent/rules'] = null;

      return { game: { phase: 'door', door, item }, extra };
    });
  }

  goToCalendar() {
    this.transition(() => ({ game: { phase: 'calendar', door: null, item: null } }));
  }
}
