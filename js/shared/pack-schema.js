// shared v1.0 — 콘텐츠 팩 스키마 v1 (문제 세트형) 검증.
// 모든 팩: schemaVersion=1, id, title 필수. 문항: id/prompt/answer/hint/explanation 필수, answer는 숫자.

export function validateQuestionPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { ok: false, errors: ['팩이 객체가 아닙니다.'] };
  if (pack.schemaVersion !== 1) errors.push('schemaVersion은 1이어야 합니다.');
  if (!pack.id) errors.push('id가 없습니다.');
  if (!pack.title) errors.push('title이 없습니다.');
  if (!Array.isArray(pack.questions) || pack.questions.length === 0) {
    errors.push('questions 배열이 비어 있습니다.');
    return { ok: false, errors };
  }
  const seen = new Set();
  for (const [i, q] of pack.questions.entries()) {
    const at = `questions[${i}](${q?.id ?? '?'})`;
    if (!q || typeof q !== 'object') { errors.push(`${at}: 객체가 아닙니다.`); continue; }
    if (!q.id) errors.push(`${at}: id가 없습니다.`);
    else if (seen.has(q.id)) errors.push(`${at}: 중복 id입니다.`);
    else seen.add(q.id);
    if (!q.prompt) errors.push(`${at}: prompt가 없습니다.`);
    if (typeof q.answer !== 'number' || Number.isNaN(q.answer)) errors.push(`${at}: answer는 숫자여야 합니다.`);
    if (!q.hint) errors.push(`${at}: hint가 없습니다.`);
    if (!q.explanation) errors.push(`${at}: explanation이 없습니다.`);
  }
  return { ok: errors.length === 0, errors };
}
