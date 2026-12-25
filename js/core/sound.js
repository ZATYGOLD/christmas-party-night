// Festive sound effects synthesized with the Web Audio API, so there are no audio files to load.
const STORAGE_KEY = 'christmas-party-night:sound';
const MASTER_VOLUME = 0.5;

const NOTES = { G4: 392, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, E6: 1318.5, G6: 1568 };

let context = null;
let master = null;
let enabled = null;

function audio() {
  if (!context) {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = MASTER_VOLUME;
    master.connect(context.destination);
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone({ freq, start = 0, duration = 0.2, type = 'sine', volume = 0.4, slideTo }) {
  const ctx = context;
  const time = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, time + duration);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  osc.connect(gain).connect(master);
  osc.start(time);
  osc.stop(time + duration + 0.05);
}

function noise({ start = 0, duration = 0.2, volume = 0.3, from = 2000, to = 2000, filter = 'bandpass' }) {
  const ctx = context;
  const time = ctx.currentTime + start;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  band.type = filter;
  band.frequency.setValueAtTime(from, time);
  band.frequency.exponentialRampToValueAtTime(to, time + duration);
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  source.connect(band).connect(gain).connect(master);
  source.start(time);
}

// A bright, slightly buzzy horn note for the bugle call.
function brass(freq, start, duration, volume = 0.22) {
  const ctx = context;
  const time = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq * 0.97, time);
  osc.frequency.linearRampToValueAtTime(freq, time + 0.04);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(900, time);
  filter.frequency.linearRampToValueAtTime(2600, time + 0.06);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + 0.03);
  gain.gain.setValueAtTime(volume, time + duration - 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  osc.connect(filter).connect(gain).connect(master);
  osc.start(time);
  osc.stop(time + duration + 0.05);
}

const hoofbeat = (start) => {
  [0, 0.08, 0.17].forEach((offset, i) =>
    noise({ start: start + offset, duration: 0.06, volume: 0.3 - i * 0.06, from: 320, to: 140, filter: 'lowpass' }));
};

const bell = (freq, start = 0, volume = 0.3) => {
  tone({ freq, start, duration: 1.2, volume });
  tone({ freq: freq * 2.76, start, duration: 0.5, volume: volume * 0.3 });
  tone({ freq: freq * 5.4, start, duration: 0.25, volume: volume * 0.15 });
};

const sleighBells = (start, count = 6) => {
  for (let i = 0; i < count; i += 1) noise({ start: start + i * 0.06, duration: 0.08, volume: 0.15, from: 7000, to: 9000 });
};

