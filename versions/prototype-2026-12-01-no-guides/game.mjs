import {
  advanceCleaning,
  createGameState,
  installKnob,
  setFrequency,
  tuningClarity,
  updateTuning,
} from './core.mjs';
import { RepairAudio } from './audio.mjs';

const WIDTH = 840;
const HEIGHT = 520;
const GRID_SIZE = 12;
const KNOB_HOME = { x: 716, y: 466 };
const KNOB_TARGET = { x: 650, y: 345 };
const RUST_PATCHES = [
  { x: 165, y: 137, rx: 100, ry: 36 },
  { x: 714, y: 202, rx: 42, ry: 103 },
  { x: 438, y: 414, rx: 188, ry: 23 },
  { x: 103, y: 310, rx: 26, ry: 69 },
];

const elements = {
  app: document.querySelector('#app'),
  radioWrap: document.querySelector('#radio-wrap'),
  radioArt: document.querySelector('#radio-art'),
  canvas: document.querySelector('#cleaning-canvas'),
  cloth: document.querySelector('#cloth'),
  knob: document.querySelector('#knob'),
  needle: document.querySelector('#tuning-needle'),
  lamp: document.querySelector('#power-lamp'),
  glow: document.querySelector('#power-glow'),
  sheen: document.querySelector('#finish-sheen'),
  caption: document.querySelector('#program-caption'),
  announcer: document.querySelector('#announcer'),
  sound: document.querySelector('#sound-toggle'),
  dialog: document.querySelector('#story-dialog'),
  before: document.querySelector('#before-radio'),
  after: document.querySelector('#after-radio'),
  replay: document.querySelector('#replay-button'),
  listen: document.querySelector('#listen-button'),
};

const audio = new RepairAudio();
const visibleContext = elements.canvas.getContext('2d');
const layer = document.createElement('canvas');
layer.width = WIDTH;
layer.height = HEIGHT;
const layerContext = layer.getContext('2d');

let state = createGameState();
let cleaningGrid = [];
let activeCells = 0;
let cleanedCells = 0;
let pointerId = null;
let lastPoint = null;
let knobPosition = { ...KNOB_HOME };
let knobGesture = null;
let lastFrameAt = performance.now();
let finishTimer = null;

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function roundedRadioPath(context) {
  const x = 79;
  const y = 101;
  const width = 682;
  const height = 341;
  const radius = 43;
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function isRadioBody(x, y) {
  if (x < 79 || x > 761 || y < 101 || y > 442) return false;
  const nearestX = Math.max(122, Math.min(718, x));
  const nearestY = Math.max(144, Math.min(399, y));
  return (x - nearestX) ** 2 + (y - nearestY) ** 2 <= 43 ** 2 || (x >= 122 && x <= 718) || (y >= 144 && y <= 399);
}

function isRust(x, y) {
  return RUST_PATCHES.some((patch) => ((x - patch.x) / patch.rx) ** 2 + ((y - patch.y) / patch.ry) ** 2 <= 1);
}

function makeGrid(kind) {
  cleaningGrid = [];
  activeCells = 0;
  cleanedCells = 0;
  for (let y = GRID_SIZE / 2; y < HEIGHT; y += GRID_SIZE) {
    for (let x = GRID_SIZE / 2; x < WIDTH; x += GRID_SIZE) {
      const active = kind === 'dust' ? isRadioBody(x, y) : isRust(x, y);
      cleaningGrid.push({ x, y, active, cleaned: false });
      if (active) activeCells += 1;
    }
  }
}

function drawDust() {
  const random = seededRandom(1994);
  layerContext.save();
  roundedRadioPath(layerContext);
  layerContext.clip();
  const dustGradient = layerContext.createLinearGradient(90, 110, 720, 420);
  dustGradient.addColorStop(0, 'rgba(117, 111, 94, .94)');
  dustGradient.addColorStop(0.5, 'rgba(93, 91, 79, .9)');
  dustGradient.addColorStop(1, 'rgba(111, 98, 78, .94)');
  layerContext.fillStyle = dustGradient;
  layerContext.fillRect(70, 90, 710, 370);

  for (let i = 0; i < 1700; i += 1) {
    const x = 79 + random() * 682;
    const y = 101 + random() * 341;
    const radius = 0.6 + random() * 3.2;
    layerContext.fillStyle = random() > 0.35 ? `rgba(51,48,40,${0.04 + random() * 0.16})` : `rgba(218,202,167,${0.04 + random() * 0.12})`;
    layerContext.beginPath();
    layerContext.arc(x, y, radius, 0, Math.PI * 2);
    layerContext.fill();
  }
  for (let i = 0; i < 13; i += 1) {
    layerContext.fillStyle = `rgba(49,47,39,${0.025 + random() * 0.055})`;
    layerContext.beginPath();
    layerContext.ellipse(120 + random() * 590, 125 + random() * 285, 28 + random() * 70, 10 + random() * 25, random() * Math.PI, 0, Math.PI * 2);
    layerContext.fill();
  }
  layerContext.restore();
}

function drawRust() {
  const random = seededRandom(1978);
  RUST_PATCHES.forEach((patch) => {
    layerContext.save();
    layerContext.translate(patch.x, patch.y);
    layerContext.scale(patch.rx, patch.ry);
    const gradient = layerContext.createRadialGradient(-0.12, -0.15, 0.08, 0, 0, 1);
    gradient.addColorStop(0, 'rgba(102, 48, 27, .97)');
    gradient.addColorStop(0.45, 'rgba(145, 71, 37, .95)');
    gradient.addColorStop(0.8, 'rgba(126, 73, 43, .88)');
    gradient.addColorStop(1, 'rgba(104, 65, 40, 0)');
    layerContext.fillStyle = gradient;
    layerContext.beginPath();
    layerContext.arc(0, 0, 1, 0, Math.PI * 2);
    layerContext.fill();
    layerContext.restore();

    for (let i = 0; i < 85; i += 1) {
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random()) * 0.88;
      const x = patch.x + Math.cos(angle) * patch.rx * distance;
      const y = patch.y + Math.sin(angle) * patch.ry * distance;
      layerContext.fillStyle = random() > 0.5 ? 'rgba(67,40,25,.38)' : 'rgba(211,133,67,.32)';
      layerContext.beginPath();
      layerContext.arc(x, y, 0.8 + random() * 2.4, 0, Math.PI * 2);
      layerContext.fill();
    }
  });
}

