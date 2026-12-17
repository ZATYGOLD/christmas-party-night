const ENTER_MS = 900;

export class Screen {
  static layout = null;

  constructor(root, props, app) {
    this.root = root;
    this.props = props;
    this.app = app;
    this.cleanups = [];
  }

  mount() {}

  unmount() {
    this.cleanups.splice(0).forEach((cleanup) => cleanup());
  }

  onCleanup(cleanup) {
    this.cleanups.push(cleanup);
  }

  // Replaces the screen content and plays the entrance animation.
  render(...children) {
    this.renderQuietly(...children);
    this.root.classList.remove('is-entering');
    void this.root.offsetWidth;
    this.root.classList.add('is-entering');
    clearTimeout(this.enterTimer);
    this.enterTimer = setTimeout(() => this.root.classList.remove('is-entering'), ENTER_MS);
  }

  renderQuietly(...children) {
    this.root.replaceChildren(...children.flat(Infinity).filter(Boolean));
  }
}
