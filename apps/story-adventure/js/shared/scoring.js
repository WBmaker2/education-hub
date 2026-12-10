// shared v1.0 — 채점 규칙. combo는 "이 문제 이전까지의 연속 정답 수".

export function scoreAnswer({ correct, combo, timeLeftSec, totalSec }) {
  if (!correct) return { points: 0, combo: 0 };
  const comboBonus = Math.min(combo, 10) * 10;
  const ratio = totalSec > 0
    ? Math.min(Math.max(timeLeftSec / totalSec, 0), 1)
    : 0;
  const timeBonus = Math.round(50 * ratio);
  return { points: 100 + comboBonus + timeBonus, combo: combo + 1 };
}
