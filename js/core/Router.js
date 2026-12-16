import { cx } from './dom.js';

export class Router {
  #root;
  #app;
  #screens = new Map();
  #current = null;

  constructor(root, app) {
    this.#root = root;
    this.#app = app;
  }

  register(name, ScreenClass) {
    this.#screens.set(name, ScreenClass);
    return this;
  }

  show(name, props = {}) {
    const ScreenClass = this.#screens.get(name);
    if (!ScreenClass) throw new Error(`Unknown screen: ${name}`);

    this.#current?.unmount();
    this.#root.className = cx('app', ScreenClass.layout && `app--${ScreenClass.layout}`);
    this.#current = new ScreenClass(this.#root, props, this.#app);
    this.#current.mount();
    window.scrollTo(0, 0);
  }
}
