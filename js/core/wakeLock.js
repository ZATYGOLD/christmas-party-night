let isActive = false;

async function request() {
  try {
    await navigator.wakeLock.request('screen');
  } catch {
    // Wake lock is a nice-to-have; ignore browsers or states that refuse it.
  }
}

export function keepScreenAwake() {
  if (isActive || !('wakeLock' in navigator)) return;
  isActive = true;
  request();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') request();
  });
}
