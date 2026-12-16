const STORAGE_KEY = 'christmas-party-night';

let cache = null;

const createId = () =>
  crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

function read() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function write(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage can be unavailable (private mode); the in-memory cache still works.
  }
}

export const session = {
  get() {
    cache ??= read();
    if (!cache.playerId) {
      cache.playerId = createId();
      write(cache);
    }
    return { ...cache };
  },

  update(patch) {
    cache = { ...this.get(), ...patch };
    write(cache);
    return { ...cache };
  },
};
