import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRng } from '../js/shared/rng.js';
import { parseImportedLines, buildWorksheet, makeChoices, filterWrongOnly, serializePack, parsePackJson } from '../js/worksheet-logic.js';
import { validateWorksheetPack } from '../js/worksheet-pack.js';

const qs = [
  { id: 'q1', prompt: '2 + 3 = ?', answer: '5', hint: '', explanation: '합은 5' },
  { id: 'q2', prompt: '사과의 영어 단어는?', answer: 'apple', hint: '', explanation: 'apple은 사과' },
  { id: 'q3', prompt: '7 × 8 = ?', answer: '56', hint: '', explanation: '7×8=56' },
  { id: 'q4', prompt: '10 - 4 = ?', answer: '6', hint: '', explanation: '차는 6' },
];

test('filterWrongOnly: 틀린 문제 id만 남김', () => {
  const out = filterWrongOnly(qs, new Set(['q2', 'q4']));
  assert.deepEqual(out.map((q) => q.id), ['q2', 'q4']);
  assert.deepEqual(filterWrongOnly(qs, new Set()), qs);
});

test('serializePack/parsePackJson 왕복', () => {
  const pack = { schemaVersion: 1, id: 'p1', title: '팩', subject: '수학', questions: qs };
  const text = serializePack(pack);
  const back = parsePackJson(text);
  assert.equal(back.ok, true);
  assert.equal(back.pack.questions.length, 4);
  const bad = parsePackJson('{"schemaVersion": 9}');
  assert.equal(bad.ok, false);
});

test('parseImportedLines: 정상 줄 파싱, 빈 줄 무시', () => {
  const r = parseImportedLines('2 + 3 = ? | 5\n\n7 × 8 = ? | 56 | 곱셈표\n');
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions.length, 2);
  assert.equal(r.questions[0].answer, '5');
  assert.equal(r.questions[1].explanation, '곱셈표');
});

test('parseImportedLines: 구분자 없는 줄은 오류로 수집', () => {
  const r = parseImportedLines('구분자 없음 줄\n2 + 3 = ? | 5');
  assert.equal(r.questions.length, 1);
  assert.equal(r.errors.length, 1);
  assert.equal(r.errors[0].line, 1);
});

test('parseImportedLines: 빈 문제/빈 정답 오류', () => {
  const r = parseImportedLines(' | 5\n질문 | \n');
  assert.equal(r.questions.length, 0);
  assert.equal(r.errors.length, 2);
});

test('parseImportedLines: 중복 prompt는 오류', () => {
  const r = parseImportedLines('2 + 3 = ? | 5\n2 + 3 = ? | 6');
  assert.equal(r.questions.length, 1);
  assert.equal(r.errors.length, 1);
});

test('makeChoices 숫자: 정답 포함 4개, 중복 없음, 음수 없음', () => {
  const c = makeChoices(createRng(5), '42', qs.map((q) => q.answer));
  assert.equal(c.length, 4);
  assert.equal(new Set(c).size, 4);
  assert.ok(c.includes('42'));
  assert.ok(c.every((v) => Number(v) >= 0));
});

test('makeChoices 문자열: 다른 정답에서 오답을 골라 중복 없음', () => {
  const c = makeChoices(createRng(5), 'apple', qs.map((q) => q.answer));
  assert.equal(new Set(c).size, 4);
  assert.ok(c.includes('apple'));
});

test('buildWorksheet 단답형: choices 없음, 순서 유지, 번호 부여', () => {
  const w = buildWorksheet(createRng(1), qs, { type: 'short', shuffleOrder: false });
  assert.equal(w.length, 4);
  assert.deepEqual(w.map((x) => x.number), [1, 2, 3, 4]);
  assert.ok(w.every((x) => x.type === 'short' && !x.choices));
});

test('buildWorksheet 4지선다: 전 문항 choices 4개 정답 포함', () => {
  const w = buildWorksheet(createRng(2), qs, { type: 'choice', shuffleOrder: false });
  for (const item of w) {
    assert.equal(item.type, 'choice');
    assert.equal(item.choices.length, 4);
    assert.ok(item.choices.includes(item.answer));
  }
});

test('buildWorksheet 섞어서: 단답과 선지가 섞임', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({
    id: `m${i}`, prompt: `문제 ${i}`, answer: `${i + 2}`, hint: '', explanation: '',
  }));
  const w = buildWorksheet(createRng(9), many, { type: 'mixed', shuffleOrder: false });
  assert.ok(w.some((x) => x.type === 'short'));
  assert.ok(w.some((x) => x.type === 'choice'));
});

