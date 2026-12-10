import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProgressParam } from '../js/progress.js';

test('parseProgressParam: 정상 파싱', () => {
  assert.deepEqual(parseProgressParam('?progress=math-arena:100'), { id: 'math-arena', percent: 100 });
  assert.deepEqual(parseProgressParam('?a=1&progress=flashcards:40'), { id: 'flashcards', percent: 40 });
});

test('parseProgressParam: 없거나 잘못되면 null', () => {
  assert.equal(parseProgressParam(''), null);
  assert.equal(parseProgressParam('?progress='), null);
  assert.equal(parseProgressParam('?progress=math-arena'), null);
  assert.equal(parseProgressParam('?progress=math-arena:abc'), null);
  assert.equal(parseProgressParam('?progress=math-arena:150'), null);
  assert.equal(parseProgressParam('?progress=math-arena:-1'), null);
  assert.equal(parseProgressParam('?progress=Bad_Id:50'), null);
});

test('parseProgressParam: 소수는 반올림', () => {
  assert.equal(parseProgressParam('?progress=math-arena:66.6').percent, 67);
});
