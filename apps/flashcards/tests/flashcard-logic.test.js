import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRng } from '../js/shared/rng.js';
import { shuffle, buildMatchTiles, isMatch, buildQuiz, recordReview, dueCards } from '../js/flashcard-logic.js';
import { validateCardPack } from '../js/card-pack.js';

const cards = Array.from({ length: 12 }, (_, i) => ({
  id: `c${i + 1}`, front: `단어${i + 1}`, back: `뜻${i + 1}`, hint: `힌트${i + 1}`,
}));

test('shuffle: 원본 유지, 같은 시드 재현, 모든 원소 포함', () => {
  const src = [1, 2, 3, 4, 5, 6, 7, 8];
  const a = shuffle(createRng(42), src);
  const b = shuffle(createRng(42), src);
  assert.deepEqual(a, b);
  assert.deepEqual([...a].sort((x, y) => x - y), src);
  assert.deepEqual(src, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('recordReview/dueCards: 간격 반복 큐', () => {
  const today = '2026-12-10';
  let state = {};
  state = recordReview(state, 'c1', false, today);
  assert.equal(state.c1.step, 0);
  assert.equal(state.c1.due, '2026-12-11'); // 틀리면 내일 다시
  state = recordReview(state, 'c1', false, '2026-12-11');
  assert.equal(state.c1.due, '2026-12-12');
  // 맞히면 단계가 올라가고 간격이 벌어짐
  state = recordReview(state, 'c1', true, '2026-12-12');
  assert.equal(state.c1.step, 1);
  assert.equal(state.c1.due, '2026-12-13');
  state = recordReview(state, 'c1', true, '2026-12-13');
  assert.equal(state.c1.step, 2);
  assert.equal(state.c1.due, '2026-12-16');

  const dueToday = dueCards(cards, state, '2026-12-16').map((c) => c.id);
  assert.ok(dueToday.includes('c1'));
  const notYet = dueCards(cards, state, '2026-12-15').map((c) => c.id);
  assert.ok(!notYet.includes('c1'));
  // 기록이 없는 카드는 새 카드로 취급해 복습 대상에 포함
  assert.ok(dueCards(cards, {}, '2026-12-10').length === cards.length);
});

test('buildMatchTiles: 쌍 개수×2 타일, 카드마다 word/meaning 한 쌍', () => {
  const tiles = buildMatchTiles(createRng(7), cards, 6);
  assert.equal(tiles.length, 12);
  const byCard = new Map();
  for (const t of tiles) {
    if (!byCard.has(t.cardId)) byCard.set(t.cardId, []);
    byCard.get(t.cardId).push(t.kind);
  }
  assert.equal(byCard.size, 6);
  for (const kinds of byCard.values()) assert.deepEqual([...kinds].sort(), ['meaning', 'word']);
  const word = tiles.find((t) => t.kind === 'word');
  assert.equal(word.text, cards.find((c) => c.id === word.cardId).front);
  const meaning = tiles.find((t) => t.kind === 'meaning' && t.cardId === word.cardId);
  assert.equal(meaning.text, cards.find((c) => c.id === word.cardId).back);
});

test('isMatch: 같은 카드 다른 타일만 짝, 자기 자신은 아님', () => {
  const tiles = buildMatchTiles(createRng(3), cards, 4);
  const w = tiles.find((t) => t.kind === 'word');
  const m = tiles.find((t) => t.cardId === w.cardId && t.kind === 'meaning');
  const other = tiles.find((t) => t.cardId !== w.cardId);
  assert.equal(isMatch(w, m), true);
  assert.equal(isMatch(w, w), false);
  assert.equal(isMatch(w, other), false);
});

test('buildQuiz: 정답 포함 4지선다, 보기 중복 없음, 개수 정확', () => {
  const quiz = buildQuiz(createRng(11), cards, 10);
  assert.equal(quiz.length, 10);
  for (const q of quiz) {
    assert.equal(q.choices.length, 4);
    assert.equal(new Set(q.choices).size, 4);
    assert.ok(q.choices.includes(q.answer));
    const card = cards.find((c) => c.id === q.cardId);
    assert.equal(q.prompt, card.front);
    assert.equal(q.answer, card.back);
  }
});

test('validateCardPack: 정상 팩 통과', () => {
  const pack = { schemaVersion: 1, id: 'd1', title: '덱', subject: '국어', cards };
  assert.deepEqual(validateCardPack(pack), { ok: true, errors: [] });
});

test('validateCardPack: 필수 필드 누락·schemaVersion·answer 대체 필드 검출', () => {
  const bad = {
    schemaVersion: 2, id: 'd1', title: '덱',
    cards: [{ id: 'c1', front: '단어' }, { id: 'c1', front: '단어', back: '뜻', hint: '힌트' }],
  };
  const r = validateCardPack(bad);
  assert.equal(r.ok, false);
  assert.ok(r.errors.length >= 3);
});

test('validateCardPack: 중복 front 검출 (매칭 모호성 방지)', () => {
  const pack = {
    schemaVersion: 1, id: 'd1', title: '덱',
    cards: [
      { id: 'c1', front: '같은단어', back: '뜻1', hint: '힌트' },
      { id: 'c2', front: '같은단어', back: '뜻2', hint: '힌트' },
    ],
  };
  assert.equal(validateCardPack(pack).ok, false);
});

test('content/packs 전 팩: 스키마 통과 + 문항 수 + 중복 없음', () => {
  const dir = new URL('../content/packs/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(files, ['english-basic.json', 'idioms.json', 'korean-grade45-vocab.json', 'korean-vocab.json', 'school-english.json']);
  for (const f of files) {
    const pack = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    const r = validateCardPack(pack);
    assert.deepEqual(r, { ok: true, errors: [] }, `${f}: ${r.errors.join(', ')}`);
    assert.ok(pack.cards.length >= 12, `${f} 카드 ${pack.cards.length}장 부족`);
    assert.equal(new Set(pack.cards.map((c) => c.front)).size, pack.cards.length, f);
    assert.equal(new Set(pack.cards.map((c) => c.back)).size, pack.cards.length, f);
  }
});

test('팩 내용: 영어 팩은 앞면 영단어/뒷면 한글뜻, 사자성어는 한자 포함', () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../content/packs/${f}`, import.meta.url), 'utf8'));
  const eng = read('english-basic.json');
  for (const c of eng.cards) assert.match(c.front, /^[a-z ]+$/i);
  assert.match(eng.cards[0].back, /[가-힣]/);
  const idiom = read('idioms.json');
  assert.equal(idiom.cards.filter((c) => /[一-鿿]/.test(c.back) && c.back.includes('·')).length, idiom.cards.length);
});

test('korean-grade45-vocab 덱: 학년·단원 태그와 24장', () => {
  const pack = JSON.parse(readFileSync(new URL('../content/packs/korean-grade45-vocab.json', import.meta.url), 'utf8'));
  assert.equal(pack.grade, '초등 4~5');
  assert.ok(pack.unit);
  assert.equal(pack.cards.length, 24);
  for (const c of pack.cards) assert.ok(c.example, c.id);
});

test('emojiHintFor: 앞면 단어의 이모지 힌트', async () => {
  const { emojiHintFor } = await import('../js/flashcard-logic.js');
  assert.ok(emojiHintFor('apple').length > 0);
  assert.equal(emojiHintFor('없는단어xyz'), '');
});

test('speechLangFor: 영어/한국어 언어 감지', async () => {
  const { speechLangFor } = await import('../js/flashcard-logic.js');
  assert.equal(speechLangFor('apple'), 'en-US');
  assert.equal(speechLangFor('사과'), 'ko-KR');
});

test('filterKnownOnly/deckGoalProgress: 아는 카드 필터와 목표 진행률', async () => {
  const { filterKnownOnly, deckGoalProgress } = await import('../js/flashcard-logic.js');
  const known = new Set(['c1', 'c3']);
  assert.deepEqual(filterKnownOnly(cards, known).map((c) => c.id), ['c1', 'c3']);
  assert.deepEqual(filterKnownOnly(cards, known, true).map((c) => c.id), ['c1', 'c3']);
  assert.equal(filterKnownOnly(cards, known, false).length, cards.length);
  assert.equal(deckGoalProgress(cards, known, 6), 33);
  assert.equal(deckGoalProgress(cards, known, 0), 0);
});