test('buildWorksheet 순서 섞기: 같은 시드는 같은 순서, 원소 유지', () => {
  const a = buildWorksheet(createRng(3), qs, { type: 'short', shuffleOrder: true });
  const b = buildWorksheet(createRng(3), qs, { type: 'short', shuffleOrder: true });
  assert.deepEqual(a.map((x) => x.id), b.map((x) => x.id));
  assert.deepEqual([...a.map((x) => x.id)].sort(), qs.map((q) => q.id).sort());
});

test('validateWorksheetPack: 정상 통과 / 필수 누락 실패', () => {
  const pack = { schemaVersion: 1, id: 'p1', title: '팩', subject: '수학', questions: qs };
  assert.deepEqual(validateWorksheetPack(pack), { ok: true, errors: [] });
  assert.equal(validateWorksheetPack({ ...pack, questions: [{ id: 'x' }] }).ok, false);
  assert.equal(validateWorksheetPack({ ...pack, schemaVersion: 9 }).ok, false);
});

test('content/packs 전 팩 스키마 통과 + 12문항 이상', () => {
  const dir = new URL('../content/packs/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(files, ['korean-words.json', 'math-grade4.json', 'math-grade5.json', 'math-grade6.json', 'science-light-sound.json']);
  for (const f of files) {
    const pack = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    assert.deepEqual(validateWorksheetPack(pack), { ok: true, errors: [] }, f);
    assert.ok(pack.questions.length >= 12, f);
  }
});

test('수학 팩 정답 재계산 (정수·소수 식)', () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../content/packs/${f}`, import.meta.url), 'utf8'));
  for (const f of ['math-grade4.json', 'math-grade5.json']) {
    for (const q of read(f).questions) {
      const m = q.prompt.match(/^([\d.]+) ([+\-×÷]) ([\d.]+) = \?$/);
      assert.ok(m, `${f}: ${q.prompt}`);
      const a = Number(m[1]); const b = Number(m[3]);
      const v = m[2] === '+' ? a + b : m[2] === '-' ? a - b : m[2] === '×' ? a * b : a / b;
      assert.ok(Math.abs(v - Number(q.answer)) < 1e-9, `${q.prompt} = ${q.answer}`);
    }
  }
});

test('새 팩 math-grade6/science-light-sound: 학년·단원 태그와 정답 존재', () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../content/packs/${f}`, import.meta.url), 'utf8'));
  const g6 = read('math-grade6.json');
  assert.equal(g6.grade, '초등 6');
  assert.ok(g6.unit);
  assert.equal(g6.questions.length, 12);
  for (const q of g6.questions) assert.ok(Number.isFinite(Number(q.answer)), q.id);
  const sci = read('science-light-sound.json');
  assert.equal(sci.grade, '초등 4');
  assert.ok(sci.unit);
  assert.equal(sci.questions.length, 12);
  for (const q of sci.questions) assert.ok(String(q.answer).trim().length > 0, q.id);
  assert.equal(new Set(sci.questions.map((q) => q.prompt)).size, 12);
});

test('sortQuestions: 난이도 힌트 길이 기준 정렬과 이동', async () => {
  const { sortQuestions, moveQuestion } = await import('../js/worksheet-logic.js');
  const sorted = sortQuestions(qs, 'easy-first');
  assert.equal(sorted.length, 4);
  const moved = moveQuestion(qs, 0, 2);
  assert.equal(moved[0].id, 'q2');
  assert.equal(moved[2].id, 'q1');
});

test('estimatePages: 문항 수로 페이지 수 추정', async () => {
  const { estimatePages } = await import('../js/worksheet-logic.js');
  assert.ok(estimatePages(4) >= 1);
  assert.ok(estimatePages(40) > estimatePages(4));
});

test('normalizePackForSharing: 공통 공유 형식으로 변환', async () => {
  const { normalizePackForSharing } = await import('../js/worksheet-logic.js');
  const shared = normalizePackForSharing({ schemaVersion: 1, id: 'x', title: 'T', subject: '수학', questions: qs });
  assert.equal(shared.schemaVersion, 1);
  assert.equal(shared.source, 'worksheet-studio');
  assert.equal(shared.questions.length, qs.length);
  assert.ok(shared.questions.every((q) => q.id && q.answer !== undefined));
});
