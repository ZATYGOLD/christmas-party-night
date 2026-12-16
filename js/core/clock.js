import { db, ref, onValue } from './firebase.js';

let offset = 0;
let isStarted = false;

export function startClock() {
  if (isStarted || !db) return;
  isStarted = true;
  onValue(ref(db, '.info/serverTimeOffset'), (snapshot) => {
    offset = snapshot.val() ?? 0;
  });
}

export const serverNow = () => Date.now() + offset;

export const secondsLeft = (endsAt) => Math.max(0, Math.ceil((endsAt - serverNow()) / 1000));

export const deadline = (seconds) => serverNow() + seconds * 1000;
