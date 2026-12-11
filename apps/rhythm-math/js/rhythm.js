// G05 리듬 타이밍 엔진 (순수 함수 부분).
// 오디오 스케줄링(WebAudio)은 app.js가 담당하고, 판정은 여기서 계산한다.
// 기기별 오디오 출력 지연은 calibrateOffset으로 재서 nearestBeatErrorMs의 보정값으로 쓴다.

export function bpmToBeatMs(bpm) {
  return 60000 / bpm;
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * 탭 시각(ms)이 가장 가까운 박자에서 몇 ms 어긋났는지(부호 포함) 계산.
 * offsetMs는 기기 지연 보정값(양수면 탭을 그만큼 앞으로 당겨 본다).
 * startMs 이후 beatMs 간격으로 박자가 있다고 가정한다.
 */
export function nearestBeatErrorMs(timeMs, startMs, beatMs, offsetMs = 0) {
  const adjusted = timeMs - offsetMs - startMs;
  const pos = ((adjusted % beatMs) + beatMs) % beatMs;
  return pos <= beatMs / 2 ? pos : pos - beatMs;
}

export function gradeTiming(errorMs) {
  const abs = Math.abs(errorMs);
  if (abs <= 80) return { label: 'PERFECT', bonus: 50 };
  if (abs <= 180) return { label: 'GOOD', bonus: 25 };
  if (abs <= 300) return { label: 'OK', bonus: 10 };
  return { label: 'MISS', bonus: 0 };
}

/**
 * 보정 측정: 시작 시각부터 beatMs 간격으로 들리는 박자에 맞춰 탭한 시각들로
 * 기기 지연(중앙값 오차)을 구한다. 이상치에 강하도록 중앙값을 쓴다.
 */
export function summarizeErrors(errors) {
  const list = [...(errors ?? [])];
  if (list.length === 0) return { count: 0, meanAbs: 0, perfect: 0, good: 0, maxAbs: 0 };
  const meanAbs = list.reduce((s, v) => s + Math.abs(v), 0) / list.length;
  return {
    count: list.length,
    meanAbs: Math.round(meanAbs),
    maxAbs: Math.max(...list.map(Math.abs)),
    perfect: list.filter((v) => Math.abs(v) <= 80).length,
    good: list.filter((v) => Math.abs(v) > 80 && Math.abs(v) <= 180).length,
  };
}

/**
 * 타이밍 리포트: 오차 목록을 등급별 개수와 요약 문구로 바꾼다.
 * 결과 화면에서 자기 개선 지표로 보여 주는 용도다.
 */
export function timingReport(errors) {
  const list = [...(errors ?? [])];
  const summary = summarizeErrors(list);
  const grades = { PERFECT: 0, GOOD: 0, OK: 0, MISS: 0 };
  for (const err of list) grades[gradeTiming(err).label] += 1;
  const text = list.length === 0
    ? '타이밍 기록이 없습니다.'
    : `PERFECT ${grades.PERFECT} · GOOD ${grades.GOOD} · OK ${grades.OK} · MISS ${grades.MISS}, 평균 오차 ${summary.meanAbs}ms (최대 ${summary.maxAbs}ms)입니다.`;
  return { count: summary.count, meanAbsMs: summary.meanAbs, maxAbsMs: summary.maxAbs, grades, text };
}

// 문제 인덱스 구간별 BPM: 앞부분은 기본 속도, 뒤로 갈수록 조금씩 빠르게
export function bpmPatternFor(questionIndex, baseBpm) {
  if (questionIndex < 3) return baseBpm;
  if (questionIndex < 6) return baseBpm + 10;
  return baseBpm + 20;
}

export function calibrateOffset(tapTimesMs, startMs, beatMs) {
  if (!Array.isArray(tapTimesMs) || tapTimesMs.length < 2) {
    throw new Error('보정에는 탭이 최소 2개 필요합니다.');
  }
  const errors = tapTimesMs.map((t, i) => t - (startMs + i * beatMs));
  return Math.round(median(errors));
}
