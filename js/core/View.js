import { h } from './dom.js';

const fill = (el, content) =>
  el.replaceChildren(...[content].flat(Infinity).filter((child) => child != null && child !== false));

// Static parts of a phase are built once; slots and effects re-run on every room update,
// so inputs placed outside slots keep their text and focus.
export class View {
  #slots = [];
  #effects = [];

  slot(render) {
    const el = h('div', { class: 'slot' });
    this.#slots.push({ el, render });
    fill(el, render());
    return el;
  }

  effect(run) {
    this.#effects.push(run);
    run();
  }

  refresh() {
    this.#slots.forEach(({ el, render }) => fill(el, render()));
    this.#effects.forEach((run) => run());
  }
}
