import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  validateWorldPack, nearestLandmark, totalDistance, createWorldState, moveWorld, turnWorld,
} from '../js/world.js';
import { validateStoryPack } from '../js/shared/story-engine.js';

const world = {
  schemaVersion: 1, id: 'demo', title: '데모 월드', theme: 'demo',
  landmarks: [
    { id: 'a', name: 'A 성과', x: 0, z: 0, description: '설명 A' },
    { id: 'b', name: 'B 탑', x: 30, z: 40, description: '설명 B' },
  ],
  story: {
    schemaVersion: 1, id: 's1', title: '스토리',
    nodes: [
      { id: 'start', text: '시작', choices: [{ label: '가기', next: 'end' }] },
      { id: 'end', text: '끝', ending: '결말' },
    ],
  },
};

test('validateWorldPack: 정상 팩 통과', () => {
  assert.deepEqual(validateWorldPack(world), { ok: true, errors: [] });
});

test('validateWorldPack: 스토리 오류를 전파', () => {
  const bad = JSON.parse(JSON.stringify(world));
  bad.story.nodes[0].choices[0].next = '없는노드';
  const r = validateWorldPack(bad);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('없는노드')));
});

test('validateWorldPack: 랜드마크 누락·좌표 오류 검출', () => {
  assert.equal(validateWorldPack({ ...world, landmarks: [] }).ok, false);
  const badCoord = { ...world, landmarks: [{ id: 'a', name: 'A', x: 'x', z: 0, description: '' }] };
  assert.equal(validateWorldPack(badCoord).ok, false);
});

test('nearestLandmark: 거리와 id 반환', () => {
  const near = nearestLandmark(world.landmarks, { x: 3, z: 4 });
  assert.equal(near.id, 'a');
  assert.ok(Math.abs(near.distance - 5) < 1e-9);
});

test('totalDistance: 누적 이동 추적', () => {
  let s = createWorldState(world);
  s = moveWorld(s, 1);
  s = moveWorld(s, 1);
  assert.ok(Math.abs(totalDistance(s) - 2) < 1e-9);
});

test('moveWorld/turnWorld: 방향 전환과 이동', () => {
  let s = createWorldState(world);
  s = turnWorld(s, 90);
  s = moveWorld(s, 2);
  assert.ok(Math.abs(s.pos.z) > 0 || Math.abs(s.pos.x) > 0);
});

test('content/packs 전 월드: 스키마 통과 + 스토리 검증 + 랜드마크 존재', () => {
  const dir = new URL('../content/packs/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(files, ['gyeongju.json', 'han-river.json', 'mountain.json']);
  for (const file of files) {
    const packFile = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    assert.deepEqual(validateWorldPack(packFile), { ok: true, errors: [] }, file);
    assert.ok(packFile.landmarks.length >= 6, file);
    for (const lm of packFile.landmarks) {
      assert.ok(lm.year, `${file}:${lm.id} year 없음`);
      assert.ok(lm.coord, `${file}:${lm.id} coord 없음`);
      assert.ok(Math.abs(lm.x) <= 45 && Math.abs(lm.z) <= 25, `${file}:${lm.id} 좌표 범위`);
    }
  }
  const pack = JSON.parse(readFileSync(new URL('han-river.json', dir), 'utf8'));
  assert.deepEqual(validateStoryPack(pack.story), { ok: true, errors: [] });
  assert.ok(pack.landmarks.length >= 5);
  for (const lm of pack.landmarks) {
    assert.ok(Number.isFinite(lm.x) && Number.isFinite(lm.z), lm.id);
    assert.ok(lm.description.length > 0, lm.id);
  }
});
