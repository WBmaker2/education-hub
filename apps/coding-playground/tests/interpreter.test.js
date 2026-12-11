import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  runProgram, validateMission, validateMissionsPack, MAX_STEPS, DIRECTION_NAMES,
} from '../js/interpreter.js';

const openMap = {
  width: 5, height: 4,
  start: { x: 0, y: 0, dir: 'E' },
  goal: { x: 3, y: 0 },
  stars: [{ x: 1, y: 0 }, { x: 2, y: 0 }],
  walls: [],
};

test('runProgram: 앞으로 이동으로 별 수집 후 목표 도달', () => {
  const r = runProgram(openMap, ['forward', 'forward', 'forward']);
  assert.equal(r.success, true);
  assert.equal(r.starsCollected, 2);
  assert.equal(r.final.x, 3);
  assert.equal(r.final.y, 0);
});

test('runProgram: 회전·방향 이름', () => {
  const r = runProgram(openMap, ['turnRight', 'forward']);
  assert.equal(r.final.dir, 'S');
  assert.deepEqual(r.final, { x: 0, y: 1, dir: 'S' });
  assert.equal(DIRECTION_NAMES[r.final.dir], '남쪽');
});

test('runProgram: 벽으로 이동하면 멈춤', () => {
  const map = { ...openMap, walls: [{ x: 1, y: 0 }] };
  const r = runProgram(map, ['forward', 'forward']);
  assert.equal(r.final.x, 0);
  assert.equal(r.steps, 0);
});

test('runProgram: 반복 블록 실행과 중첩', () => {
  const r = runProgram(openMap, [{ repeat: 3, blocks: ['forward'] }]);
  assert.equal(r.success, true);
  assert.equal(r.steps, 3);
  const nested = runProgram(openMap, [{ repeat: 2, blocks: [{ repeat: 2, blocks: ['forward'] }] }]);
  // (0,0)에서 동쪽 4칸 → (4,0) 벽 없음, 맵 너비 5라 x=4 가능, 목표는 못 지남(3에서 통과)
  assert.equal(nested.final.x, 4);
});

test('runProgram: 조건 블록 - 앞이 비었을 때만 전진', () => {
  const map = {
    width: 4, height: 2,
    start: { x: 0, y: 0, dir: 'E' },
    goal: { x: 2, y: 0 },
    stars: [],
    walls: [{ x: 3, y: 0 }],
  };
  const r = runProgram(map, [{ ifFrontClear: { blocks: ['forward'] } }, { ifFrontClear: { blocks: ['forward'] } }]);
  assert.equal(r.success, true);
  assert.equal(r.final.x, 2);
});

test('runProgram: ifFrontClear가 벽 앞에서는 아무것도 안 함', () => {
  const map = { ...openMap, walls: [{ x: 1, y: 0 }] };
  const r = runProgram(map, [{ ifFrontClear: { blocks: ['forward'] } }]);
  assert.equal(r.final.x, 0);
  assert.equal(r.steps, 0);
});

test('runProgram: 미로 끝까지 못 가면 실패 + 안전 상한', () => {
  const r = runProgram(openMap, [{ repeat: 99, blocks: ['turnRight', 'turnLeft'] }]);
  assert.ok(r.steps <= MAX_STEPS * 2);
  assert.equal(r.success, false);
});

test('runProgram: 잘못된 블록은 오류', () => {
  assert.throws(() => runProgram(openMap, ['jump']), /알 수 없는 블록/);
  assert.throws(() => runProgram(openMap, [{ repeat: 0, blocks: ['forward'] }]), /repeat/);
});

test('validateMission: 정상 미션 통과, 범위 밖 별 검출', () => {
  const mission = {
    id: 'm1', title: '첫 미션', goalText: '별을 모아 도착', map: openMap,
    hints: ['힌트1', '힌트2'],
    solution: ['forward', 'forward', 'forward'],
  };
  assert.deepEqual(validateMission(mission), { ok: true, errors: [] });
  const bad = { ...mission, map: { ...openMap, stars: [{ x: 9, y: 9 }] } };
  assert.equal(validateMission(bad).ok, false);
});

test('validateMissionsPack: 팩 전체 검증', () => {
  const pack = {
    schemaVersion: 1, id: 'p1', title: '팩',
    missions: [{
      id: 'm1', title: 't', goalText: 'g', map: openMap,
      hints: ['힌트1', '힌트2'], solution: ['forward', 'forward', 'forward'],
    }],
  };
  assert.deepEqual(validateMissionsPack(pack), { ok: true, errors: [] });
  assert.equal(validateMissionsPack({ ...pack, schemaVersion: 2 }).ok, false);
});

test('content/packs/missions.json: 스키마 통과 + 예시 해법으로 풀 수 있음', () => {
  const dir = new URL('../content/packs/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(files, ['missions.json']);
  const pack = JSON.parse(readFileSync(new URL('missions.json', dir), 'utf8'));
  assert.deepEqual(validateMissionsPack(pack), { ok: true, errors: [] });
  assert.equal(pack.missions.length, 8);
  const hasRepeat = (sol) => sol.some((b) => b && typeof b === 'object' && 'repeat' in b);
  const hasCondition = (sol) => sol.some((b) => b && typeof b === 'object' && 'ifFrontClear' in b);
  assert.ok(pack.missions.filter((m) => hasRepeat(m.solution)).length >= 2, '반복 미션 2종 이상');
  assert.ok(pack.missions.filter((m) => hasCondition(m.solution)).length >= 2, '조건 미션 2종 이상');
  assert.ok(pack.missions.filter((m) => !hasRepeat(m.solution) && !hasCondition(m.solution)).length >= 2, '순서 미션 2종 이상');
  for (const mission of pack.missions) {
    assert.ok(Array.isArray(mission.solution) && mission.solution.length > 0, `${mission.id} solution 없음`);
    const r = runProgram(mission.map, mission.solution);
    assert.equal(r.success, true, `${mission.id} 예시 해법 실패`);
    assert.ok(mission.hints.length >= 2, `${mission.id} 힌트 부족`);
  }
});
