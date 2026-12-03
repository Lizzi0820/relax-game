import {
  advanceCleaning,
  advanceWind,
  createGameState,
  installKnob,
  pressSwitch,
  setFrequency,
  tuningClarity,
  updateTuning,
} from './core.mjs';
import { RepairAudio } from './audio.mjs';
import { OBJECTS, findObject } from './objects.mjs';

const WIDTH = 840;
const HEIGHT = 520;
const GRID_SIZE = 12;
const ZONE_COLUMNS = 3;
const ZONE_ROWS = 2;
const ZONE_COUNT = ZONE_COLUMNS * ZONE_ROWS;
const HINT_DURATION_MS = 3600;
const IDLE_DELAY_MS = 7000;
const STORAGE_KEY = 'repair-album-v1';

const SIGNATURES = [
  { id: 'one-shot', name: '一次到位', detail: '一次吸附成功，几乎没有多余动作。', test: (s) => s.installMisses === 0 && s.tuneAdjusts <= 4 },
  { id: 'steady', name: '稳手', detail: '调频干净，很快锁定了清晰的声音。', test: (s) => s.tuneAdjusts <= 8 },
  { id: 'patient', name: '慢工细活', detail: '擦拭覆盖得很完整，一点没落下。', test: (s) => s.wipeStrokes >= 6 },
  { id: 'explorer', name: '摸着石头过河', detail: '试了几回才修好，但每件旧物都值得慢慢摸。', test: () => true },
];

const CAPTION_PREFIX = { radio: '正在播放', alarm: '铃声响起', flashlight: '光束亮起' };

const elements = {
  app: document.querySelector('#app'),
  homeView: document.querySelector('#home-view'),
  repairView: document.querySelector('#repair-view'),
  objectGrid: document.querySelector('#object-grid'),
  homeFoot: document.querySelector('#home-foot'),
  back: document.querySelector('#back-button'),
  scene: document.querySelector('#scene'),
  sceneProps: document.querySelector('#scene-props'),
  radioWrap: document.querySelector('#radio-wrap'),
  artContent: document.querySelector('#art-content'),
  radioArt: document.querySelector('#radio-art'),
  hint: document.querySelector('#hint'),
  canvas: document.querySelector('#cleaning-canvas'),
  cloth: document.querySelector('#cloth'),
  zoneFlash: document.querySelector('#zone-flash'),
  knob: document.querySelector('#knob'),
  knobTarget: document.querySelector('#knob-target'),
  clockFace: document.querySelector('#clock-face-hit'),
  clockReadout: document.querySelector('#clock-readout'),
  clockNow: document.querySelector('#clock-now'),
  needle: document.querySelector('#tuning-needle'),
  lamp: document.querySelector('#power-lamp'),
  glow: document.querySelector('#power-glow'),
  sheen: document.querySelector('#finish-sheen'),
  caption: document.querySelector('#program-caption'),
  captionText: document.querySelector('#caption-text'),
  announcer: document.querySelector('#announcer'),
  sound: document.querySelector('#sound-toggle'),
  dialog: document.querySelector('#story-dialog'),
  before: document.querySelector('#before-radio'),
  after: document.querySelector('#after-radio'),
  signatureBadge: document.querySelector('#signature-badge'),
  signatureName: document.querySelector('#signature-name'),
  dialogSignature: document.querySelector('#dialog-signature'),
  signatureDetail: document.querySelector('#signature-detail'),
  storyLabel: document.querySelector('#story-label'),
  storyCopy: document.querySelector('#story-copy'),
  finishActions: document.querySelector('#finish-actions'),
  homeButton: document.querySelector('#home-button'),
  dialogHomeButton: document.querySelector('#dialog-home-button'),
  story: document.querySelector('#story-button'),
  share: document.querySelector('#share-button'),
  shareStatus: document.querySelector('#share-status'),
};

const audio = new RepairAudio();
const visibleContext = elements.canvas.getContext('2d');
const layer = document.createElement('canvas');
layer.width = WIDTH;
layer.height = HEIGHT;
const layerContext = layer.getContext('2d');

const cachedRadioArt = elements.artContent.innerHTML;

let currentObject = OBJECTS[0];
let currentVariant = 0;
let state = createGameState();
let cleaningGrid = [];
let activeCells = 0;
let cleanedCells = 0;
let pointerId = null;
let lastPoint = null;
let knobPosition = { ...currentObject.knobHome };
let knobGesture = null;
let windGesture = null;
let batteryReversed = false;
let batterySlot = 0;
let clockState = { minute: 60, hour: 305 };
let clockDrag = null;
let clockHintStep = -1;
let lastFrameAt = performance.now();
let zoneTotals = Array(ZONE_COUNT).fill(0);
let zoneCleaned = Array(ZONE_COUNT).fill(0);
let zoneAnnounced = Array(ZONE_COUNT).fill(false);
let hintTimer = null;
let transitionTimer = null;
let lastInteractionAt = performance.now();
let idleHintShown = false;
let stats = freshStats();
let lastSignature = SIGNATURES[SIGNATURES.length - 1];

function freshStats() {
  return { installMisses: 0, tuneAdjusts: 0, wipeStrokes: 0, startedAt: performance.now() };
}

function nextPhaseAfter(phase) {
  const flow = currentObject.flow || ['dust', 'rust', 'install', 'tune'];
  const index = flow.indexOf(phase);
  return flow[index + 1] || 'complete';
}