function setupCleaningLayer(kind) {
  layerContext.clearRect(0, 0, WIDTH, HEIGHT);
  makeGrid(kind);
  if (kind === 'dust') drawDust();
  else drawRust();
  elements.canvas.style.opacity = '1';
  renderLayer();
}

function resizeCanvas() {
  const rect = elements.radioWrap.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  elements.canvas.width = Math.max(1, Math.round(rect.width * ratio));
  elements.canvas.height = Math.max(1, Math.round(rect.height * ratio));
  renderLayer();
  if (state.phase === 'install') placeKnob(knobPosition.x, knobPosition.y);
  if (state.phase === 'tune' || state.phase === 'complete') placeKnob(KNOB_TARGET.x, KNOB_TARGET.y);
}

function renderLayer() {
  visibleContext.clearRect(0, 0, elements.canvas.width, elements.canvas.height);
  visibleContext.drawImage(layer, 0, 0, elements.canvas.width, elements.canvas.height);
}

function eventPoint(event) {
  const rect = elements.canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * WIDTH,
    y: (event.clientY - rect.top) / rect.height * HEIGHT,
  };
}

function distanceToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

function eraseSegment(start, end, kind) {
  const radius = kind === 'rust' ? 38 : 48;
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  const stamps = Math.max(1, Math.ceil(distance / 8));
  layerContext.save();
  layerContext.globalCompositeOperation = 'destination-out';
  for (let i = 0; i <= stamps; i += 1) {
    const t = i / stamps;
    const x = start.x + (end.x - start.x) * t;
    const y = start.y + (end.y - start.y) * t;
    const gradient = layerContext.createRadialGradient(x, y, radius * 0.22, x, y, radius);
    gradient.addColorStop(0, 'rgba(0,0,0,.98)');
    gradient.addColorStop(0.65, 'rgba(0,0,0,.9)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    layerContext.fillStyle = gradient;
    layerContext.beginPath();
    layerContext.arc(x, y, radius, 0, Math.PI * 2);
    layerContext.fill();
  }
  layerContext.restore();

  let newlyCleaned = 0;
  const minX = Math.min(start.x, end.x) - radius;
  const maxX = Math.max(start.x, end.x) + radius;
  const minY = Math.min(start.y, end.y) - radius;
  const maxY = Math.max(start.y, end.y) + radius;
  cleaningGrid.forEach((cell) => {
    if (!cell.active || cell.cleaned || cell.x < minX || cell.x > maxX || cell.y < minY || cell.y > maxY) return;
    if (distanceToSegment(cell, start, end) <= radius * 0.72) {
      cell.cleaned = true;
      cleanedCells += 1;
      newlyCleaned += 1;
    }
  });

  renderLayer();
  if (newlyCleaned > 0) {
    const previousPhase = state.phase;
    state = advanceCleaning(state, newlyCleaned / activeCells);
    updateInterface();
    if (state.phase !== previousPhase) handleCleaningTransition(previousPhase);
  }
}

function handleCleaningTransition(previousPhase) {
  if (state.phase === 'rust') {
    setupCleaningLayer('rust');
    announce('灰尘擦净了，继续擦除锈迹');
  } else if (state.phase === 'install' && previousPhase === 'rust') {
    pointerId = null;
    lastPoint = null;
    elements.cloth.classList.remove('visible');
    elements.canvas.classList.add('inactive');
    layerContext.clearRect(0, 0, WIDTH, HEIGHT);
    renderLayer();
    elements.knob.hidden = false;
    knobPosition = { ...KNOB_HOME };
    placeKnob(knobPosition.x, knobPosition.y);
    announce('锈迹已擦除，请把旋钮拖到圆形底座');
  }
}

function positionCloth(point) {
  const rect = elements.radioWrap.getBoundingClientRect();
  elements.cloth.style.left = `${point.x / WIDTH * rect.width}px`;
  elements.cloth.style.top = `${point.y / HEIGHT * rect.height}px`;
}

function onCleaningStart(event) {
  if (state.phase !== 'dust' && state.phase !== 'rust') return;
  event.preventDefault();
  audio.unlock();
  pointerId = event.pointerId;
  lastPoint = eventPoint(event);
  elements.canvas.setPointerCapture(pointerId);
  elements.cloth.classList.add('visible');
  positionCloth(lastPoint);
  eraseSegment(lastPoint, lastPoint, state.phase);
}

function onCleaningMove(event) {
  if (event.pointerId !== pointerId || (state.phase !== 'dust' && state.phase !== 'rust')) return;
  event.preventDefault();
  const point = eventPoint(event);
  const speed = Math.min(1, Math.hypot(point.x - lastPoint.x, point.y - lastPoint.y) / 35);
  eraseSegment(lastPoint, point, state.phase);
  audio.wipe(state.phase, speed);
  positionCloth(point);
  lastPoint = point;
}

function onCleaningEnd(event) {
  if (event.pointerId !== pointerId) return;
  pointerId = null;
  lastPoint = null;
  elements.cloth.classList.remove('visible');
}

function placeKnob(x, y) {
  const rect = elements.radioWrap.getBoundingClientRect();
  elements.knob.style.left = `${x / WIDTH * rect.width - elements.knob.offsetWidth / 2}px`;
  elements.knob.style.top = `${y / HEIGHT * rect.height - elements.knob.offsetHeight / 2}px`;
}

function updateTuningVisuals() {
  const clarity = tuningClarity(state.frequency);
  const needleX = 556 + state.frequency * 113;
  elements.needle.setAttribute('transform', `translate(${needleX - 556} 0)`);
  elements.knob.style.setProperty('--rotation', `${-135 + state.frequency * 270}deg`);
  audio.setTuning(clarity);
}

function onKnobStart(event) {
  if (state.phase !== 'install' && state.phase !== 'tune') return;
  event.preventDefault();
  audio.unlock();
  elements.knob.setPointerCapture(event.pointerId);
  knobGesture = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startPosition: { ...knobPosition },
    startFrequency: state.frequency,
  };
  if (state.phase === 'tune') audio.startRadio();
}

