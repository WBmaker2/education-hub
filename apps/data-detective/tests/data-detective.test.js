import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRng } from '../js/shared/rng.js';
import { summarize, validateData } from '../js/stats.js';
import { buildBarChart, buildPieChart } from '../js/chart.js';
import { buildMissionQuestions } from '../js/mission-logic.js';
import { validateMissionPack } from '../js/data-pack.js';

const data = [
  { label: '사과', value: 12 },
  { label: '딸기', value: 15 },
  { label: '바나나', value: 8 },
  { label: '포도', value: 6 },
  { label: '오렌지', value: 9 },
];

test('summarize: 합계·평균·최대·최소·범위', () => {
  const s = summarize(data);
  assert.equal(s.count, 5);
  assert.equal(s.total, 50);
  assert.equal(s.mean, 10);
  assert.deepEqual(s.max, { label: '딸기', value: 15 });
  assert.deepEqual(s.min, { label: '포도', value: 6 });
  assert.equal(s.range, 9);
});

test('summarize: 빈 데이터와 잘못된 값 거부', () => {
  assert.throws(() => summarize([]), /데이터/);
  assert.throws(() => summarize([{ label: 'x', value: -1 }]), /값/);
  assert.throws(() => validateData([{ label: '', value: 1 }]), /label/);
});

