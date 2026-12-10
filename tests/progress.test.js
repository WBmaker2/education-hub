import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProgressParam, mergeProgress, loadHubProgress, saveHubProgress } from '../js/progress.js';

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