function onKnobMove(event) {
  if (!knobGesture || event.pointerId !== knobGesture.pointerId) return;
  event.preventDefault();
  const rect = elements.radioWrap.getBoundingClientRect();
  if (state.phase === 'install') {
    knobPosition = {
      x: Math.max(0, Math.min(WIDTH, knobGesture.startPosition.x + (event.clientX - knobGesture.startX) / rect.width * WIDTH)),
      y: Math.max(0, Math.min(HEIGHT, knobGesture.startPosition.y + (event.clientY - knobGesture.startY) / rect.height * HEIGHT)),
    };
    placeKnob(knobPosition.x, knobPosition.y);
  } else if (state.phase === 'tune') {
    const nextFrequency = knobGesture.startFrequency + (event.clientX - knobGesture.startX) / rect.width * 2.2;
    state = setFrequency(state, nextFrequency);
    updateTuningVisuals();
  }
}

function onKnobEnd(event) {
  if (!knobGesture || event.pointerId !== knobGesture.pointerId) return;
  knobGesture = null;
  if (state.phase !== 'install') return;

  const rect = elements.radioWrap.getBoundingClientRect();
  const distance = Math.hypot(
    (knobPosition.x - KNOB_TARGET.x) / WIDTH * rect.width,
    (knobPosition.y - KNOB_TARGET.y) / HEIGHT * rect.height,
  );
  const previousState = state;
  state = installKnob(state, distance, Math.max(64, rect.width * 0.17));

  if (state.phase === 'tune') {
    knobPosition = { ...KNOB_TARGET };
    elements.knob.classList.add('snapping', 'installed');
    elements.knob.setAttribute('aria-label', '已安装旋钮：左右拖动调频');
    placeKnob(knobPosition.x, knobPosition.y);
    window.setTimeout(() => elements.knob.classList.remove('snapping'), 200);
    audio.install();
    audio.startRadio();
    updateTuningVisuals();
    updateInterface();
    announce('旋钮已安装，左右拖动旋钮寻找清晰节目');
  } else {
    state = previousState;
    knobPosition = { ...KNOB_HOME };
    elements.knob.classList.add('snapping');
    placeKnob(knobPosition.x, knobPosition.y);
    window.setTimeout(() => elements.knob.classList.remove('snapping'), 200);
  }
}

