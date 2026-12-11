import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  parseLevel, serializeLevel, validateLevel, solveLevel, applyMoves, createLevel,
  CELL, DIRECTIONS,
} from '../js/puzzle-logic.js';
import {
  validatePuzzlePack, parseGridText, serializeGridText, gridToText,
} from '../js/puzzle-pack.js';

const rows = [
  '#####',
  '#@* #',
  '#   #',
  '#   #',
  '#####',
];

test('createLevel: 기본 빈 방', () => {
  const lv = createLevel(3, 3);
  assert.equal(lv.width, 3);
  assert.equal(lv.height, 3);
  assert.equal(lv.player, null);
  assert.equal(lv.goals.length, 0);
});

test('parseLevel + serializeLevel 왕복', () => {
  const lv = parseLevel('starter', rows);
  assert.equal(lv.width, 5);
  assert.equal(lv.height, 5);
  assert.deepEqual(lv.player, { x: 1, y: 1 });
  assert.equal(lv.boxes.length, 1);
  assert.equal(lv.goals.length, 1);
  const back = serializeLevel(lv);
  assert.deepEqual(back, rows);
});

test('validateLevel: 정상 레벨 통과, 필수 요소 누락 검출', () => {
  assert.deepEqual(validateLevel(parseLevel('starter', rows)), { ok: true, errors: [] });
  const noBox = parseLevel('x', ['#####', '#@  #', '#.  #', '#####']);
  const r = validateLevel(noBox);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('상자')));
  const noPlayer = parseLevel('x', ['#####', '#* .#', '#####']);
  assert.equal(validateLevel(noPlayer).ok, false);
  const noGoal = parseLevel('x', ['#####', '#@$ #', '#####']);
  assert.equal(validateLevel(noGoal).ok, false);
});

test('validateLevel: 상자≠목표 수 검출', () => {
  const lv = parseLevel('x', ['######', '#@** #', '# .  #', '######']);
  const r = validateLevel(lv);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('상자')));
});

test('solveLevel: 풀 수 있는 레벨은 최소 이동을 찾음', () => {
  const lv = parseLevel('starter-movable', [
    '#####',
    '#@  #',
    '# $ #',
    '# . #',
    '#####',
  ]);
  const sol = solveLevel(lv);
  assert.ok(sol, '해법이 있어야 함');
  assert.ok(sol.moves.length >= 1);
  // 해법 적용 시 모든 상자가 목표 위에 있어야 함
  const end = applyMoves(lv, sol.moves);
  const goalText = end.goals.map((g) => `${g.x},${g.y}`).sort();
  const boxText = end.boxes.map((b) => `${b.x},${b.y}`).sort();
  assert.deepEqual(boxText, goalText);
});

test('solveLevel: 벽에 갇힌 상자는 풀 수 없음(null)', () => {
  // 상자가 왼쪽 벽에 붙어 있음: 오른쪽으로만 밀 수 있고 목표(오른쪽 아래)까지는 갈 수 있지만,
  // 왼쪽으로 못 당기므로 아래로 내릴 수 없다. 아래 줄은 목표와 닿아 있지 않다.
  const lv = parseLevel('x', [
    '######',
    '#@   #',
    '#$  .#',
    '######',
  ]);
  // $가 (1,2)에 있고 목표는 (4,2). 오른쪽으로 밀면 (4,2)까지 가므로 풀린다 → 아래 케이스로 교체:
  const stuck = parseLevel('y', [
    '#####',
    '#$ .#',
    '#@  #',
    '#####',
  ]);
  // 상자가 맨 위 줄에 붙어 아래로 못 내려가고, 목표는 오른쪽 줄 → 풀 수 없음
  assert.equal(solveLevel(stuck), null);
  void lv;
});

