// G02 카드 덱 팩 스키마 v1 검증 (게임 전용 — shared v1.0은 그대로 유지).
// 필수: schemaVersion=1, id, title, subject, cards[].id/front/back/hint
// front/back 중복 금지: 매칭·퀴즈에서 같은 보기가 두 번 나올 수 없다.

export function validateCardPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { ok: false, errors: ['팩이 객체가 아닙니다.'] };
  if (pack.schemaVersion !== 1) errors.push('schemaVersion은 1이어야 합니다.');
  if (!pack.id) errors.push('id가 없습니다.');
  if (!pack.title) errors.push('title이 없습니다.');
  if (!pack.subject) errors.push('subject가 없습니다.');
  if (!Array.isArray(pack.cards) || pack.cards.length === 0) {
    errors.push('cards 배열이 비어 있습니다.');
    return { ok: false, errors };
  }
  const ids = new Set(); const fronts = new Set(); const backs = new Set();
  for (const [i, c] of pack.cards.entries()) {
    const at = `cards[${i}](${c?.id ?? '?'})`;
    if (!c || typeof c !== 'object') { errors.push(`${at}: 객체가 아닙니다.`); continue; }
    if (!c.id) errors.push(`${at}: id가 없습니다.`);
    else if (ids.has(c.id)) errors.push(`${at}: 중복 id입니다.`);
    else ids.add(c.id);
    if (!c.front) errors.push(`${at}: front가 없습니다.`);
    else if (fronts.has(c.front)) errors.push(`${at}: 중복 front입니다.`);
    else fronts.add(c.front);
    if (!c.back) errors.push(`${at}: back이 없습니다.`);
    else if (backs.has(c.back)) errors.push(`${at}: 중복 back입니다.`);
    else backs.add(c.back);
    if (!c.hint) errors.push(`${at}: hint가 없습니다.`);
  }
  return { ok: errors.length === 0, errors };
}
