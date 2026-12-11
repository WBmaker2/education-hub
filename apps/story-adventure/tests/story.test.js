import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  validateStoryPack, validateStoryGraph, createPlayer, choose, endingOf,
} from '../js/shared/story-engine.js';

const good = {
  schemaVersion: 1, id: 's1', title: '테스트 이야기',
  nodes: [
    { id: 'start', text: '시작', choices: [
      { label: '왼쪽으로', next: 'a' },
      { label: '오른쪽으로', next: 'b' },
    ] },
    { id: 'a', text: 'A', choices: [{ label: '계속', next: 'end' }] },
    { id: 'b', text: 'B', choices: [{ label: '계속', next: 'end' }] },
    { id: 'end', text: '끝', ending: '좋은 결말' },
  ],
};

test('validateStoryPack: 정상 팩 통과', () => {
  assert.deepEqual(validateStoryPack(good), { ok: true, errors: [] });
});

test('validateStoryPack: 끊긴 링크(next 없음) 검출', () => {
  const bad = JSON.parse(JSON.stringify(good));
  bad.nodes[0].choices[0].next = '없는노드';
  const r = validateStoryPack(bad);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('없는노드')));
});

test('validateStoryPack: 도달 불가 노드 검출', () => {
  const bad = JSON.parse(JSON.stringify(good));
  bad.nodes.push({ id: 'orphan', text: '고립', ending: '고립 결말' });
  const r = validateStoryPack(bad);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('orphan')));
});

test('validateStoryPack: 사이클 검출', () => {
  const bad = {
    schemaVersion: 1, id: 's2', title: '순환',
    nodes: [
      { id: 'start', text: '1', choices: [{ label: '다음', next: 'loop' }] },
      { id: 'loop', text: '2', choices: [{ label: '다시', next: 'start' }] },
    ],
  };
  const r = validateStoryGraph(bad.nodes);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes('순환')));
});

test('validateStoryPack: 필수 필드 누락 검출', () => {
  const bad = { schemaVersion: 2, id: '', title: '', nodes: [{ id: 'start' }] };
  const r = validateStoryPack(bad);
  assert.equal(r.ok, false);
  assert.ok(r.errors.length >= 3);
});

test('createPlayer/choose: 경로 추적, 결말 도달', () => {
  const player = createPlayer(good);
  assert.equal(player.current().id, 'start');
  const moved = choose(player, 1);
  assert.equal(moved.current().id, 'b');
  const done = choose(moved, 0);
  assert.equal(done.current().id, 'end');
  assert.equal(done.finished, true);
  assert.equal(endingOf(done), '좋은 결말');
  assert.deepEqual(done.path, ['start', 'b', 'end']);
});

test('choose: 없는 선택지·결말 이후 선택은 오류', () => {
  const p = createPlayer(good);
  assert.throws(() => choose(p, 9), /선택지/);
  const done = choose(choose(p, 0), 0);
  assert.throws(() => choose(done, 0), /선택지|결말/);
});

test('content/packs 전 스토리: 스키마 통과 + 결말 2개 이상 + 도달 가능', () => {
  const dir = new URL('../content/packs/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(files, ['forest-adventure.json', 'lighthouse-mystery.json', 'sea-explorer.json']);
  for (const f of files) {
    const pack = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    const r = validateStoryPack(pack);
    assert.deepEqual(r, { ok: true, errors: [] }, `${f}: ${r.errors.join(', ')}`);
    const endings = pack.nodes.filter((n) => n.ending);
    assert.ok(endings.length >= 2, `${f} 결말 ${endings.length}개 부족`);
    assert.ok(pack.nodes.length >= 15, `${f} 노드 ${pack.nodes.length}개 부족`);
    const player = createPlayer(pack);
    assert.equal(player.current().id, 'start');
  }
});

test('sceneSummary: 장면 요약을 한 줄로', async () => {
  const { sceneSummary } = await import('../js/shared/story-engine.js');
  assert.equal(sceneSummary('아주 긴 이야기 '.repeat(10), 12).length, 12);
  assert.ok(sceneSummary('짧은 문장').includes('짧은 문장'));
});

test('comprehensionQuestion: 노드에서 이해 질문 생성', async () => {
  const { comprehensionQuestion } = await import('../js/shared/story-engine.js');
  const node = {
    id: 'start', text: '미미는 마지막으로 본 곳을 물어보자고 했다.', choices: [
      { label: '집 앞 살펴보기', next: 'end' },
    ],
  };
  const q = comprehensionQuestion(node);
  assert.ok(q);
  assert.ok(q.prompt.includes('핵심'));
  assert.ok(Array.isArray(q.choices) && q.choices.length >= 2);
});
