import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameState,
  advanceCleaning,
  installKnob,
  setFrequency,
  tuningClarity,
  updateTuning,
  CLEAN_THRESHOLD,
  TUNE_TARGET,
  TUNE_DWELL_MS,
} from './core.mjs';

test('新局从擦灰开始，没有评分和失败状态', () => {
  const state = createGameState();
  assert.equal(state.phase, 'dust');
  assert.equal(state.dust, 0);
  assert.equal(state.rust, 0);
  assert.equal(state.installed, false);
  assert.equal('score' in state, false);
  assert.equal('failed' in state, false);
});

test('擦灰达到阈值后进入连续除锈', () => {
  const state = advanceCleaning(createGameState(), CLEAN_THRESHOLD);
  assert.equal(state.phase, 'rust');
  assert.equal(state.dust, 1);
  assert.equal(state.rust, 0);
});

test('擦拭进度不会倒退或越过阶段', () => {
  const initial = createGameState();
  assert.equal(advanceCleaning(initial, -1).dust, 0);
  const rust = advanceCleaning(initial, CLEAN_THRESHOLD + 0.2);
  assert.equal(rust.phase, 'rust');
  assert.equal(rust.rust, 0);
});

test('除锈达到阈值后开放旋钮安装', () => {
  let state = advanceCleaning(createGameState(), CLEAN_THRESHOLD);
  state = advanceCleaning(state, CLEAN_THRESHOLD);
  assert.equal(state.phase, 'install');
  assert.equal(state.rust, 1);
});

test('旋钮只在吸附半径内安装成功', () => {
  let state = advanceCleaning(createGameState(), CLEAN_THRESHOLD);
  state = advanceCleaning(state, CLEAN_THRESHOLD);
  const missed = installKnob(state, 73, 72);
  assert.equal(missed.phase, 'install');
  const installed = installKnob(missed, 72, 72);
  assert.equal(installed.phase, 'tune');
  assert.equal(installed.installed, true);
});

test('清洁阶段不能提前安装旋钮', () => {
  const state = installKnob(createGameState(), 0, 72);
  assert.equal(state.installed, false);
  assert.equal(state.phase, 'dust');
});

test('调频值被限制在有效范围', () => {
  let state = installKnob(advanceCleaning(advanceCleaning(createGameState(), 1), 1), 0);
  assert.equal(setFrequency(state, -2).frequency, 0);
  assert.equal(setFrequency(state, 3).frequency, 1);
});

test('越接近目标频率节目越清晰', () => {
  assert.equal(tuningClarity(TUNE_TARGET), 1);
  assert.ok(tuningClarity(TUNE_TARGET) > tuningClarity(TUNE_TARGET + 0.1));
  assert.equal(tuningClarity(0), 0);
});

test('保持在清晰频段一段时间后完成修复', () => {
  let state = installKnob(advanceCleaning(advanceCleaning(createGameState(), 1), 1), 0);
  state = setFrequency(state, TUNE_TARGET);
  state = updateTuning(state, TUNE_DWELL_MS - 1);
  assert.equal(state.phase, 'tune');
  state = updateTuning(state, 1);
  assert.equal(state.phase, 'complete');
});

test('离开清晰频段会重新计算稳定时间', () => {
  let state = installKnob(advanceCleaning(advanceCleaning(createGameState(), 1), 1), 0);
  state = updateTuning(setFrequency(state, TUNE_TARGET), 300);
  state = updateTuning(setFrequency(state, 0), 300);
  assert.equal(state.tunedFor, 0);
  assert.equal(state.phase, 'tune');
});

test('重玩恢复全部初始状态', () => {
  let state = installKnob(advanceCleaning(advanceCleaning(createGameState(), 1), 1), 0);
  state = updateTuning(setFrequency(state, TUNE_TARGET), TUNE_DWELL_MS);
  const reset = createGameState();
  assert.equal(reset.phase, 'dust');
  assert.equal(reset.frequency, createGameState().frequency);
  assert.equal(reset.tunedFor, 0);
});
