// G01 수학 아레나 — 절차적 문제 생성기 (순수 함수).
// 나눗셈은 몫과 약수를 먼저 정해 곱으로 피제수를 만들어 정확히 나누어짐을 보장한다.
import { randInt, pick } from './shared/rng.js';

function make(rng, level, operation, a, op, b, answer, hint, explanation) {
  return {
    id: `${operation}-${a}-${op}-${b}`,
    prompt: `${a} ${op} ${b} = ?`,
    answer,
    hint,
    explanation,
    operation,
    level,
  };
}

function byLevel(rng, level) {
  if (level === 1) {
    const op = pick(rng, ['+', '-', '×']);
    if (op === '+') {
      const a = randInt(rng, 2, 19); const b = randInt(rng, 1, 20 - a < 1 ? 1 : 20 - a);
      return make(rng, level, 'add', a, '+', b, a + b,
        '두 수를 차례로 세어 보세요.', `${a}에 ${b}을(를) 더하면 ${a + b}입니다.`);
    }
    if (op === '-') {
      const a = randInt(rng, 5, 20); const b = randInt(rng, 1, a);
      return make(rng, level, 'subtract', a, '-', b, a - b,
        `${a}에서 ${b}만큼 거슬러 세어 보세요.`, `${a}에서 ${b}를 빼면 ${a - b}입니다.`);
    }
    const a = randInt(rng, 2, 9); const b = randInt(rng, 2, 9);
    return make(rng, level, 'multiply', a, '×', b, a * b,
      `${a}씩 ${b} 묶음이라고 생각해 보세요.`, `${a} × ${b} = ${a * b}입니다.`);
  }

  if (level === 2) {
    const op = pick(rng, ['+', '-', '×', '÷']);
    if (op === '+' || op === '-') {
      const a = randInt(rng, 120, 900); const b = randInt(rng, 30, 400);
      if (op === '+') return make(rng, level, 'add', a, '+', b, a + b,
        '백의 자리부터 차례로 더해 보세요.', `${a} + ${b} = ${a + b}입니다.`);
      const hi = Math.max(a, b); const lo = Math.min(a, b);
      return make(rng, level, 'subtract', hi, '-', lo, hi - lo,
        '큰 수에서 작은 수를 빼 보세요.', `${hi} - ${lo} = ${hi - lo}입니다.`);
    }
    if (op === '×') {
      const a = randInt(rng, 11, 99); const b = randInt(rng, 2, 9);
      return make(rng, level, 'multiply', a, '×', b, a * b,
        '십의 자리×한 자리, 일의 자리×한 자리를 따로 계산하세요.', `${a} × ${b} = ${a * b}입니다.`);
    }
    const divisor = randInt(rng, 2, 9); const quotient = randInt(rng, 2, 9);
    const dividend = divisor * quotient;
    return make(rng, level, 'divide', dividend, '÷', divisor, quotient,
      `어떤 수에 ${divisor}를 곱하면 ${dividend}이 될까요?`, `${dividend} ÷ ${divisor} = ${quotient}입니다.`);
  }

  if (level === 3) {
    const op = pick(rng, ['×', '÷', '+', '-']);
    if (op === '×') {
      const a = randInt(rng, 12, 99); const b = randInt(rng, 11, 49);
      return make(rng, level, 'multiply', a, '×', b, a * b,
        '두 번째 수를 십의 자리와 일의 자리로 나눠 계산하세요.', `${a} × ${b} = ${a * b}입니다.`);
    }
    if (op === '÷') {
      const divisor = randInt(rng, 3, 12); const quotient = randInt(rng, 11, 49);
      const dividend = divisor * quotient;
      return make(rng, level, 'divide', dividend, '÷', divisor, quotient,
        `어떤 수에 ${divisor}를 곱하면 ${dividend}이 될까요?`, `${dividend} ÷ ${divisor} = ${quotient}입니다.`);
    }
    const x = randInt(rng, 300, 999); const y = randInt(rng, 120, 600);
    if (op === '+') return make(rng, level, 'add', x, '+', y, x + y,
      '백·십·일의 자리 올림에 주의하세요.', `${x} + ${y} = ${x + y}입니다.`);
    const hi = Math.max(x, y); const lo = Math.min(x, y);
    return make(rng, level, 'subtract', hi, '-', lo, hi - lo,
      '받아내림이 필요한 자리부터 확인하세요.', `${hi} - ${lo} = ${hi - lo}입니다.`);
  }

  throw new Error(`지원하지 않는 level입니다: ${level}`);
}

export function generateProblem(rng, level) {
  return byLevel(rng, level);
}

export function shuffleQuestions(rng, items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 콘텐츠 팩 문항을 게임 문항 형식으로 변환하고count개만큼 셔플해 뽑는다. */
export function packToProblems(pack, rng, count = 10) {
  const questions = pack?.questions ?? [];
  const picked = shuffleQuestions(rng, questions).slice(0, Math.min(count, questions.length));
  return picked.map((q, i) => ({
    id: q.id ?? `pack-${i + 1}`,
    prompt: q.prompt,
    answer: Number(q.answer),
    hint: q.hint ?? '',
    explanation: q.explanation ?? '',
    operation: 'pack',
    level: 0,
  }));
}

export function wrongTypeCounts(wrongs) {
  const counts = {};
  for (const w of wrongs ?? []) {
    const key = w.operation ?? 'unknown';
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

export function recommendWrongType(wrongs) {
  const counts = wrongTypeCounts(wrongs);
  let best = null;
  let bestCount = 0;
  for (const [key, count] of Object.entries(counts)) {
    if (count > bestCount) { best = key; bestCount = count; }
  }
  return best;
}

export const OPERATION_LABELS = {
  add: '덧셈', subtract: '뺄셈', multiply: '곱셈', divide: '나눗셈', pack: '약수·배수 팩', unknown: '기타',
};

export function dailySeedFor(dateStr) {
  let hash = 0;
  for (const ch of String(dateStr)) hash = ((hash * 31) + ch.charCodeAt(0)) | 0;
  return Math.abs(hash) || 1;
}

export const UNIT_TRACK = [
  { id: 'basic-ops', label: '기초 연산', mode: 'procedural' },
  { id: 'multiples', label: '약수와 배수', mode: 'pack' },
  { id: 'decimals', label: '소수 연산', hint: '워크시트 스튜디오의 소수 팩과 함께 풀어 보세요.' },
];

export function generateSet(rng, level, count) {
  const seen = new Set();
  const set = [];
  let guard = 0;
  while (set.length < count && guard < count * 100) {
    guard += 1;
    const p = generateProblem(rng, level);
    if (seen.has(p.prompt)) continue;
    seen.add(p.prompt);
    p.id = `p${set.length + 1}`;
    set.push(p);
  }
  return set;
}
