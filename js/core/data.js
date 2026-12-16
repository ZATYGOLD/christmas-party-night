const cache = new Map();

export function loadData(name) {
  if (!cache.has(name)) {
    cache.set(name, fetch(`data/${name}.json`).then((response) => {
      if (!response.ok) throw new Error(`Could not load data/${name}.json`);
      return response.json();
    }));
  }
  return cache.get(name);
}