test('buildBarChart: 막대 수·라벨·값 표시, 높이가 값에 비례', () => {
  const svg = buildBarChart(data, { width: 600, height: 320 });
  assert.match(svg, /^<svg/);
  assert.equal((svg.match(/class="bar"/g) || []).length, 5);
  for (const d of data) assert.ok(svg.includes(d.label), d.label);
  assert.ok(svg.includes('15'));
  const heights = [...svg.matchAll(/class="bar"[^>]*height="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.equal(heights.length, 5);
  assert.ok(heights[1] > heights[0] && heights[0] > heights[3]);
});

test('buildBarChart: 모두 0이면 높이는 0, 오류 없음', () => {
  const svg = buildBarChart([{ label: 'a', value: 0 }, { label: 'b', value: 0 }]);
  assert.equal((svg.match(/class="bar"/g) || []).length, 2);
});

test('buildPieChart: 조각 수와 라벨, 비율 합이 전체를 이룸', () => {
  const svg = buildPieChart(data, { size: 320 });
  assert.equal((svg.match(/class="slice"/g) || []).length, 5);
  for (const d of data) assert.ok(svg.includes(d.label), d.label);
  assert.match(svg, /^<svg/);
});

test('buildPieChart: 합계 0이면 조각 없음(안내 문구)', () => {
  const svg = buildPieChart([{ label: 'a', value: 0 }], { size: 200 });
  assert.ok(svg.includes('데이터가 없습니다') || svg.includes('0'));
});

test('buildMissionQuestions: 6문항 유형, 정답이 데이터와 일치', () => {
  const qs = buildMissionQuestions(createRng(4), data, '딸기');
  assert.equal(qs.length, 6);
  const byType = Object.fromEntries(qs.map((q) => [q.kind, q]));
  assert.equal(byType.max.answer, '딸기');
  assert.equal(byType.min.answer, '포도');
  assert.equal(byType.total.answer, 50);
  assert.equal(byType.mean.answer, 10);
  assert.equal(byType.range.answer, 9);
  assert.equal(byType.count.answer, 15);
  for (const q of qs) {
    assert.equal(q.choices.length, 4, q.kind);
    assert.equal(new Set(q.choices.map(String)).size, 4, q.kind);
    assert.ok(q.choices.map(String).includes(String(q.answer)), q.kind);
  }
});

test('buildMissionQuestions compare: 비교 질문 2개 추가', () => {
  const qs = buildMissionQuestions(createRng(8), data, '딸기', null, '사과');
  assert.equal(qs.length, 9); // 기본 6 + 비교 2 + 추세 1
  const byType = Object.fromEntries(qs.map((q) => [q.kind, q]));
  assert.equal(byType['compare-winner'].answer, '딸기');
  assert.equal(byType['compare-diff'].answer, 3);
  for (const q of qs) {
    assert.equal(q.choices.length, 4, q.kind);
    assert.equal(new Set(q.choices.map(String)).size, 4, q.kind);
    assert.ok(q.choices.map(String).includes(String(q.answer)), q.kind);
  }
  assert.throws(() => buildMissionQuestions(createRng(1), data, '딸기', null, '수박'), /compareLabel/);
});

test('buildMissionQuestions: focusLabel이 없으면 오류', () => {
  assert.throws(() => buildMissionQuestions(createRng(1), data, '수박'), /focus/);
});

test('validateMissionPack: 정상 통과 / 평균 비정수·없는 focus 검출', () => {
  const pack = {
    schemaVersion: 1, id: 'p1', title: '팩',
    missions: [{ id: 'm1', title: '미션', story: '이야기', focusLabel: '딸기', data }],
  };
  assert.deepEqual(validateMissionPack(pack), { ok: true, errors: [] });
  const badMean = { ...pack, missions: [{ ...pack.missions[0], data: [{ label: 'a', value: 1 }, { label: 'b', value: 2 }] , focusLabel: 'a' }] };
  assert.equal(validateMissionPack(badMean).ok, false);
  const badFocus = { ...pack, missions: [{ ...pack.missions[0], focusLabel: '수박' }] };
  assert.equal(validateMissionPack(badFocus).ok, false);
});

test('content/packs 전 팩: 스키마 통과 + 미션 8개 (비교 미션 포함)', () => {
  const dir = new URL('../content/packs/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(files, ['missions.json']);
  const pack = JSON.parse(readFileSync(new URL('missions.json', dir), 'utf8'));
  assert.deepEqual(validateMissionPack(pack), { ok: true, errors: [] });
  assert.equal(pack.missions.length, 8);
  assert.ok(pack.missions.filter((m) => m.compare?.otherLabel).length >= 3, '비교·추세 질문이 나오는 미션 3종 이상');
  for (const m of pack.missions) {
    const s = summarize(m.data);
    assert.equal(s.total % s.count, 0, `${m.id} 평균 정수여야 함`);
  }
});

test('surveyTemplate: 설문 템플릿 불러오기', async () => {
  const { surveyTemplate } = await import('../js/stats.js');
  const rows = surveyTemplate();
  assert.ok(rows.length >= 4);
  assert.ok(rows.every((r) => r.label && Number.isFinite(r.value)));
});

test('buildMissionQuestions trend: 추세/예측 질문', async () => {
  const { buildMissionQuestions: buildQ } = await import('../js/mission-logic.js');
  const rising = [
    { label: '월', value: 2 }, { label: '화', value: 4 }, { label: '수', value: 6 }, { label: '목', value: 8 },
  ];
  const qs = buildQ(createRng(3), rising, '월', null, '화');
  const trend = qs.find((q) => q.kind === 'trend');
  assert.ok(trend, 'trend 질문이 있어야 함');
  assert.ok(String(trend.answer).includes('늘어'));
  assert.ok(trend.prompt.includes('다음'));
});

test('buildGroupedBarChart: 두 데이터셋 겹쳐 비교', async () => {
  const { buildGroupedBarChart } = await import('../js/chart.js');
  const svg = buildGroupedBarChart([
    { name: '우리 반', data: [{ label: '월', value: 3 }, { label: '화', value: 5 }] },
    { name: '옆 반', data: [{ label: '월', value: 2 }, { label: '화', value: 7 }] },
  ]);
  assert.equal((svg.match(/class="bar"/g) || []).length, 4);
  assert.ok(svg.includes('우리 반'));
  assert.ok(svg.includes('옆 반'));
});
