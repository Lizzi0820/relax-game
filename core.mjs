export const CLEAN_THRESHOLD = 0.78;
export const TUNE_TARGET = 0.68;
export const TUNE_DWELL_MS = 650;
export const TUNE_TOLERANCE = 0.045;

export function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

export function createGameState() {
  return {
    phase: 'dust',
    dust: 0,
    rust: 0,
    installed: false,
    frequency: 0.14,
    tunedFor: 0,
  };
}

export function advanceCleaning(state, erasedFraction, nextPhases = {}) {
  if (state.phase !== 'dust' && state.phase !== 'rust') return state;

  const key = state.phase;
  const current = state[key];
  const nextProgress = clamp(current + Math.max(0, erasedFraction));
  const next = { ...state, [key]: nextProgress };

  if (nextProgress < CLEAN_THRESHOLD) return next;
  next[key] = 1;
  next.phase = key === 'dust' ? (nextPhases.dust || 'rust') : (nextPhases.rust || 'install');
  return next;
}

export function installKnob(state, distance, radius = 72, nextPhase = 'tune') {
  if (state.phase !== 'install' || distance > radius) return state;
  return { ...state, installed: true, phase: nextPhase };
}

export function advanceWind(state, turns, target = 2) {
  if (state.phase !== 'wind') return state;
  const wound = Math.max(state.wound || 0, turns);
  if (wound < target) return { ...state, wound };
  return { ...state, wound, phase: 'install' };
}

export function pressSwitch(state) {
  if (state.phase !== 'press') return state;
  return { ...state, pressed: true, phase: 'complete' };
}

export function setFrequency(state, value) {
  if (state.phase !== 'tune') return state;
  return { ...state, frequency: clamp(value), tunedFor: 0 };
}

export function tuningClarity(frequency, target = TUNE_TARGET) {
  return clamp(1 - Math.abs(frequency - target) / 0.24);
}

export function updateTuning(state, elapsedMs, config = {}) {
  if (state.phase !== 'tune') return state;
  const target = config.target ?? TUNE_TARGET;
  const tolerance = config.tolerance ?? TUNE_TOLERANCE;
  const dwell = config.dwell ?? TUNE_DWELL_MS;
  const clearEnough = Math.abs(state.frequency - target) <= tolerance;
  if (!clearEnough) return { ...state, tunedFor: 0 };

  const tunedFor = state.tunedFor + Math.max(0, elapsedMs);
  if (tunedFor < dwell) return { ...state, tunedFor };
  return { ...state, tunedFor, phase: 'complete' };
}
