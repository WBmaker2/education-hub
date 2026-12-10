import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfile, listProfiles, selectProfile, deleteProfile,
  exportProgress, importProgress, migrateLegacy,
} from '../js/profiles.js';

function makeStorage() {
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
    _mem: mem,
  };
}

test('프로필 생성·목록·전환', () => {
  const s = makeStorage();
  const a = createProfile(s, '별1');
  const b = createProfile(s, '별2');
  assert.equal(listProfiles(s).length, 2);
  selectProfile(s, b.id);
  assert.equal(s.getItem('education-hub:current-profile'), b.id);
  void a;
});

test('프로필 삭제 시 진도도 함께 제거', () => {
  const s = makeStorage();
  const a = createProfile(s, '별1');
  s.setItem(`education-hub:profile:${a.id}`, JSON.stringify({ x: 50 }));
  deleteProfile(s, a.id);
  assert.equal(s.getItem(`education-hub:profile:${a.id}`), null);
  assert.equal(listProfiles(s).length, 0);
});

test('export/import 왕복', () => {
  const a = makeStorage();
  const p = createProfile(a, '별1');
  a.setItem(`education-hub:profile:${p.id}`, JSON.stringify({ 'math-arena': 80, meta: { 'math-arena': { percent: 80, at: '2026-12-10', plays: 2 } } }));
  const json = exportProgress(a, p.id);
  const b = makeStorage();
  const np = createProfile(b, '다른기기');
  const result = importProgress(b, np.id, json);
  assert.equal(result.ok, true);
  const loaded = JSON.parse(b.getItem(`education-hub:profile:${np.id}`));
  assert.equal(loaded['math-arena'], 80);
});

test('importProgress: 잘못된 입력 거부', () => {
  const s = makeStorage();
  const p = createProfile(s, '별1');
  assert.equal(importProgress(s, p.id, 'not json').ok, false);
  assert.equal(importProgress(s, p.id, JSON.stringify({ 'math-arena': 150 })).ok, false);
  assert.equal(importProgress(s, p.id, JSON.stringify({ 'Bad Id': 50 })).ok, false);
  assert.equal(importProgress(s, p.id, JSON.stringify({ 'math-arena': '높음' })).ok, false);
});

test('migrateLegacy: 기존 v1 데이터를 기본 프로필로 이관', () => {
  const s = makeStorage();
  s.setItem('education-hub:v1', JSON.stringify({ 'math-arena': 100 }));
  const migrated = migrateLegacy(s);
  assert.equal(migrated, true);
  assert.equal(listProfiles(s).length, 1);
  const id = listProfiles(s)[0].id;
  const data = JSON.parse(s.getItem(`education-hub:profile:${id}`));
  assert.equal(data['math-arena'], 100);
  // 두 번째 호출은 중복 이관하지 않음
  assert.equal(migrateLegacy(s), false);
});
