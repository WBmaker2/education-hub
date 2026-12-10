// G04 미션 팩 스키마 v1 검증 (게임 전용).
// 조건: 평균이 정수여야 한다(초등 통계 미션 기준). focusLabel이 데이터에 있어야 한다.
import { validateData, summarize } from './stats.js';

export function validateMissionPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { ok: false, errors: ['팩이 객체가 아닙니다.'] };
  if (pack.schemaVersion !== 1) errors.push('schemaVersion은 1이어야 합니다.');
  if (!pack.id) errors.push('id가 없습니다.');
  if (!pack.title) errors.push('title이 없습니다.');
  if (!Array.isArray(pack.missions) || pack.missions.length === 0) {
    errors.push('missions 배열이 비어 있습니다.');
    return { ok: false, errors };
  }
  const missionIds = new Set();
  for (const [i, m] of pack.missions.entries()) {
    const at = `missions[${i}](${m?.id ?? '?'})`;
    if (!m || typeof m !== 'object') { errors.push(`${at}: 객체가 아닙니다.`); continue; }
    if (!m.id) errors.push(`${at}: id가 없습니다.`);
    else if (missionIds.has(m.id)) errors.push(`${at}: 중복 id입니다.`);
    else missionIds.add(m.id);
    if (!m.title) errors.push(`${at}: title이 없습니다.`);
    if (!m.story) errors.push(`${at}: story가 없습니다.`);
    try {
      validateData(m.data);
      const labels = new Set(m.data.map((d) => d.label));
      if (labels.size !== m.data.length) errors.push(`${at}: 중복 label입니다.`);
      if (!m.focusLabel || !labels.has(m.focusLabel)) errors.push(`${at}: focus가 없습니다.`);
      const s = summarize(m.data);
      if (s.total % s.count !== 0) errors.push(`${at}: 평균이 정수가 아닙니다 (합계 ${s.total}, 항목 ${s.count}).`);
      if (m.data.length < 4) errors.push(`${at}: 미션 데이터는 4개 항목 이상이어야 합니다.`);
    } catch (err) {
      errors.push(`${at}: ${err.message}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
