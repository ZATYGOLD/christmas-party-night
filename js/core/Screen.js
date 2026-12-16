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

  render(...children) {
    this.root.replaceChildren(...children.flat(Infinity).filter(Boolean));
  }
}
