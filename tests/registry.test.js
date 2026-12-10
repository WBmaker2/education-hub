import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateGames, filterGames, searchGames, curatedStarters } from '../js/registry.js';

const games = [
  { id: 'math-arena', title: '수학 아레나 배틀', phase: 1, status: 'live',
    url: 'https://wbmaker2.github.io/math-arena/', subjects: ['수학'],
    grades: ['초등 3~6'], type: '퀴즈', summary: '제한 시간 안에 문제를 풀며 콤보를 쌓는 배틀 게임' },
  { id: 'flashcards', title: '어휘·독해 플래시카드', phase: 1, status: 'live',
    url: 'https://wbmaker2.github.io/flashcards/', subjects: ['국어', '영어'], grades: ['초등 3~6'], type: '퀴즈', summary: '카드 뒤집기 게임' },
];

test('정상 등록부는 검증 통과', () => {
  assert.deepEqual(validateGames({ games }), { ok: true, errors: [] });
});
test('live인데 url 없으면 오류', () => {
  const bad = [{ ...games[0], url: null }];
  assert.equal(validateGames({ games: bad }).ok, false);
});
test('planned는 url 없어도 통과', () => {
  assert.equal(validateGames({ games: [games[1]] }).ok, true);
});
test('없는 status는 오류', () => {
  const bad = [{ ...games[1], status: 'done' }];
  assert.equal(validateGames({ games: bad }).ok, false);
});
test('중복 id는 오류', () => {
  assert.equal(validateGames({ games: [games[0], games[0]] }).ok, false);
});
test('games 배열이 없으면 오류', () => {
  assert.equal(validateGames({}).ok, false);
});
test('과목 필터: 수학만 남음', () => {
  assert.deepEqual(filterGames(games, { subject: '수학' }).map((g) => g.id), ['math-arena']);
});
test('학년 필터', () => {
  assert.equal(filterGames(games, { grade: '초등 3~6' }).length, 2);
  assert.equal(filterGames(games, { grade: '중등' }).length, 0);
});
test('유형 필터', () => {
  assert.deepEqual(filterGames(games, { type: '퀴즈' }).length, 2);
  assert.equal(filterGames(games, { type: '제작' }).length, 0);
});
test('필터 없음이면 전체', () => {
  assert.equal(filterGames(games, {}).length, 2);
  assert.equal(filterGames(games, { subject: '전체' }).length, 2);
});

test('searchGames: 제목·설명·태그 검색', () => {
  assert.deepEqual(searchGames(games, '아레나').map((g) => g.id), ['math-arena']);
  assert.deepEqual(searchGames(games, '수학').map((g) => g.id), ['math-arena']);
  assert.equal(searchGames(games, '').length, 2);
  assert.equal(searchGames(games, '없는검색어').length, 0);
});

test('curatedStarters: 처음 시작하기 좋은 게임 골라내기', () => {
  const starters = curatedStarters(games);
  assert.ok(starters.length >= 1);
  assert.ok(starters.every((g) => g.live));
});

test('learningPathForGrade: 학년별 추천 순서', async () => {
  const { learningPathForGrade } = await import('../js/registry.js');
  const path = learningPathForGrade(games, '초등 3~6');
  assert.ok(path.length >= 1);
  assert.ok(path.every((g) => g.grades.includes('초등 3~6')));
});

test('continueGame: 최근 플레이 게임 찾기', async () => {
  const { continueGame } = await import('../js/registry.js');
  const meta = { 'math-arena': { percent: 40, at: '2026-12-09' }, flashcards: { percent: 20, at: '2026-12-10' } };
  assert.equal(continueGame(games, meta)?.id, 'flashcards');
  assert.equal(continueGame(games, {}), null);
});