function isTuning() {
  return state.phase === 'tune';
}

function phasePartPosition() {
  if (state.phase === 'wind') return currentObject.windPosition || currentObject.knobHome;
  if (state.phase === 'press') return currentObject.switchPosition || currentObject.knobHome;
  if (isTuning()) return currentObject.knobTarget;
  return knobPosition;
}

function currentInstallTarget() {
  if (currentObject.batterySlots) return currentObject.batterySlots[batterySlot] || currentObject.knobTarget;
  return currentObject.knobTarget;
}

function clockReady() {
  const c = currentObject.clock;
  if (!c) return false;
  return Math.abs(clockState.minute - c.minuteTarget) <= c.minuteTolerance
    && Math.abs(clockState.hour - c.hourTarget) <= c.hourTolerance;
}

function renderClockHands() {
  const c = currentObject.clock;
  if (!c) return;
  elements.artContent.querySelector('#hand-minute')?.setAttribute('transform', `rotate(${clockState.minute} ${c.cx} ${c.cy})`);
  elements.artContent.querySelector('#hand-hour')?.setAttribute('transform', `rotate(${clockState.hour} ${c.cx} ${c.cy})`);
}

function positionClockFace() {
  const c = currentObject.clock;
  if (!c) return;
  const r = 132;
  elements.clockFace.style.left = `${(c.cx - r) / WIDTH * 100}%`;
  elements.clockFace.style.top = `${(c.cy - r) / HEIGHT * 100}%`;
  elements.clockFace.style.width = `${r * 2 / WIDTH * 100}%`;
  elements.clockFace.style.height = `${r * 2 / HEIGHT * 100}%`;
}