function updateInterface() {
  elements.app.dataset.phase = state.phase;
  elements.radioWrap.classList.toggle('awaiting-knob', state.phase === 'install');
  elements.canvas.classList.toggle('inactive', state.phase !== 'dust' && state.phase !== 'rust');
}

function buildComparison() {
  [elements.before, elements.after].forEach((container) => {
    const clone = elements.radioArt.cloneNode(true);
    clone.removeAttribute('id');
    const needle = clone.querySelector('#tuning-needle');
    const glow = clone.querySelector('#power-glow');
    const lamp = clone.querySelector('#power-lamp');
    if (container === elements.before) {
      needle?.setAttribute('transform', 'translate(0 0)');
      glow?.setAttribute('opacity', '0');
      lamp?.setAttribute('fill', '#71634b');
    }
    needle?.removeAttribute('id');
    glow?.removeAttribute('id');
    lamp?.removeAttribute('id');
    container.replaceChildren(clone);
  });
}

function showStory() {
  if (elements.dialog.open) return;
  buildComparison();
  if (typeof elements.dialog.showModal === 'function') elements.dialog.showModal();
  else elements.dialog.setAttribute('open', '');
}

function finishRepair() {
  elements.lamp.setAttribute('fill', '#ffd28a');
  elements.glow.setAttribute('opacity', '1');
  elements.sheen.classList.remove('play');
  void elements.sheen.offsetWidth;
  elements.sheen.classList.add('play');
  elements.caption.classList.add('visible');
  audio.setTuning(1);
  audio.complete();
  updateInterface();
  announce('修复完成，收音机重新响起');
  finishTimer = window.setTimeout(showStory, 1050);
}

function resetGame() {
  if (finishTimer) window.clearTimeout(finishTimer);
  finishTimer = null;
  if (elements.dialog.open) elements.dialog.close();
  audio.stopRadio();
  state = createGameState();
  pointerId = null;
  lastPoint = null;
  knobGesture = null;
  knobPosition = { ...KNOB_HOME };
  elements.knob.hidden = true;
  elements.knob.classList.remove('installed', 'snapping');
  elements.knob.setAttribute('aria-label', '旋钮：拖到收音机底座');
  elements.knob.style.setProperty('--rotation', '-38deg');
  elements.needle.setAttribute('transform', 'translate(0 0)');
  elements.lamp.setAttribute('fill', '#71634b');
  elements.glow.setAttribute('opacity', '0');
  elements.sheen.classList.remove('play');
  elements.caption.classList.remove('visible');
  elements.cloth.classList.remove('visible');
  setupCleaningLayer('dust');
  updateInterface();
  announce('已重新开始，请擦拭收音机上的灰尘');
}

function announce(message) {
  elements.announcer.textContent = message;
}

function animationFrame(now) {
  const elapsed = Math.min(100, now - lastFrameAt);
  lastFrameAt = now;
  if (state.phase === 'tune') {
    state = updateTuning(state, elapsed);
    if (state.phase === 'complete') finishRepair();
  }
  requestAnimationFrame(animationFrame);
}

elements.canvas.addEventListener('pointerdown', onCleaningStart);
elements.canvas.addEventListener('pointermove', onCleaningMove);
elements.canvas.addEventListener('pointerup', onCleaningEnd);
elements.canvas.addEventListener('pointercancel', onCleaningEnd);
elements.knob.addEventListener('pointerdown', onKnobStart);
elements.knob.addEventListener('pointermove', onKnobMove);
elements.knob.addEventListener('pointerup', onKnobEnd);
elements.knob.addEventListener('pointercancel', onKnobEnd);
elements.radioWrap.addEventListener('click', () => {
  if (state.phase === 'complete') showStory();
});

elements.sound.addEventListener('click', async () => {
  await audio.unlock();
  const muted = !audio.muted;
  audio.setMuted(muted);
  elements.sound.setAttribute('aria-pressed', String(muted));
  elements.sound.setAttribute('aria-label', muted ? '打开声音' : '关闭声音');
});
elements.replay.addEventListener('click', resetGame);
elements.listen.addEventListener('click', () => elements.dialog.close());
elements.dialog.addEventListener('cancel', () => elements.dialog.close());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.suspend();
  else audio.resume();
});

new ResizeObserver(resizeCanvas).observe(elements.radioWrap);
setupCleaningLayer('dust');
updateInterface();
resizeCanvas();
requestAnimationFrame(animationFrame);
