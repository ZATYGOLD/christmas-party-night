import { h, cx } from '../core/dom.js';

const SCALE = 1000;
const LIVE_THROTTLE_MS = 120;
const COLORS = ['#1b1b1b', '#d93a2f', '#2f8f4e', '#2f62d9', '#8a5a2b'];
const LINE_WIDTH = 8;

const encode = (points) => points.map(([x, y]) => `${x},${y}`).join(' ');
const decode = (path = '') => path.split(' ').filter(Boolean).map((pair) => pair.split(',').map(Number));

function drawStroke(context, stroke, size) {
  const points = decode(stroke.p);
  if (!points.length) return;
  context.strokeStyle = stroke.c;
  context.fillStyle = stroke.c;
  context.lineWidth = (stroke.w / SCALE) * size;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  const [first, ...rest] = points.map(([x, y]) => [(x / SCALE) * size, (y / SCALE) * size]);
  if (!rest.length) {
    context.arc(first[0], first[1], context.lineWidth / 2, 0, Math.PI * 2);
    context.fill();
    return;
  }
  context.moveTo(...first);
  rest.forEach((point) => context.lineTo(...point));
  context.stroke();
}

function createSurface() {
  const canvas = h('canvas', { class: 'drawing__canvas' });
  let strokes = [];

  const paint = () => {
    const size = canvas.clientWidth * devicePixelRatio;
    if (!size) return;
    if (canvas.width !== size) {
      canvas.width = size;
      canvas.height = size;
    }
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size, size);
    strokes.forEach((stroke) => drawStroke(context, stroke, size));
  };

  new ResizeObserver(paint).observe(canvas);

  return {
    canvas,
    paint(nextStrokes) {
      strokes = nextStrokes;
      paint();
    },
  };
}

const strokesFrom = (drawing) => [
  ...Object.values(drawing?.strokes ?? {}),
  ...(drawing?.live ? [drawing.live] : []),
];

export function DrawViewer() {
  const surface = createSurface();
  return {
    el: h('div', { class: 'drawing' }, surface.canvas),
    update: (drawing) => surface.paint(strokesFrom(drawing)),
  };
}

export function DrawPad({ onStroke, onLive, onClear }) {
  const surface = createSurface();
  const { canvas } = surface;
  const done = [];
  let color = COLORS[0];
  let current = null;
  let lastLive = 0;

  const toPoint = (event) => {
    const rect = canvas.getBoundingClientRect();
    const clamp = (value) => Math.max(0, Math.min(SCALE, Math.round(value * SCALE)));
    return [clamp((event.clientX - rect.left) / rect.width), clamp((event.clientY - rect.top) / rect.height)];
  };
  const asStroke = () => ({ c: color, w: LINE_WIDTH, p: encode(current) });
  const repaint = () => surface.paint(current ? [...done, asStroke()] : done);

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    current = [toPoint(event)];
    repaint();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!current) return;
    current.push(toPoint(event));
    repaint();
    if (event.timeStamp - lastLive > LIVE_THROTTLE_MS) {
      lastLive = event.timeStamp;
      onLive(asStroke());
    }
  });
  const finish = () => {
    if (!current) return;
    const stroke = asStroke();
    done.push(stroke);
    current = null;
    repaint();
    onStroke(stroke);
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);

  const swatches = COLORS.map((value) => h('button', {
    type: 'button',
    class: cx('swatch', value === color && 'is-selected'),
    style: `background: ${value}`,
    'aria-label': `Color ${value}`,
    onclick: (event) => {
      color = value;
      swatches.forEach((swatch) => swatch.classList.toggle('is-selected', swatch === event.currentTarget));
    },
  }));

  const clear = h('button', {
    type: 'button',
    class: 'btn btn--ghost btn--small',
    onclick: () => {
      done.length = 0;
      repaint();
      onClear();
    },
  }, '🧽 Clear');

  return h('div', { class: 'drawing' }, canvas, h('div', { class: 'drawing__tools' }, swatches, clear));
}

// Redraws a finished drawing line by line over `duration` ms, for the TV's instant replay.
export function DrawReplay({ drawing, duration }) {
  const surface = createSurface();
  const strokes = Object.values(drawing?.strokes ?? {}).map((stroke) => ({ ...stroke, points: decode(stroke.p) }));
  const total = strokes.reduce((sum, stroke) => sum + stroke.points.length, 0);
  const startedAt = performance.now();

  const frame = (now) => {
    let budget = Math.ceil(Math.min(1, (now - startedAt) / duration) * total);
    const partial = [];
    for (const stroke of strokes) {
      if (budget <= 0) break;
      const points = stroke.points.slice(0, budget);
      budget -= points.length;
      partial.push({ ...stroke, p: encode(points) });
    }
    surface.paint(partial);
    if (now - startedAt < duration && surface.canvas.isConnected !== false) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return h('div', { class: 'drawing drawing--replay' }, surface.canvas);
}