function clockAngle(event) {
  const rect = elements.radioWrap.getBoundingClientRect();
  const c = currentObject.clock;
  const dx = event.clientX - (rect.left + c.cx / WIDTH * rect.width);
  const dy = event.clientY - (rect.top + c.cy / HEIGHT * rect.height);
  return { deg: (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, dist: Math.hypot(dx, dy) / rect.width * WIDTH };
}

function clockText() {
  const hour = (Math.floor(clockState.hour / 30) % 12) || 12;
  const minute = Math.round(clockState.minute / 6) % 60;
  return `${hour}:${String(minute).padStart(2, '0')}`;
}

function clockProgress() {
  const c = currentObject.clock;
  if (!c) return { minuteOK: false, hourOK: false };
  return {
    minuteOK: Math.abs(clockState.minute - c.minuteTarget) <= c.minuteTolerance,
    hourOK: Math.abs(clockState.hour - c.hourTarget) <= c.hourTolerance,
  };
}

function renderClockGuidance() {
  const { minuteOK, hourOK } = clockProgress();
  const minuteMark = elements.artContent.querySelector('#target-minute');
  const hourMark = elements.artContent.querySelector('#target-hour');
  if (minuteMark) {
    minuteMark.setAttribute('opacity', minuteOK ? '1' : '.65');
    minuteMark.setAttribute('fill', minuteOK ? '#ffd28a' : 'none');
  }
  if (hourMark) {
    hourMark.setAttribute('opacity', hourOK ? '1' : '.65');
    hourMark.setAttribute('fill', hourOK ? '#ffd28a' : 'none');
  }
  elements.clockNow.textContent = `现在 ${clockText()}`;
  const step = minuteOK ? (hourOK ? 2 : 1) : 0;
  if (step !== clockHintStep) {
    clockHintStep = step;
    if (step > 0) vibrateShort();
    if (step === 0) announce('先把外圈分针拨到正下方的 6');
    else if (step === 1) announce('分针到位。再把内圈时针拨到 6 和 7 之间');
    else announce('两根针都到位了，保持住');
  }
}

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

function zoneFor(x, y) {
  const column = Math.min(ZONE_COLUMNS - 1, Math.max(0, Math.floor(x / WIDTH * ZONE_COLUMNS)));
  const row = Math.min(ZONE_ROWS - 1, Math.max(0, Math.floor(y / HEIGHT * ZONE_ROWS)));
  return row * ZONE_COLUMNS + column;
}

function isBody(x, y) {
  return currentObject.bodyShapes.some((shape) => {
    if (shape.type === 'circle') return (x - shape.cx) ** 2 + (y - shape.cy) ** 2 <= shape.r ** 2;
    if (shape.type === 'ellipse') return ((x - shape.cx) / shape.rx) ** 2 + ((y - shape.cy) / shape.ry) ** 2 <= 1;
    const nearestX = Math.max(shape.x + shape.r, Math.min(shape.x + shape.w - shape.r, x));
    const nearestY = Math.max(shape.y + shape.r, Math.min(shape.y + shape.h - shape.r, y));
    return (x - nearestX) ** 2 + (y - nearestY) ** 2 <= shape.r ** 2;
  });
}

function isRust(x, y) {
  return currentObject.rustLayouts[currentVariant].some((patch) => ((x - patch.x) / patch.rx) ** 2 + ((y - patch.y) / patch.ry) ** 2 <= 1);
}

function bodyPath(context) {
  context.beginPath();
  currentObject.bodyShapes.forEach((shape) => {
    if (shape.type === 'circle') context.moveTo(shape.cx + shape.r, shape.cy), context.arc(shape.cx, shape.cy, shape.r, 0, Math.PI * 2);
    else if (shape.type === 'ellipse') context.moveTo(shape.cx + shape.rx, shape.cy), context.ellipse(shape.cx, shape.cy, shape.rx, shape.ry, 0, 0, Math.PI * 2);
    else if (typeof context.roundRect === 'function') context.roundRect(shape.x, shape.y, shape.w, shape.h, shape.r);
    else context.rect(shape.x, shape.y, shape.w, shape.h);
  });
}

function makeGrid(kind) {
  cleaningGrid = [];
  activeCells = 0;
  cleanedCells = 0;
  zoneTotals = Array(ZONE_COUNT).fill(0);
  zoneCleaned = Array(ZONE_COUNT).fill(0);
  zoneAnnounced = Array(ZONE_COUNT).fill(false);
  for (let y = GRID_SIZE / 2; y < HEIGHT; y += GRID_SIZE) {
    for (let x = GRID_SIZE / 2; x < WIDTH; x += GRID_SIZE) {
      const active = kind === 'dust' ? isBody(x, y) : isRust(x, y);
      const zone = zoneFor(x, y);
      cleaningGrid.push({ x, y, active, cleaned: false, zone });
      if (active) {
        activeCells += 1;
        zoneTotals[zone] += 1;
      }
    }
  }
}

function drawDust() {
  const random = seededRandom(1994 + currentVariant * 37);
  layerContext.save();
  bodyPath(layerContext);
  layerContext.clip();

  const dustGradient = layerContext.createLinearGradient(90, 110, 720, 420);
  dustGradient.addColorStop(0, 'rgba(108, 101, 86, .42)');
  dustGradient.addColorStop(0.5, 'rgba(88, 85, 74, .34)');
  dustGradient.addColorStop(1, 'rgba(104, 92, 74, .4)');
  layerContext.fillStyle = dustGradient;
  layerContext.fillRect(60, 60, 720, 420);

  currentObject.dustPatches.forEach((patch) => {
    layerContext.save();
    layerContext.translate(patch.x, patch.y);
    layerContext.scale(patch.rx, patch.ry);
    const patchGradient = layerContext.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    patchGradient.addColorStop(0, 'rgba(82, 78, 66, .58)');
    patchGradient.addColorStop(0.6, 'rgba(92, 86, 72, .36)');
    patchGradient.addColorStop(1, 'rgba(104, 96, 80, 0)');
    layerContext.fillStyle = patchGradient;
    layerContext.beginPath();
    layerContext.arc(0, 0, 1, 0, Math.PI * 2);
    layerContext.fill();
    layerContext.restore();
  });

  for (let i = 0; i < 900; i += 1) {
    const x = 60 + random() * 720;
    const y = 60 + random() * 420;
    const radius = 0.6 + random() * 2.6;
    layerContext.fillStyle = random() > 0.35 ? `rgba(51,48,40,${0.05 + random() * 0.14})` : `rgba(230,214,178,${0.05 + random() * 0.1})`;
    layerContext.beginPath();
    layerContext.arc(x, y, radius, 0, Math.PI * 2);
    layerContext.fill();
  }
  layerContext.restore();
}

function drawRust() {
  const random = seededRandom(1978 + currentVariant * 53);
  currentObject.rustLayouts[currentVariant].forEach((patch) => {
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

function triggerZoneFeedback(zone, kind) {
  if (zoneAnnounced[zone]) return;
  zoneAnnounced[zone] = true;
  const column = zone % ZONE_COLUMNS;
  const row = Math.floor(zone / ZONE_COLUMNS);
  elements.zoneFlash.style.setProperty('--zone-x', `${(column + 0.5) / ZONE_COLUMNS * 100}%`);
  elements.zoneFlash.style.setProperty('--zone-y', `${(row + 0.5) / ZONE_ROWS * 100}%`);
  elements.zoneFlash.className = `zone-flash ${kind}`;
  void elements.zoneFlash.offsetWidth;
  elements.zoneFlash.classList.add('play');
  audio.detail(kind);
}

function resizeCanvas() {
  const rect = elements.radioWrap.getBoundingClientRect();
  if (rect.width < 1) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  elements.canvas.width = Math.max(1, Math.round(rect.width * ratio));
  elements.canvas.height = Math.max(1, Math.round(rect.height * ratio));
  renderLayer();
  if (state.phase === 'install' || state.phase === 'wind' || state.phase === 'press') {
    const pos = phasePartPosition();
    placeKnob(pos.x, pos.y);
  }
  if (state.phase === 'install') updateKnobProximity();
  if (isTuning() || state.phase === 'complete') placeKnob(currentObject.knobTarget.x, currentObject.knobTarget.y);
  positionKnobTarget();
  positionClockFace();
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
  const touchedZones = new Set();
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
      zoneCleaned[cell.zone] += 1;
      touchedZones.add(cell.zone);
    }
  });

  touchedZones.forEach((zone) => {
    if (zoneTotals[zone] > 0 && zoneCleaned[zone] / zoneTotals[zone] >= 0.55) {
      triggerZoneFeedback(zone, kind);
    }
  });

  renderLayer();
  if (newlyCleaned > 0) {
    const previousPhase = state.phase;
    state = advanceCleaning(state, newlyCleaned / activeCells, {
      dust: nextPhaseAfter('dust'),
      rust: nextPhaseAfter('rust'),
    });
    updateInterface();
    if (state.phase !== previousPhase) handleCleaningTransition();
  }
}

function showPartAt(position, markup, className) {
  elements.knob.innerHTML = markup;
  elements.knob.className = `knob ${className}`;
  elements.knob.hidden = false;
  elements.knob.classList.add('enter');
  placeKnob(position.x, position.y);
  window.setTimeout(() => elements.knob.classList.remove('enter'), 460);
}

function handleCleaningTransition() {
  if (state.phase === 'rust') {
    pointerId = null;
    lastPoint = null;
    elements.cloth.classList.remove('visible');
    elements.canvas.classList.add('inactive');
    elements.canvas.style.opacity = '0';
    transitionTimer = window.setTimeout(() => {
      setupCleaningLayer('rust');
      elements.canvas.classList.remove('inactive');
      transitionTimer = null;
      noteInteraction();
    }, 230);
    announce('灰尘擦净了，继续擦掉锈迹');
    return;
  }

  if (state.phase === 'wind' || state.phase === 'install') {
    pointerId = null;
    lastPoint = null;
    elements.cloth.classList.remove('visible');
    elements.canvas.classList.add('inactive');
    const isWind = state.phase === 'wind';
    const showPart = () => {
      layerContext.clearRect(0, 0, WIDTH, HEIGHT);
      renderLayer();
      transitionTimer = null;
      if (isWind) {
        showPartAt(currentObject.windPosition, currentObject.windMarkup, 'part-winder');
        announce(currentObject.hints.wind);
      } else {
        enterInstallPhase();
      }
      noteInteraction();
    };
    elements.canvas.style.opacity = '0';
    if (isWind) transitionTimer = window.setTimeout(showPart, 230);
    else showPart();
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
  stats.wipeStrokes += 1;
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

function positionKnobTarget() {
  const { x, y } = currentInstallTarget();
  elements.knobTarget.style.left = `${x / WIDTH * 100}%`;
  elements.knobTarget.style.top = `${y / HEIGHT * 100}%`;
}

function knobDistance() {
  const rect = elements.radioWrap.getBoundingClientRect();
  const target = currentInstallTarget();
  return Math.hypot(
    (knobPosition.x - target.x) / WIDTH * rect.width,
    (knobPosition.y - target.y) / HEIGHT * rect.height,
  );
}

function updateKnobProximity() {
  if (state.phase !== 'install') {
    elements.radioWrap.classList.remove('knob-near');
    return;
  }
  const rect = elements.radioWrap.getBoundingClientRect();
  const radius = Math.max(64, rect.width * 0.17);
  elements.radioWrap.classList.toggle('knob-near', knobDistance() <= radius * 1.7);
}

function vibrateShort() {
  if (typeof navigator === 'object' && typeof navigator.vibrate === 'function') navigator.vibrate(14);
}

function refreshInteractionElements() {
  elements.needle = elements.artContent.querySelector('#tuning-needle');
  elements.lamp = elements.artContent.querySelector('#power-lamp');
  elements.glow = elements.artContent.querySelector('#power-glow');
}

function updateTuningVisuals() {
  const clarity = tuningClarity(state.frequency, currentObject.tuneTarget);
  elements.needle?.setAttribute('transform', currentObject.needleTransform(state.frequency));
  elements.knob.style.setProperty('--rotation', currentObject.knobRotation(state.frequency));
  audio.setTuning(clarity);
}

function windAngleFrom(event) {
  const rect = elements.radioWrap.getBoundingClientRect();
  const pos = currentObject.windPosition;
  return Math.atan2(
    event.clientY - (rect.top + pos.y / HEIGHT * rect.height),
    event.clientX - (rect.left + pos.x / WIDTH * rect.width),
  );
}

function enterInstallPhase() {
  batteryReversed = currentObject.polarity ? (batterySlot + currentVariant) % 2 === 0 : false;
  knobPosition = { ...currentObject.knobHome };
  showPartAt(knobPosition, currentObject.partMarkup, `part-${currentObject.partKind}`);
  elements.knob.style.setProperty('--rotation', '0deg');
  elements.knob.classList.toggle('reversed', batteryReversed);
  elements.knob.setAttribute('aria-label', `零件：拖到${currentObject.partLabel}位置`);
  positionKnobTarget();
  const message = currentObject.batterySlots
    ? `装第 ${batterySlot + 1} 节电池：${batteryReversed ? '正极朝尾了，先轻点翻面' : '正极已朝灯头，拖进筒身'}`
    : currentObject.hints.install;
  announce(message);
  updateInterface();
}

function markSlotFilled() {
  const target = currentInstallTarget();
  const mark = document.createElement('div');
  mark.className = 'slot-filled';
  mark.style.left = `${target.x / WIDTH * 100}%`;
  mark.style.top = `${target.y / HEIGHT * 100}%`;
  elements.radioWrap.appendChild(mark);
}

function clearSlotMarks() {
  elements.radioWrap.querySelectorAll('.slot-filled').forEach((el) => el.remove());
}

function enterSetTimePhase() {
  clockState = { minute: 60, hour: 305 };
  clockHintStep = -1;
  renderClockHands();
  positionClockFace();
  knobPosition = { ...currentObject.knobTarget };
  placeKnob(knobPosition.x, knobPosition.y);
  elements.clockFace.hidden = false;
  renderClockGuidance();
}

function enterPressPhase() {
  elements.knob.className = 'knob part-switch';
  elements.knob.innerHTML = '<span class="switch-cap"></span>';
  elements.knob.setAttribute('aria-label', '按下尾部开关');
  placeKnob(currentObject.switchPosition.x, currentObject.switchPosition.y);
  announce(currentObject.hints.press);
}

function onKnobStart(event) {
  if (!['install', 'wind', 'press', 'tune'].includes(state.phase)) return;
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
  if (state.phase === 'wind') {
    windGesture = { pointerId: event.pointerId, lastAngle: windAngleFrom(event), turns: 0 };
  }
  if (isTuning()) audio.startRadio();
}

function onKnobMove(event) {
  if (!knobGesture || event.pointerId !== knobGesture.pointerId) return;
  event.preventDefault();
  const rect = elements.radioWrap.getBoundingClientRect();
  if (state.phase === 'wind' && windGesture) {
    const angle = windAngleFrom(event);
    let delta = angle - windGesture.lastAngle;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    windGesture.turns += Math.abs(delta) / (Math.PI * 2);
    windGesture.lastAngle = angle;
    elements.knob.style.setProperty('--rotation', `${windGesture.turns * 540}deg`);
    const target = currentObject.windTurns || 2;
    if (windGesture.turns >= target) {
      state = advanceWind(state, windGesture.turns, target);
      windGesture = null;
      knobGesture = null;
      vibrateShort();
      audio.install();
      enterInstallPhase();
    }
  } else if (state.phase === 'install') {
    knobPosition = {
      x: Math.max(0, Math.min(WIDTH, knobGesture.startPosition.x + (event.clientX - knobGesture.startX) / rect.width * WIDTH)),
      y: Math.max(0, Math.min(HEIGHT, knobGesture.startPosition.y + (event.clientY - knobGesture.startY) / rect.height * HEIGHT)),
    };
    placeKnob(knobPosition.x, knobPosition.y);
    updateKnobProximity();
  } else if (isTuning()) {
    let nextFrequency = knobGesture.startFrequency + (event.clientX - knobGesture.startX) / rect.width * 2.2;
    if (currentObject.discrete) nextFrequency = Math.round(nextFrequency * 12) / 12;
    stats.tuneAdjusts += 1;
    state = setFrequency(state, nextFrequency);
    updateTuningVisuals();
  }
}

function onKnobEnd(event) {
  if (state.phase === 'wind') {
    windGesture = null;
    return;
  }
  if (!knobGesture || event.pointerId !== knobGesture.pointerId) return;
  const startX = knobGesture.startX;
  const startY = knobGesture.startY;
  knobGesture = null;

  if (state.phase === 'press') {
    state = pressSwitch(state);
    if (state.phase === 'complete') {
      vibrateShort();
      audio.install();
      finishRepair();
    }
    return;
  }
  if (state.phase !== 'install') return;

  const moved = Math.hypot(event.clientX - startX, event.clientY - startY);
  if (currentObject.polarity && moved < 7) {
    batteryReversed = !batteryReversed;
    elements.knob.classList.toggle('reversed', batteryReversed);
    announce(batteryReversed ? '电池翻了个头，正极朝筒尾了' : '正极朝向灯头了，再拖进筒身');
    return;
  }
  if (currentObject.polarity && batteryReversed) {
    stats.installMisses += 1;
    announce('正极朝反了，轻点电池翻个面');
    return;
  }

  const rect = elements.radioWrap.getBoundingClientRect();
  const radius = Math.max(64, rect.width * 0.17);
  if (knobDistance() > radius) {
    stats.installMisses += 1;
    elements.knob.classList.add('miss');
    window.setTimeout(() => elements.knob.classList.remove('miss'), 240);
    announce('还差一点，拖动再试一次');
    return;
  }

  if (currentObject.batterySlots && batterySlot < currentObject.batterySlots.length - 1) {
    markSlotFilled();
    batterySlot += 1;
    vibrateShort();
    audio.install();
    enterInstallPhase();
    return;
  }

  state = installKnob(state, 0, radius, nextPhaseAfter('install'));
  elements.radioWrap.classList.remove('knob-near');
  elements.radioWrap.classList.add('just-snapped');
  elements.knob.classList.add('snapping', 'installed');
  vibrateShort();
  audio.install();
  window.setTimeout(() => elements.knob.classList.remove('snapping'), 200);
  window.setTimeout(() => elements.radioWrap.classList.remove('just-snapped'), 380);
  if (isTuning()) {
    knobPosition = { ...currentObject.knobTarget };
    placeKnob(knobPosition.x, knobPosition.y);
    elements.knob.setAttribute('aria-label', '左右拖动校准');
    audio.startRadio();
    updateTuningVisuals();
    announce(`${currentObject.partLabel}已装好，${currentObject.hints[state.phase]}`);
  } else if (state.phase === 'setTime') {
    enterSetTimePhase();
  } else {
    enterPressPhase();
  }
  updateInterface();
}

function onClockStart(event) {
  if (state.phase !== 'setTime' || !currentObject.clock) return;
  event.preventDefault();
  audio.unlock();
  const { dist } = clockAngle(event);
  clockDrag = { pointerId: event.pointerId, hand: dist < 70 ? 'hour' : 'minute' };
  elements.clockFace.setPointerCapture(event.pointerId);
}

function onClockMove(event) {
  if (!clockDrag || event.pointerId !== clockDrag.pointerId) return;
  event.preventDefault();
  const { deg } = clockAngle(event);
  if (clockDrag.hand === 'minute') clockState.minute = (Math.round(deg / 30) * 30) % 360;
  else clockState.hour = (Math.round(deg / 15) * 15) % 360;
  stats.tuneAdjusts += 1;
  renderClockHands();
  renderClockGuidance();
  audio.setTuning(clockReady() ? 1 : 0.25);
  noteInteraction();
}

function onClockEnd(event) {
  if (!clockDrag || event.pointerId !== clockDrag.pointerId) return;
  clockDrag = null;
  if (clockReady()) announce('分针时针都到位了，保持住');
}

function updateInterface() {
  elements.app.dataset.phase = state.phase;
  elements.radioWrap.classList.toggle('awaiting-knob', state.phase === 'install');
  elements.canvas.classList.toggle('inactive', state.phase !== 'dust' && state.phase !== 'rust');
  elements.clockFace.hidden = state.phase !== 'setTime';
  elements.clockReadout.hidden = state.phase !== 'setTime';
  elements.hint.classList.toggle('strong', state.phase === 'setTime');
}

function buildComparison() {
  [elements.before, elements.after].forEach((container) => {
    const clone = elements.radioArt.cloneNode(true);
    clone.removeAttribute('id');
    const needle = clone.querySelector('#tuning-needle');
    const glow = clone.querySelector('#power-glow');
    const lamp = clone.querySelector('#power-lamp');
    if (container === elements.before) {
      needle?.setAttribute('transform', currentObject.needleTransform(0.14));
      glow?.setAttribute('opacity', '0');
      lamp?.setAttribute('fill', currentObject.lampOff);
    }
    if (currentObject.clock) {
      const c = currentObject.clock;
      const hourDeg = container === elements.before ? 305 : c.hourTarget;
      const minuteDeg = container === elements.before ? 60 : c.minuteTarget;
      clone.querySelector('#hand-hour')?.setAttribute('transform', `rotate(${hourDeg} ${c.cx} ${c.cy})`);
      clone.querySelector('#hand-minute')?.setAttribute('transform', `rotate(${minuteDeg} ${c.cx} ${c.cy})`);
    }
    needle?.removeAttribute('id');
    glow?.removeAttribute('id');
    lamp?.removeAttribute('id');
    clone.querySelector('#target-minute')?.removeAttribute('id');
    clone.querySelector('#target-hour')?.removeAttribute('id');
    container.replaceChildren(clone);
  });
}

function showStory() {
  if (elements.dialog.open) return;
  buildComparison();
  elements.storyCopy.textContent = currentObject.story;
  elements.storyLabel.textContent = `物件故事 · ${currentObject.meta.split(' · ')[0]} 年`;
  elements.dialogSignature.textContent = lastSignature.name;
  elements.signatureDetail.textContent = lastSignature.detail;
  elements.shareStatus.textContent = '';
  if (typeof elements.dialog.showModal === 'function') elements.dialog.showModal();
  else elements.dialog.setAttribute('open', '');
}

function computeSignature() {
  return SIGNATURES.find((item) => item.test(stats)) || SIGNATURES[SIGNATURES.length - 1];
}

function loadAlbum() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveAlbum(album) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(album));
  } catch {
    // 隐私模式下写入失败时不影响本次修复体验
  }
}