const SOUNDS = {
  tick: () => tone({ freq: 1800, duration: 0.03, type: 'square', volume: 0.08 }),
  pop: () => tone({ freq: 420, slideTo: 980, duration: 0.09, volume: 0.25 }),
  hoof: () => {
    noise({ duration: 0.07, volume: 0.35, from: 300, to: 160, filter: 'lowpass' });
    noise({ start: 0.09, duration: 0.06, volume: 0.25, from: 260, to: 140, filter: 'lowpass' });
  },
  go: () => {
    tone({ freq: NOTES.G5 * 2, duration: 0.6, type: 'square', volume: 0.14 });
    sleighBells(0, 12);
  },
  beep: () => tone({ freq: NOTES.G5, duration: 0.18, type: 'square', volume: 0.12 }),
  snowball: () => {
    noise({ duration: 0.35, volume: 0.25, from: 600, to: 3000 });
    noise({ start: 0.38, duration: 0.18, volume: 0.5, from: 260, to: 120, filter: 'lowpass' });
    tone({ freq: 180, slideTo: 70, start: 0.38, duration: 0.2, volume: 0.3 });
  },
  candy: () => {
    [NOTES.C6, NOTES.E6, NOTES.G6].forEach((freq, i) => tone({ freq, start: i * 0.06, duration: 0.18, type: 'triangle', volume: 0.2 }));
  },
  thud: () => {
    noise({ duration: 0.25, volume: 0.45, from: 400, to: 120, filter: 'lowpass' });
    tone({ freq: 120, slideTo: 60, duration: 0.25, volume: 0.25 });
  },
  stretch: () => {
    [NOTES.G5, NOTES.C6, NOTES.E6, NOTES.G6].forEach((freq, i) => brass(freq / 2, i * 0.14, i === 3 ? 0.6 : 0.13, 0.18));
  },
  boost: () => {
    tone({ freq: 380, slideTo: 1700, duration: 0.45, type: 'sawtooth', volume: 0.12 });
    bell(NOTES.E6, 0.35, 0.25);
    sleighBells(0.3, 8);
  },
  bugle: () => {
    [['G4', 0, 0.16], ['C5', 0.18, 0.16], ['E5', 0.36, 0.16], ['G5', 0.54, 0.34], ['E5', 0.92, 0.16], ['G5', 1.1, 0.7]]
      .forEach(([note, start, duration]) => brass(NOTES[note], start, duration));
  },
  slide: () => {
    tone({ freq: 1500, slideTo: 260, duration: 0.55, volume: 0.22 });
    tone({ freq: 1520, slideTo: 270, duration: 0.55, type: 'triangle', volume: 0.08 });
  },
  shutter: () => {
    noise({ duration: 0.04, volume: 0.5, from: 3000, to: 6000, filter: 'highpass' });
    noise({ start: 0.09, duration: 0.05, volume: 0.35, from: 2500, to: 5000, filter: 'highpass' });
  },
  cheer: () => {
    noise({ duration: 2.2, volume: 0.32, from: 700, to: 1500 });
    noise({ start: 0.1, duration: 1.8, volume: 0.18, from: 1800, to: 2600 });
    sleighBells(0.2, 14);
  },
  blip: () => tone({ freq: 300, slideTo: 220, duration: 0.12, type: 'triangle', volume: 0.2 }),
  ding: () => {
    bell(NOTES.C6, 0, 0.3);
    bell(NOTES.E6, 0.12, 0.3);
  },
  land: () => {
    bell(NOTES.G5, 0, 0.35);
    sleighBells(0, 5);
  },
  buzz: () => {
    tone({ freq: 140, duration: 0.55, type: 'sawtooth', volume: 0.25 });
    tone({ freq: 147, duration: 0.55, type: 'sawtooth', volume: 0.2 });
  },
  whoosh: () => noise({ duration: 0.45, volume: 0.25, from: 400, to: 4000 }),
  twinkle: () => {
    [NOTES.E6, NOTES.G6, NOTES.C6 * 2, NOTES.G6 * 2].forEach((freq, i) => bell(freq, i * 0.05, 0.22));
  },
  buzzer: () => {
    tone({ freq: 880, duration: 0.28, type: 'square', volume: 0.16 });
    tone({ freq: 1320, duration: 0.28, type: 'square', volume: 0.1 });
  },
  shield: () => {
    bell(NOTES.E6, 0, 0.5);
    bell(NOTES.B5, 0.03, 0.5);
    noise({ start: 0.05, duration: 0.3, volume: 0.25, from: 3000, to: 600 });
  },
  steal: () => {
    [NOTES.G5, NOTES.E5, NOTES.G5, NOTES.C6].forEach((freq, i) => tone({ freq, start: i * 0.08, duration: 0.1, type: 'square', volume: 0.12 }));
  },
  fanfare: () => {
    [NOTES.C5, NOTES.E5, NOTES.G5, NOTES.C6].forEach((freq, i) =>
      tone({ freq, start: i * 0.11, duration: i === 3 ? 0.6 : 0.16, type: 'triangle', volume: 0.3 }));
    sleighBells(0.3, 8);
  },
  glug: () => {
    [0, 0.18, 0.36].forEach((start, i) => tone({ freq: 260 - i * 40, slideTo: 120 - i * 15, start, duration: 0.16, volume: 0.35 }));
  },
  jingle: () => {
    const melody = ['E5', 'E5', 'E5', null, 'E5', 'E5', 'E5', null, 'E5', 'G5', 'C5', 'D5', 'E5'];
    melody.forEach((note, i) => note && tone({ freq: NOTES[note], start: i * 0.13, duration: 0.2, type: 'triangle', volume: 0.25 }));
    sleighBells(0, 18);
  },
};

// Galloping hooves and a crowd that both build with intensity (0 to 1).
function createRaceAmbience() {
  const ctx = context;
  const loopBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = loopBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const crowd = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  crowd.buffer = loopBuffer;
  crowd.loop = true;
  band.type = 'bandpass';
  band.frequency.value = 900;
  band.Q.value = 0.6;
  gain.gain.value = 0.0001;
  crowd.connect(band).connect(gain).connect(master);
  crowd.start();

  let intensity = 0;
  let timer = null;
  const gallop = () => {
    hoofbeat(0);
    timer = setTimeout(gallop, 430 - intensity * 190);
  };
  gallop();

  return {
    setIntensity(value) {
      intensity = Math.max(0, Math.min(1, value));
      gain.gain.setTargetAtTime(0.04 + intensity * 0.22, ctx.currentTime, 0.4);
    },
    stop() {
      clearTimeout(timer);
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
      crowd.stop(ctx.currentTime + 1.5);
    },
  };
}

const SILENT_AMBIENCE = { setIntensity() {}, stop() {} };

export const sound = {
  get enabled() {
    if (enabled === null) {
      try {
        enabled = localStorage.getItem(STORAGE_KEY) === 'on';
      } catch {
        enabled = false;
      }
    }
    return enabled;
  },

  setEnabled(on) {
    enabled = on;
    try {
      localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
    } catch {
      // Not saved, but works for this visit.
    }
    if (on) {
      audio();
      SOUNDS.pop();
    }
  },

  // Turns sound on for this device unless the person has chosen before.
  enableByDefault() {
    try {
      if (localStorage.getItem(STORAGE_KEY) === null) this.setEnabled(true);
    } catch {
      enabled = true;
    }
  },

  raceAmbience() {
    if (!this.enabled || !audio() || context.state !== 'running') return SILENT_AMBIENCE;
    return createRaceAmbience();
  },

  play(name) {
    if (!this.enabled || !SOUNDS[name] || !audio() || context.state !== 'running') return;
    // A sound effect must never break the game.
    try {
      SOUNDS[name]();
    } catch (error) {
      console.warn(`Sound "${name}" failed`, error);
    }
  },
};

// Browsers only allow audio after a tap.
document.addEventListener('pointerdown', () => {
  if (sound.enabled && context?.state !== 'running') audio();
});
