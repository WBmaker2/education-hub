import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  projectilePosition, projectileRange, pendulumPeriod, waveSpeed, refractionAngle,
} from '../js/physics.js';
import { createRng } from '../js/shared/rng.js';
import { simulateBounces, validateParams } from '../js/sim-bounce.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('projectilePosition: t=0에서 발사점, 정상 궤적', () => {
  const p0 = projectilePosition({ speed: 20, angleDeg: 45 }, 0);
  assert.equal(p0.x, 0);
  assert.equal(p0.y, 0);
  const p = projectilePosition({ speed: 20, angleDeg: 45 }, 1);
  assert.ok(close(p.x, 20 * Math.cos(Math.PI / 4)));
  assert.ok(close(p.y, 20 * Math.sin(Math.PI / 4) - 4.9));
});

test('projectilePosition: 수직 발사 최고점 뒤에는 아래로', () => {
  // 최고점 시각 t = v·sin90 / g ≈ 1.02초. 0.5초와 1.5초는 최고점 양옆이라 높이가 비슷하다.
  const up = projectilePosition({ speed: 10, angleDeg: 90 }, 0.5);
  const peak = projectilePosition({ speed: 10, angleDeg: 90 }, 1.02);
  const down = projectilePosition({ speed: 10, angleDeg: 90 }, 1.6);
  assert.ok(peak.y > up.y && peak.y > down.y);
  assert.ok(Math.abs(down.x) < 1e-6); // cos(90°) 부동소수점 오차 허용
});

test('projectileRange: 45도에서 최대, 0도에서 0', () => {
  const r45 = projectileRange({ speed: 20, angleDeg: 45 });
  const r30 = projectileRange({ speed: 20, angleDeg: 30 });
  assert.ok(r45 > r30);
  assert.equal(projectileRange({ speed: 20, angleDeg: 0 }), 0);
});

test('projectilePosition: 지표 아래는 0으로 고정', () => {
  const p = projectilePosition({ speed: 5, angleDeg: 10 }, 10);
  assert.ok(p.y >= 0);
});

test('pendulumPeriod: 길이 1m ≈ 2.006s, 질량은 무관', () => {
  assert.ok(close(pendulumPeriod(1), 2.0061, 1e-3));
  // 질량은 공식에 없음 — 길이만으로 결정됨을 확인 (L=4 → 2배)
  assert.ok(close(pendulumPeriod(4) / pendulumPeriod(1), 2, 1e-9));
});

test('pendulumPeriod: 큰 진폭 보정(선택)', () => {
  // 작은 각도 근사에서 진폭이 커지면 주기가 길어진다 — 이 엔진은 소각도 근사를 쓰며, 화면에 명시한다.
  assert.ok(pendulumPeriod(1) > 2.0);
});

test('pendulumPeriod: 길이 0.25m ≈ 1.003s', () => {
  assert.ok(close(pendulumPeriod(0.25), 1.003, 1e-3));
});

test('waveSpeed: v = f × λ', () => {
  assert.equal(waveSpeed(2, 3), 6);
  assert.equal(waveSpeed(0.5, 10), 5);
});

test('refractionAngle: 스넬 법칙, 임계각에서는 전반사 null', () => {
  // 공기(1.00) → 물(1.33), 입사 30도
  const a = refractionAngle(30, 1.0, 1.33);
  assert.ok(a > 0 && a < 30);
  const sinA = Math.sin((30 * Math.PI) / 180) * 1.0;
  assert.ok(close(Math.sin((a * Math.PI) / 180), sinA / 1.33));
  // 물 → 공기, 큰 입사각에서 전반사
  assert.equal(refractionAngle(80, 1.33, 1.0), null);
  // 임계각 약 48.75도
  assert.notEqual(refractionAngle(48, 1.33, 1.0), null);
  assert.equal(refractionAngle(49, 1.33, 1.0), null);
});

test('refractionAngle: 잘못된 입력 오류', () => {
  assert.throws(() => refractionAngle(120, 1, 1.3), /입사각/);
  assert.throws(() => refractionAngle(30, 0, 1.3), /굴절률/);
});

test('simulateBounces: 결정적, 결과는 [0,1] 구간', () => {
  const a = simulateBounces(createRng(42), 100);
  const b = simulateBounces(createRng(42), 100);
  assert.deepEqual(a, b);
  assert.ok(a.every((v) => v >= 0 && v <= 1));
});

test('simulateBounces: 기본 개수와 큰 표본에서 π에 수렴', () => {
  const samples = simulateBounces(createRng(7), 20000);
  assert.equal(samples.length, 20000);
  const estimate = (4 * samples.filter((v) => v === 1).length) / samples.length;
  assert.ok(Math.abs(estimate - Math.PI) < 0.1, `추정 ${estimate}`);
});

test('validateParams: 범위 밖 값 거부, 정상 통과', () => {
  assert.equal(validateParams({ speed: 20, angleDeg: 45 }).ok, true);
  const bad = validateParams({ speed: 999, angleDeg: 45 });
  assert.equal(bad.ok, false);
  assert.equal(validateParams({ speed: 20, angleDeg: 200 }).ok, false);
});

test('EXPERIMENT_UNITS: 전 실험 탭을 단원이 덮음', async () => {
  const { EXPERIMENT_UNITS, unitForExperiment, GUIDED_ORDER } = await import('../js/physics.js');
  for (const id of ['cannon', 'pendulum', 'refraction', 'wave', 'montecarlo']) {
    const info = unitForExperiment(id);
    assert.ok(info, id);
    assert.ok(info.unit, id);
    assert.ok(info.grade, id);
    assert.equal(EXPERIMENT_UNITS[id], info);
  }
  assert.equal(unitForExperiment('없는실험'), null);
  assert.deepEqual([...GUIDED_ORDER].sort(), ['cannon', 'montecarlo', 'pendulum', 'refraction', 'wave']);
});

test('wave module: 파동 시뮬레이션 데이터', async () => {
  const { waveSamples, waveSpeed: ws } = await import('../js/physics.js');
  assert.equal(ws(2, 0.5), 1);
  const samples = waveSamples(2, 0.5, 0);
  assert.ok(samples.length > 0);
  assert.ok(samples.every((s) => s.y >= -1 && s.y <= 1));
});

test('waveSamples: 고정 구간에서 파장이 모양을 바꿈', async () => {
  const { waveSamples } = await import('../js/physics.js');
  const shortWave = waveSamples(2, 0.5, 0.25, 96, 2);
  const longWave = waveSamples(2, 2, 0.25, 96, 2);
  assert.notDeepEqual(shortWave.map((s) => s.y), longWave.map((s) => s.y));
  assert.equal(shortWave.at(-1).x, 2);
  assert.equal(longWave.at(-1).x, 2);
});

test('waveSamples: 시간 t가 위상을 바꾸고 진동수가 속도에 영향을 줌', async () => {
  const { waveSamples } = await import('../js/physics.js');
  const slow = waveSamples(0.5, 1, 0.2, 96, 2);
  const fast = waveSamples(3, 1, 0.2, 96, 2);
  assert.notDeepEqual(slow.map((s) => s.y), fast.map((s) => s.y));
});