function recordRepair() {
  const album = loadAlbum();
  const entry = album[currentObject.id] || { count: 0, signatures: [] };
  entry.count += 1;
  entry.lastSignature = lastSignature.name;
  entry.lastDetail = lastSignature.detail;
  entry.signatures = Array.isArray(entry.signatures) ? entry.signatures : [];
  if (!entry.signatures.includes(lastSignature.name)) entry.signatures.push(lastSignature.name);
  album[currentObject.id] = entry;
  saveAlbum(album);
}

function finishRepair() {
  elements.lamp?.setAttribute('fill', currentObject.lampOn);
  elements.glow?.setAttribute('opacity', '1');
  elements.sheen.classList.remove('play');
  void elements.sheen.offsetWidth;
  elements.sheen.classList.add('play');
  elements.caption.classList.add('visible');
  lastSignature = computeSignature();
  elements.signatureName.textContent = lastSignature.name;
  elements.signatureBadge.classList.add('visible');
  recordRepair();
  audio.setTuning(1);
  audio.complete();
  updateInterface();
  elements.finishActions.classList.add('visible');
  announce(`${currentObject.name}修好了，签名是${lastSignature.name}`);
}

function resetRepair() {
  if (elements.dialog.open) elements.dialog.close();
  if (transitionTimer) {
    window.clearTimeout(transitionTimer);
    transitionTimer = null;
  }
  audio.stopRadio();
  state = createGameState();
  pointerId = null;
  lastPoint = null;
  knobGesture = null;
  windGesture = null;
  batteryReversed = false;
  batterySlot = 0;
  clockDrag = null;
  clockState = { minute: 60, hour: 305 };
  clockHintStep = -1;
  clearSlotMarks();
  elements.clockFace.hidden = true;
  if (currentObject.clock) renderClockHands();
  stats = freshStats();
  knobPosition = { ...currentObject.knobHome };
  currentVariant = (currentVariant + 1) % currentObject.rustLayouts.length;
  elements.knob.hidden = true;
  elements.knob.className = 'knob';
  elements.canvas.style.opacity = '1';
  elements.radioWrap.classList.remove('knob-near', 'just-snapped');
  elements.finishActions.classList.remove('visible');
  elements.signatureBadge.classList.remove('visible');
  elements.knob.setAttribute('aria-label', `零件：拖到${currentObject.partLabel}位置`);
  elements.knob.style.setProperty('--rotation', '-38deg');
  elements.needle?.setAttribute('transform', currentObject.needleTransform(0.14));
  elements.lamp?.setAttribute('fill', currentObject.lampOff);
  elements.glow?.setAttribute('opacity', '0');
  elements.sheen.classList.remove('play');
  elements.caption.classList.remove('visible');
  elements.cloth.classList.remove('visible');
  elements.shareStatus.textContent = '';
  setupCleaningLayer('dust');
  updateInterface();
  noteInteraction();
  announce('已重新开始，请擦拭灰尘');
}

