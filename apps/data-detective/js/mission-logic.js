// G04 미션 문항 생성 (순수 함수). 데이터에서 6가지 탐정 질문을 만든다.
import { randInt } from './shared/rng.js';
import { summarize } from './stats.js';

function shuffle(rng, items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function numericChoices(rng, answer) {
  const values = new Set([answer]);
  for (const delta of shuffle(rng, [1, -1, 2, -2, 5, -5, 10, -10])) {
    if (values.size >= 4) break;
    const v = answer + delta;
    if (v >= 0) values.add(v);
  }
  let guard = 0;
  while (values.size < 4 && guard < 50) {
    guard += 1;
    values.add(Math.max(0, answer + randInt(rng, -9, 9)));
  }
  return shuffle(rng, [...values]);
}

export function buildMissionQuestions(rng, data, focusLabel, countPrompt, compareLabel) {
  const s = summarize(data);
  const focus = data.find((d) => d.label === focusLabel);
  if (!focus) throw new Error(`focusLabel을 데이터에서 찾을 수 없습니다: ${focusLabel}`);

  const labelQ = (kind, prompt, answer) => ({
    kind, prompt, answer,
    choices: shuffle(rng, [
      answer,
      ...shuffle(rng, data.map((d) => d.label).filter((l) => l !== answer)).slice(0, 3),
    ]),
  });
  const numberQ = (kind, prompt, answer) => ({
    kind, prompt, answer, choices: numericChoices(rng, answer),
  });

  const base = [
    labelQ('max', '가장 많은 항목은 무엇인가요?', s.max.label),
    labelQ('min', '가장 적은 항목은 무엇인가요?', s.min.label),
    numberQ('total', '전체를 모두 합하면 몇 개인가요?', s.total),
    numberQ('mean', '항목별 평균은 몇 개인가요?', Math.round(s.mean)),
    numberQ('range', '가장 많은 항목과 가장 적은 항목의 차이는 몇 개인가요?', s.range),
    numberQ('count', countPrompt ?? `${focus.label}은(는) 몇 개인가요?`, focus.value),
  ];
  if (!compareLabel) return base;

  const other = data.find((d) => d.label === compareLabel);
  if (!other) throw new Error(`compareLabel을 데이터에서 찾을 수 없습니다: ${compareLabel}`);
  const winner = focus.value >= other.value ? focus : other;
  base.push(
    labelQ('compare-winner', `${focus.label}(와)과 ${other.label} 중 더 많은 쪽은 어디인가요?`, winner.label),
    numberQ('compare-diff', `${focus.label}(와)과 ${other.label}의 차이는 몇 개인가요?`, Math.abs(focus.value - other.value)),
  );
  const first = data[0].value;
  const last = data[data.length - 1].value;
  const trendAnswer = last > first ? '늘어날 것 같아요' : last < first ? '줄어들 것 같아요' : '비슷할 것 같아요';
  const trendChoices = shuffle(rng, ['늘어날 것 같아요', '줄어들 것 같아요', '비슷할 것 같아요', '모르겠어요']);
  base.push({
    kind: 'trend',
    prompt: '값이 계속 이런 흐름이면 다음에는 어떻게 될 것 같나요?',
    answer: trendAnswer,
    choices: trendChoices,
  });
  return base;
}
