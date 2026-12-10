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