function showHome() {
  if (elements.dialog.open) elements.dialog.close();
  if (transitionTimer) {
    window.clearTimeout(transitionTimer);
    transitionTimer = null;
  }
  audio.stopRadio();
  elements.app.dataset.view = 'home';
  elements.homeView.hidden = false;
  elements.repairView.hidden = true;
  elements.back.hidden = true;
  if (hintTimer) window.clearTimeout(hintTimer);
  elements.hint.classList.remove('visible');
  renderHome();
}

function openObject(id) {
  currentObject = findObject(id);
  currentVariant = 0;
  const art = currentObject.art || cachedRadioArt;
  elements.artContent.innerHTML = art;
  refreshInteractionElements();
  elements.radioArt.setAttribute('aria-label', `一件等待修复的${currentObject.name}`);
  const year = currentObject.meta.split(' · ')[0];
  elements.sceneProps.innerHTML = `${currentObject.props}
    <div class="prop prop-repair-tag"><span>利民维修登记</span><p>故障：${currentObject.fault}</p><small>${year}.6.18</small></div>`;
  elements.captionText.textContent = `${CAPTION_PREFIX[currentObject.id] || '它又响了'} · ${currentObject.caption}`;
  elements.knob.setAttribute('aria-label', `零件：拖到${currentObject.partLabel}位置`);
  elements.app.dataset.view = 'repair';
  elements.homeView.hidden = true;
  elements.repairView.hidden = false;
  elements.back.hidden = false;
  elements.finishActions.classList.remove('visible');
  elements.signatureBadge.classList.remove('visible');
  elements.knob.hidden = true;
  elements.knob.className = 'knob';
  elements.radioWrap.classList.remove('knob-near', 'just-snapped');
  elements.sheen.classList.remove('play');
  elements.caption.classList.remove('visible');
  elements.cloth.classList.remove('visible');
  elements.shareStatus.textContent = '';
  audio.stopRadio();
  state = createGameState();
  stats = freshStats();
  batterySlot = 0;
  clockDrag = null;
  clockState = { minute: 60, hour: 305 };
  clockHintStep = -1;
  clearSlotMarks();
  elements.clockFace.hidden = true;
  if (currentObject.clock) renderClockHands();
  knobPosition = { ...currentObject.knobHome };
  setupCleaningLayer('dust');
  updateInterface();
  resizeCanvas();
  noteInteraction();
  announce(`开始修${currentObject.name}，${currentObject.hints.dust}`);
}

