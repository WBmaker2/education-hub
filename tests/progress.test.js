import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProgressParam, parseWeakParam, mergeProgress, loadHubProgress, saveHubProgress, mergeProgressWithMeta, sortByRecent, progressLabel, dashboardSummary, reviewRecommendations, teacherSummaryText } from '../js/hub-progress.js';

test('parseProgressParam: 정상/오류', () => {
  assert.deepEqual(parseProgressParam('?progress=math-arena:100'), { id: 'math-arena', percent: 100 });
  assert.equal(parseProgressParam('?progress=math-arena:150'), null);
  assert.equal(parseProgressParam(''), null);
});

test('mergeProgress: 더 높은 진행률만 반영', () => {
  const saved = { 'math-arena': 40 };
  assert.deepEqual(mergeProgress(saved, { id: 'math-arena', percent: 70 }), { 'math-arena': 70 });
  assert.deepEqual(mergeProgress(saved, { id: 'math-arena', percent: 20 }), saved);
  assert.deepEqual(mergeProgress(saved, { id: 'flashcards', percent: 100 }), { 'math-arena': 40, flashcards: 100 });
  assert.deepEqual(mergeProgress(saved, null), saved);
});

test('mergeProgressWithMeta: 날짜와 플레이 횟수 기록', () => {
  const saved = { meta: { 'math-arena': { percent: 40, at: '2026-12-01', plays: 1 } } };
  const out = mergeProgressWithMeta(saved, { id: 'math-arena', percent: 70 }, '2026-12-10');
  assert.deepEqual(out.meta['math-arena'], { percent: 70, at: '2026-12-10', plays: 2 });
  // 같은 진행률로 다시 보고해도 날짜와 횟수는 갱신, 진행률은 유지
  const out2 = mergeProgressWithMeta(out, { id: 'math-arena', percent: 10 }, '2026-12-11');
  assert.equal(out2.meta['math-arena'].at, '2026-12-11');
  assert.equal(out2.meta['math-arena'].percent, 70);
  assert.equal(out2.meta['math-arena'].plays, 3);
});

test('dashboardSummary: 시작/완료 집계', () => {
  const saved = {
    meta: {
      a: { percent: 100, at: '2026-12-01', plays: 2 },
      b: { percent: 40, at: '2026-12-02', plays: 1 },
    },
  };
  assert.deepEqual(dashboardSummary(saved, 10), { started: 2, completed: 1, total: 10 });
});

test('sortByRecent: 최근 플레이한 게임을 앞으로', () => {
  const games = [
    { id: 'a' }, { id: 'b' }, { id: 'c' },
  ];
  const meta = { b: { percent: 50, at: '2026-12-09' }, a: { percent: 10, at: '2026-12-01' } };
  assert.deepEqual(sortByRecent(games, meta).map((g) => g.id), ['b', 'a', 'c']);
});

test('progressLabel: 상태 문구', () => {
  assert.equal(progressLabel(0), '');
  assert.equal(progressLabel(40), '진행률 40%');
  assert.equal(progressLabel(100), '완료했어요!');
});

test('parseWeakParam: 약점 태그 파싱과 검증', () => {
  assert.deepEqual(parseWeakParam('?weak=math-arena:mul'), { id: 'math-arena', tag: 'mul' });
  assert.deepEqual(parseWeakParam('?weak=flashcards:korean-vocab'), { id: 'flashcards', tag: 'korean-vocab' });
  assert.equal(parseWeakParam('?weak=math-arena:has space'), null);
  assert.equal(parseWeakParam('?weak=math-arena:'), null);
  assert.equal(parseWeakParam('?weak=math-arena:' + 'a'.repeat(25)), null);
  assert.equal(parseWeakParam(''), null);
});

test('mergeProgressWithMeta: weak 저장과 유지', () => {
  const out = mergeProgressWithMeta({}, { id: 'math-arena', percent: 60, weak: 'mul' }, '2026-12-11');
  assert.equal(out.meta['math-arena'].weak, 'mul');
  const out2 = mergeProgressWithMeta(out, { id: 'math-arena', percent: 80 }, '2026-12-12');
  assert.equal(out2.meta['math-arena'].weak, 'mul');
  const bad = mergeProgressWithMeta(out, { id: 'math-arena', percent: 90, weak: 'bad tag!' }, '2026-12-13');
  assert.equal(bad.meta['math-arena'].weak, 'mul');
});

test('reviewRecommendations: 약점 있는 게임만 최근 순', () => {
  const games = [{ id: 'math-arena', title: '수학 아레나' }, { id: 'flashcards', title: '플래시카드' }, { id: 'puzzle-maker', title: '퍼즐' }];
  const meta = {
    flashcards: { percent: 50, at: '2026-12-10', weak: 'idioms' },
    'math-arena': { percent: 70, at: '2026-12-11', weak: 'mul' },
    'puzzle-maker': { percent: 30, at: '2026-12-12' },
  };
  assert.deepEqual(reviewRecommendations(games, meta), [
    { id: 'math-arena', title: '수학 아레나', weak: 'mul', at: '2026-12-11' },
    { id: 'flashcards', title: '플래시카드', weak: 'idioms', at: '2026-12-10' },
  ]);
});

test('teacherSummaryText: 복사 가능한 요약 문구', () => {
  const games = [{ id: 'math-arena', title: '수학 아레나 배틀' }, { id: 'flashcards', title: '플래시카드' }];
  const saved = { meta: { 'math-arena': { percent: 100, at: '2026-12-11', plays: 2, weak: 'mul' } } };
  const text = teacherSummaryText(games, saved, '별명1');
  assert.match(text, /프로필: 별명1/);
  assert.match(text, /플레이한 게임: 1\/2 \(완료 1\)/);
  assert.match(text, /수학 아레나 배틀: 진행률 100%, 마지막 플레이 2026-12-11, 약한 유형: mul/);
});

test('load/save 왕복, 저장 실패 무시', () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
  };
  saveHubProgress(storage, { 'math-arena': 100 });
  assert.deepEqual(loadHubProgress(storage), { 'math-arena': 100 });
  const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
  assert.deepEqual(loadHubProgress(broken), {});
  saveHubProgress(broken, { a: 1 }); // throw 없음
});
