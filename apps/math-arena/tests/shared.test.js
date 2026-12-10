import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, randInt } from '../js/shared/rng.js';
import { scoreAnswer } from '../js/shared/scoring.js';
import { createStorage } from '../js/shared/storage.js';
import { validateQuestionPack } from '../js/shared/pack-schema.js';

test('rng: 같은 시드는 같은 수열, 값은 [0,1)', () => {
  const a = createRng(42); const b = createRng(42);
  for (let i = 0; i < 20; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
});
test('rng: 다른 시드는 다른 수열', () => {
  assert.notEqual(createRng(1)(), createRng(2)());
});
test('randInt: 경계 포함 범위 안', () => {
  const rng = createRng(7);
  for (let i = 0; i < 500; i++) {
    const v = randInt(rng, 3, 5);
    assert.ok(v >= 3 && v <= 5 && Number.isInteger(v));
  }
});

test('scoring: 정답 기본 100 + 콤보 보너스, 콤보 증가', () => {
  const r = scoreAnswer({ correct: true, combo: 0, timeLeftSec: 0, totalSec: 60 });
  assert.deepEqual(r, { points: 100, combo: 1 });
});
test('scoring: 콤보 보너스는 최대 10에서 멈춤', () => {
  const at10 = scoreAnswer({ correct: true, combo: 10, timeLeftSec: 0, totalSec: 60 });
  const at15 = scoreAnswer({ correct: true, combo: 15, timeLeftSec: 0, totalSec: 60 });
  assert.equal(at10.points, 200);
  assert.equal(at15.points, 200);
  assert.equal(at15.combo, 16);
});
test('scoring: 시간 보너스 최대 50, 남으면 클램프', () => {
  const full = scoreAnswer({ correct: true, combo: 0, timeLeftSec: 60, totalSec: 60 });
  const over = scoreAnswer({ correct: true, combo: 0, timeLeftSec: 999, totalSec: 60 });
  assert.equal(full.points, 150);
  assert.equal(over.points, 150);
});
test('scoring: 오답이면 0점, 콤보 초기화', () => {
  assert.deepEqual(
    scoreAnswer({ correct: false, combo: 7, timeLeftSec: 30, totalSec: 60 }),
    { points: 0, combo: 0 });
});

test('storage: 정상 backend는 값을 유지하고 persistent', () => {
  const map = new Map();
  const backend = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
  };
  const s = createStorage(backend);
  s.set('k', { a: 1 });
  assert.deepEqual(s.get('k', null), { a: 1 });
  assert.equal(s.isPersistent, true);
  assert.deepEqual(s.get('없는키', '기본값'), '기본값');
});
test('storage: backend가 throw하면 메모리로 폴백', () => {
  const backend = {
    getItem: () => { throw new Error('막힘'); },
    setItem: () => { throw new Error('막힘'); },
  };
  const s = createStorage(backend);
  s.set('k', [1, 2]);
  assert.deepEqual(s.get('k', null), [1, 2]);
  assert.equal(s.isPersistent, false);
});

const goodPack = {
  schemaVersion: 1, id: 'math-basic', title: '기초 연산',
  questions: [
    { id: 'q1', prompt: '2 + 3 = ?', answer: 5, hint: '다섯까지 세어 보세요', explanation: '2에 3을 더하면 5입니다.' },
  ],
};
test('pack: 정상 팩 통과', () => {
  assert.deepEqual(validateQuestionPack(goodPack), { ok: true, errors: [] });
});
test('pack: schemaVersion 다르면 실패', () => {
  assert.equal(validateQuestionPack({ ...goodPack, schemaVersion: 2 }).ok, false);
});
test('pack: 필수 필드 누락 검출', () => {
  const bad = { ...goodPack, questions: [{ id: 'q1', prompt: '?' }] };
  const r = validateQuestionPack(bad);
  assert.equal(r.ok, false);
  assert.ok(r.errors.length >= 3);
});
test('pack: answer가 숫자가 아니면 실패', () => {
  const bad = { ...goodPack, questions: [{ ...goodPack.questions[0], answer: '5' }] };
  assert.equal(validateQuestionPack(bad).ok, false);
});
test('pack: 중복 문항 id 검출', () => {
  const bad = { ...goodPack, questions: [goodPack.questions[0], goodPack.questions[0]] };
  assert.equal(validateQuestionPack(bad).ok, false);
});