const THUMB_FILLS = {
  bodyPaint: '#6b4d38',
  frontPaint: '#b7a479',
  glass: '#3b3628',
  lampGlow: '#ffd997',
  speakerLines: '#5d5543',
  woodGrain: 'none',
  softShadow: 'none',
};

function thumbMarkup(markup) {
  return markup.replace(/url\(#([\w-]+)\)/g, (match, id) => THUMB_FILLS[id] ?? 'none');
}

function renderHome() {
  const album = loadAlbum();
  elements.objectGrid.replaceChildren();
  OBJECTS.forEach((object) => {
    const record = album[object.id];
    const card = document.createElement('button');
    card.className = `object-card${record?.count ? ' repaired' : ''}`;
    card.type = 'button';
    card.dataset.objectId = object.id;
    const art = object.art || cachedRadioArt;
    card.innerHTML = `
      <span class="card-thumb" aria-hidden="true"><svg viewBox="0 0 840 520">${thumbMarkup(art)}</svg></span>
      <span class="card-info">
        <strong>${object.name}</strong>
        <small>${object.meta}</small>
        <span class="card-fault">${object.fault}</span>
      </span>
      <span class="card-status">${record?.count ? `已修 ${record.count} 件` : '待修'}</span>
      ${record?.lastSignature ? `<span class="card-tag">${record.lastSignature}</span>` : ''}
    `;
    card.addEventListener('click', () => openObject(object.id));
    elements.objectGrid.append(card);
  });
  const repaired = Object.values(album).reduce((sum, item) => sum + (item.count || 0), 0);
  elements.homeFoot.textContent = repaired ? `已修好 ${repaired} 件，标签都留在筐里。` : '修好的物件会放回这里，贴上你的手感标签。';
}

function buildShareCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 840;
  canvas.height = 520;
  const context = canvas.getContext('2d');
  const background = context.createLinearGradient(0, 0, 840, 520);
  background.addColorStop(0, '#e8e4d5');
  background.addColorStop(1, '#cfc7b0');
  context.fillStyle = background;
  context.fillRect(0, 0, 840, 520);
  context.strokeStyle = '#a84c3f';
  context.lineWidth = 8;
  context.strokeRect(28, 28, 784, 464);
  context.fillStyle = '#a84c3f';
  context.font = '700 26px "PingFang SC", sans-serif';
  context.fillText('利民家电维修 · 修复完成', 62, 92);
  context.fillStyle = '#2d302d';
  context.font = '800 58px "PingFang SC", sans-serif';
  context.fillText(currentObject.name, 62, 172);
  context.fillStyle = '#527466';
  context.fillRect(62, 208, 300, 86);
  context.fillStyle = '#fffdf3';
  context.font = '700 34px "PingFang SC", sans-serif';
  context.fillText(`手感签名 · ${lastSignature.name}`, 84, 264);
  context.fillStyle = '#4a4d47';
  context.font = '24px "PingFang SC", sans-serif';
  context.fillText(lastSignature.detail, 62, 348);
  context.fillStyle = '#70766f';
  context.font = '20px "PingFang SC", sans-serif';
  context.fillText(`${currentObject.meta} · ${CAPTION_PREFIX[currentObject.id] || '它又响了'} · ${currentObject.caption}`, 62, 430);
  return canvas;
}

async function shareResult() {
  const canvas = buildShareCanvas();
  try {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('blob unavailable');
    const file = new File([blob], `${currentObject.id}-repair-card.png`, { type: 'image/png' });
    const shareData = { title: '我修好了一件旧物', text: `${currentObject.name} · 手感签名：${lastSignature.name}`, files: [file] };
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share(shareData);
      elements.shareStatus.textContent = '已打开分享面板';
    } else {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      elements.shareStatus.textContent = '成果卡已下载，可自行发送';
    }
  } catch {
    elements.shareStatus.textContent = '分享未完成，可截图保存这张成果卡';
  }
}