test('applyMoves: 벽으로는 못 감, 상자를 밀 수 있음', () => {
  const lv = parseLevel('starter', rows);
  // 위쪽 벽으로 이동 시도 → 제자리
  const intoWall = applyMoves(lv, ['U']);
  assert.deepEqual(intoWall.player, { x: 1, y: 1 });
  // 오른쪽으로 한 칸 이동 → 플레이어만 이동
  const right = applyMoves(lv, ['R']);
  assert.deepEqual(right.player, { x: 2, y: 1 });
  // 오른쪽 두 칸 → 상자를 밀어 아래 칸으로? (상자는 (2,1), 오른쪽 빈칸 없음 (3,1)은 공백)
  const push = applyMoves(lv, ['R', 'R']);
  assert.deepEqual(push.boxes, [{ x: 3, y: 1 }]);
});

test('DIRECTIONS: 4방향', () => {
  assert.deepEqual(Object.keys(DIRECTIONS).sort(), ['D', 'L', 'R', 'U']);
});

test('parseLevel: 잘못된 문자 오류', () => {
  assert.throws(() => parseLevel('x', ['#@?#']), /알 수 없는 문자/);
});

test('validatePuzzlePack: 정상 통과 / 끊긴 레벨 검출', () => {
  const pack = { schemaVersion: 1, id: 'p1', title: '팩', levels: [{ id: 'l1', title: '레벨', rows }] };
  assert.deepEqual(validatePuzzlePack(pack), { ok: true, errors: [] });
  const bad = { schemaVersion: 1, id: 'p1', title: '팩', levels: [{ id: 'l1', title: '레벨', rows: ['#####', '#$ .#', '#@  #', '#####'] }] };
  assert.equal(validatePuzzlePack(bad).ok, false);
});

test('gridToText / parseGridText 왕복 + 오류 줄 검출', () => {
  const lv = parseLevel('starter', rows);
  const text = gridToText(lv);
  const { level: back, errors } = parseGridText(text);
  assert.deepEqual(errors, []);
  assert.deepEqual(serializeLevel(back), rows);
  const bad = parseGridText('###\n#@#\n##'); // 너비 불일치
  assert.ok(bad.errors.length > 0);
});

test('content/packs/levels.json: 솔버로 전 레벨 풀 수 있음 + 스키마 통과', () => {
  const dir = new URL('../content/packs/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(files, ['levels.json']);
  const pack = JSON.parse(readFileSync(new URL('levels.json', dir), 'utf8'));
  assert.deepEqual(validatePuzzlePack(pack), { ok: true, errors: [] });
  assert.ok(pack.levels.length >= 12);
  for (const entry of pack.levels) {
    const lv = parseLevel(entry.id, entry.rows);
    const sol = solveLevel(lv);
    assert.ok(sol, `${entry.id} 풀 수 있어야 함`);
    const end = applyMoves(lv, sol.moves);
    assert.equal(end.boxes.length, end.goals.length, entry.id);
  }
});

test('encodeShortCode/decodeShortCode: 짧은 공유 코드 왕복', async () => {
  const { encodeShortCode, decodeShortCode, difficultyLabel } = await import('../js/puzzle-pack.js');
  const lv = parseLevel('starter', rows);
  const code = encodeShortCode(lv);
  assert.ok(code.length < 80);
  const back = decodeShortCode(code);
  assert.deepEqual(serializeLevel(back), rows);
  assert.ok(['쉬움', '보통', '어려움'].includes(difficultyLabel(3)));
  assert.ok(['쉬움', '보통', '어려움'].includes(difficultyLabel(30)));
});

test('explainUnsolvable: 풀 수 없는 이유 설명', async () => {
  const { explainUnsolvable } = await import('../js/puzzle-logic.js');
  const stuck = parseLevel('y', ['#####', '#$ .#', '#@  #', '#####']);
  const reason = explainUnsolvable(stuck);
  assert.ok(reason.includes('풀 수 없습니다'));
  const solvable = parseLevel('starter', rows);
  assert.equal(explainUnsolvable(solvable), '');
});
