import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../js/shared/rng.js';
import {
  bpmToBeatMs, nearestBeatErrorMs, gradeTiming, calibrateOffset, median,
} from '../js/rhythm.js';
import { generateProblem } from '../js/math-logic.js';

test('bpmToBeatMs: 120bpm = 500ms, 60bpm = 1000ms', () => {
  assert.equal(bpmToBeatMs(120), 500);
  assert.equal(bpmToBeatMs(60), 1000);
});

test('nearestBeatErrorMs: 박자 위는 0, 앞당김/늦음 부호', () => {
  assert.equal(nearestBeatErrorMs(2000, 0, 500), 0);
  assert.equal(nearestBeatErrorMs(2050, 0, 500), 50);
  assert.equal(nearestBeatErrorMs(1950, 0, 500), -50);
  assert.equal(nearestBeatErrorMs(2250, 0, 500), 250);
  assert.equal(nearestBeatErrorMs(2400, 0, 500), -100);
});

test('nearestBeatErrorMs: 보정 오프셋을 빼서 기기 지연을 보상', () => {
  // 기기가 120ms 늦게 들리는 환경: 탭이 2120에 있어도 박자로 본다
  assert.equal(nearestBeatErrorMs(2120, 0, 500, 120), 0);
  assert.equal(nearestBeatErrorMs(2000, 0, 500, 120), -120);
});

test('gradeTiming 경계값', () => {
  assert.deepEqual(gradeTiming(0), { label: 'PERFECT', bonus: 50 });
  assert.equal(gradeTiming(80).label, 'PERFECT');
  assert.equal(gradeTiming(81).label, 'GOOD');
  assert.equal(gradeTiming(180).bonus, 25);
  assert.equal(gradeTiming(181).label, 'OK');
  assert.equal(gradeTiming(300).bonus, 10);
  assert.deepEqual(gradeTiming(301), { label: 'MISS', bonus: 0 });
  assert.equal(gradeTiming(-80).label, 'PERFECT');
});

test('median: 홀수·짝수·이상치', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([100, 110, 120, 900]), 115);
});

test('calibrateOffset: 탭 오차의 중앙값', () => {
  // 박자 1000ms, 시작 0. 탭 오차 [0, 120, -20, 120] → 중앙값 60
  const offset = calibrateOffset([0, 1120, 1980, 3120], 0, 1000);
  assert.equal(offset, 60);
});

test('calibrateOffset: 탭이 2개 미만이면 오류', () => {
  assert.throws(() => calibrateOffset([100], 0, 1000), /2개/);
});

test('math-logic 복사본 동작: 정답·난이도', () => {
  const p = generateProblem(createRng(42), 2);
  const m = p.prompt.match(/^(\d+) ([+\-×÷]) (\d+) = \?$/);
  assert.ok(m, p.prompt);
  const a = Number(m[1]); const b = Number(m[3]);
  const v = m[2] === '+' ? a + b : m[2] === '-' ? a - b : m[2] === '×' ? a * b : a / b;
  assert.equal(p.answer, v);
});

test('summarizeErrors: 오차 분포 요약', async () => {
  const { summarizeErrors } = await import('../js/rhythm.js');
  const s = summarizeErrors([10, -20, 80, 200, 400]);
  assert.equal(s.count, 5);
  assert.ok(s.meanAbs > 0);
  assert.equal(s.perfect, 3); // 10, -20, 80
});

test('timingReport: 등급별 개수와 요약 문구', async () => {
  const { timingReport } = await import('../js/rhythm.js');
  const report = timingReport([10, -20, 120, 250, 400]);
  assert.equal(report.count, 5);
  assert.deepEqual(report.grades, { PERFECT: 2, GOOD: 1, OK: 1, MISS: 1 });
  assert.equal(report.meanAbsMs, 160);
  assert.equal(report.maxAbsMs, 400);
  assert.match(report.text, /PERFECT 2/);
  assert.match(report.text, /평균 오차 160ms/);
  const empty = timingReport([]);
  assert.equal(empty.count, 0);
  assert.deepEqual(empty.grades, { PERFECT: 0, GOOD: 0, OK: 0, MISS: 0 });
});

test('bpmPatternFor: 구간별 속도 패턴', async () => {
  const { bpmPatternFor } = await import('../js/rhythm.js');
  assert.equal(bpmPatternFor(0, 110), 110);
  assert.ok(bpmPatternFor(5, 110) >= 110);
});