function showHint(message, duration = HINT_DURATION_MS) {
  if (!message) return;
  elements.hint.textContent = message;
  elements.hint.classList.add('visible');
  if (hintTimer) window.clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => elements.hint.classList.remove('visible'), duration);
}

function noteInteraction() {
  lastInteractionAt = performance.now();
  idleHintShown = false;
}

function announce(message) {
  elements.announcer.textContent = message;
  if (elements.app.dataset.view === 'repair') showHint(message);
}

function animationFrame(now) {
  const elapsed = Math.min(100, now - lastFrameAt);
  lastFrameAt = now;
  if (elements.app.dataset.view === 'repair' && isTuning()) {
    state = updateTuning(state, elapsed, {
      target: currentObject.tuneTarget,
      tolerance: currentObject.tuneTolerance,
      dwell: currentObject.tuneDwell,
    });
    if (state.phase === 'complete') finishRepair();
  }
  if (elements.app.dataset.view === 'repair' && state.phase === 'setTime') {
    if (clockReady()) {
      const tunedFor = state.tunedFor + elapsed;
      state = { ...state, tunedFor };
      if (tunedFor >= 600) {
        state = { ...state, phase: 'complete' };
        finishRepair();
      }
    } else if (state.tunedFor) {
      state = { ...state, tunedFor: 0 };
    }
  }
  if (elements.app.dataset.view === 'repair' && !idleHintShown && !elements.dialog.open && state.phase !== 'complete' && now - lastInteractionAt > IDLE_DELAY_MS) {
    idleHintShown = true;
    showHint(currentObject.hints[state.phase], 3200);
  }
  requestAnimationFrame(animationFrame);
}

