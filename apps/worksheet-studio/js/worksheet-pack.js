// G03 워크시트 팩 스키마 v1 검증 (게임 전용).
// 문제 세트형(shared pack-schema v1)과 달리 정답이 문자열이어도 된다 (어휘 등).
// 필수: schemaVersion=1, id, title, subject, questions[].id/prompt/answer

export function validateWorksheetPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { ok: false, errors: ['팩이 객체가 아닙니다.'] };
  if (pack.schemaVersion !== 1) errors.push('schemaVersion은 1이어야 합니다.');
  if (!pack.id) errors.push('id가 없습니다.');
  if (!pack.title) errors.push('title이 없습니다.');
  if (!pack.subject) errors.push('subject가 없습니다.');
  if (!Array.isArray(pack.questions) || pack.questions.length === 0) {
    errors.push('questions 배열이 비어 있습니다.');
    return { ok: false, errors };
  }
  const ids = new Set(); const prompts = new Set();
  for (const [i, q] of pack.questions.entries()) {
    const at = `questions[${i}](${q?.id ?? '?'})`;
    if (!q || typeof q !== 'object') { errors.push(`${at}: 객체가 아닙니다.`); continue; }
    if (!q.id) errors.push(`${at}: id가 없습니다.`);
    else if (ids.has(q.id)) errors.push(`${at}: 중복 id입니다.`);
    else ids.add(q.id);
    if (!q.prompt) errors.push(`${at}: prompt가 없습니다.`);
    else if (prompts.has(q.prompt)) errors.push(`${at}: 중복 prompt입니다.`);
    else prompts.add(q.prompt);
    if (q.answer === undefined || q.answer === null || String(q.answer).trim() === '') {
      errors.push(`${at}: answer가 없습니다.`);
    }
  }
  return { ok: errors.length === 0, errors };
}
