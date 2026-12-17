import { h } from './dom.js';
import { serverNow } from './clock.js';
import { sound } from './sound.js';

const FLOAT_MS = 2800;
const MAX_ON_SCREEN = 14;
const SOUND_GAP_MS = 250;

const shown = new Set();
let watchingSince = null;
let onScreen = 0;
let lastSoundAt = 0;

// Floats up any reactions sent since this screen started watching.
export function showNewReactions(room, findPlayer) {
  watchingSince ??= serverNow() - 1000;
  for (const [id, reaction] of Object.entries(room?.reactions ?? {})) {
    if (shown.has(id)) continue;
    shown.add(id);
    if (!reaction?.emoji || reaction.at < watchingSince || onScreen >= MAX_ON_SCREEN) continue;
    float(reaction, findPlayer(reaction.playerId));
  }
}

function float(reaction, player) {
  onScreen += 1;
  const bubble = h('div', {
    class: 'reaction-float',
    style: `left: ${8 + Math.random() * 84}%; --sway: ${Math.random() < 0.5 ? -1 : 1}`,
    'aria-hidden': 'true',
  },
  h('span', { class: 'reaction-float__emoji' }, reaction.emoji),
  player && h('span', { class: 'reaction-float__who' }, player.avatar, ' ', player.name));
  document.body.append(bubble);
  setTimeout(() => {
    bubble.remove();
    onScreen -= 1;
  }, FLOAT_MS);

  if (Date.now() - lastSoundAt > SOUND_GAP_MS) {
    lastSoundAt = Date.now();
    sound.play('pop');
  }
}