elements.scene.addEventListener('pointerdown', noteInteraction, { passive: true });
elements.scene.addEventListener('pointermove', (event) => {
  if (pointerId === event.pointerId || (knobGesture && knobGesture.pointerId === event.pointerId)) noteInteraction();
}, { passive: true });
document.addEventListener('keydown', noteInteraction);

elements.canvas.addEventListener('pointerdown', onCleaningStart);
elements.canvas.addEventListener('pointermove', onCleaningMove);
elements.canvas.addEventListener('pointerup', onCleaningEnd);
elements.canvas.addEventListener('pointercancel', onCleaningEnd);
elements.knob.addEventListener('pointerdown', onKnobStart);
elements.knob.addEventListener('pointermove', onKnobMove);
elements.knob.addEventListener('pointerup', onKnobEnd);
elements.knob.addEventListener('pointercancel', onKnobEnd);
elements.clockFace.addEventListener('pointerdown', onClockStart);
elements.clockFace.addEventListener('pointermove', onClockMove);
elements.clockFace.addEventListener('pointerup', onClockEnd);
elements.clockFace.addEventListener('pointercancel', onClockEnd);
elements.radioWrap.addEventListener('click', () => {
  if (state.phase === 'complete') showStory();
});

elements.sound.addEventListener('click', async () => {
  noteInteraction();
  await audio.unlock();
  const muted = !audio.muted;
  audio.setMuted(muted);
  elements.sound.setAttribute('aria-pressed', String(muted));
  elements.sound.setAttribute('aria-label', muted ? '打开声音' : '关闭声音');
});
elements.back.addEventListener('click', showHome);
elements.homeButton.addEventListener('click', showHome);
elements.dialogHomeButton.addEventListener('click', showHome);
elements.story.addEventListener('click', showStory);
elements.share.addEventListener('click', shareResult);
elements.dialog.addEventListener('cancel', () => elements.dialog.close());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.suspend();
  else audio.resume();
});

new ResizeObserver(resizeCanvas).observe(elements.radioWrap);
renderHome();
resizeCanvas();
requestAnimationFrame(animationFrame);
