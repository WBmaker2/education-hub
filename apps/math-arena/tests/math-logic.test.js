import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../js/shared/rng.js';
import { generateProblem, generateSet, packToProblems, shuffleQuestions } from '../js/math-logic.js';
import { validateQuestionPack } from '../js/shared/pack-schema.js';
import { readFileSync } from 'node:fs';

function evaluate(prompt) {
  const m = prompt.match(/^(\d+) ([+\-×÷]) (\d+) = \?$/);
  assert.ok(m, `형식이 다름: ${prompt}`);
  const a = Number(m[1]); const op = m[2]; const b = Number(m[3]);
  return { a, op, b, value: op === '+' ? a + b : op === '-' ? a - b : op === '×' ? a * b : a / b };
}

for (const level of [1, 2, 3]) {
  test(`level ${level}: 정답이 식과 일치하고 음수가 아님`, () => {
    const rng = createRng(100 + level);
    for (let i = 0; i < 300; i++) {
      const p = generateProblem(rng, level);
      const { value } = evaluate(p.prompt);
      assert.equal(p.answer, value, p.prompt);
      assert.ok(p.answer >= 0, p.prompt);
      assert.ok(p.hint && p.explanation, p.prompt);
      assert.equal(p.level, level);
    }
  });
}

test('level 1: 곱셈은 한 자리×한 자리, 나눗셈 없음', () => {
  const rng = createRng(5);
  for (let i = 0; i < 300; i++) {
    const p = generateProblem(rng, 1);
    const { a, op, b } = evaluate(p.prompt);
    assert.notEqual(op, '÷');
    if (op === '×') assert.ok(a >= 2 && a <= 9 && b >= 2 && b <= 9, p.prompt);
    if (op === '+' || op === '-') assert.ok(a <= 20 && b <= 20, p.prompt);
  }
});

test('level 2: 나눗셈은 정확히 나누어짐', () => {
  const rng = createRng(9);
  let sawDiv = 0;
  for (let i = 0; i < 500; i++) {
    const p = generateProblem(rng, 2);
    const { a, op, b } = evaluate(p.prompt);
    if (op === '÷') { sawDiv++; assert.equal(a % b, 0, p.prompt); }
  }
  assert.ok(sawDiv > 20, '나눗셈이 충분히 나와야 함');
});

test('generateSet: 중복 없음, 개수 정확', () => {
  const rng = createRng(77);
  const set = generateSet(rng, 2, 30);
  assert.equal(set.length, 30);
  assert.equal(new Set(set.map((p) => p.prompt)).size, 30);
});

test('generateSet: 같은 시드는 같은 세트 (재현)', () => {
  const a = generateSet(createRng(3), 1, 10).map((p) => p.prompt);
  const b = generateSet(createRng(3), 1, 10).map((p) => p.prompt);
  assert.deepEqual(a, b);
});

test('잘못된 level은 오류', () => {
  assert.throws(() => generateProblem(createRng(1), 9), /level/);
});

test('packToProblems: 팩 문항을 게임 문항으로 변환, 셔플 결정적', () => {
  const pack = JSON.parse(readFileSync(new URL('../content/packs/multiples.json', import.meta.url), 'utf8'));
  const problems = packToProblems(pack, createRng(5), 10);
  assert.equal(problems.length, 10);
  assert.ok(problems.every((p) => typeof p.answer === 'number' && p.prompt && p.hint && p.explanation));
  const again = packToProblems(pack, createRng(5), 10);
  assert.deepEqual(problems.map((p) => p.id), again.map((p) => p.id));
});

test('shuffleQuestions: 원본 유지, 같은 시드 재현', () => {
  const src = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  const a = shuffleQuestions(createRng(9), src);
  const b = shuffleQuestions(createRng(9), src);
  assert.deepEqual(a.map((x) => x.id), b.map((x) => x.id));
  assert.deepEqual([...a.map((x) => x.id)].sort(), ['a', 'b', 'c', 'd']);
});

test('content/packs/math-basic.json: 스키마 통과 + 24문항, 정답 검산', () => {
  const pack = JSON.parse(readFileSync(new URL('../content/packs/math-basic.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateQuestionPack(pack), { ok: true, errors: [] });
  assert.ok(pack.questions.length >= 24);
  for (const q of pack.questions) {
    const { value } = evaluate(q.prompt);
    assert.equal(q.answer, value, q.prompt);
  }
});

test('content/packs/multiples.json: 24문항, 중복 없음', () => {
  const pack = JSON.parse(readFileSync(new URL('../content/packs/multiples.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateQuestionPack(pack), { ok: true, errors: [] });
  assert.ok(pack.questions.length >= 24);
  assert.equal(new Set(pack.questions.map((q) => q.id)).size, pack.questions.length);
  assert.equal(new Set(pack.questions.map((q) => q.prompt)).size, pack.questions.length);
});

test('wrongTypeCounts/recommendWrongType: 유형별 집계와 추천', async () => {
  const { wrongTypeCounts, recommendWrongType } = await import('../js/math-logic.js');
  const wrongs = [
    { operation: 'add' }, { operation: 'add' }, { operation: 'multiply' }, { operation: 'pack' },
  ];
  assert.deepEqual(wrongTypeCounts(wrongs), { add: 2, multiply: 1, pack: 1 });
  assert.equal(recommendWrongType(wrongs), 'add');
  assert.equal(recommendWrongType([]), null);
});

test('dailySeedFor: 같은 날짜는 같은 시드, 다른 날짜는 다름', async () => {
  const { dailySeedFor } = await import('../js/math-logic.js');
  assert.equal(dailySeedFor('2026-12-10'), dailySeedFor('2026-12-10'));
  assert.notEqual(dailySeedFor('2026-12-10'), dailySeedFor('2026-12-11'));
});

test('UNIT_TRACK: 단원 트랙 순서', async () => {
  const { UNIT_TRACK } = await import('../js/math-logic.js');
  assert.ok(UNIT_TRACK.length >= 3);
  assert.ok(UNIT_TRACK.some((u) => u.id === 'multiples'));
});
