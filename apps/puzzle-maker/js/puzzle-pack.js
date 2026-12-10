// G08 퍼즐 팩 스키마 v1 검증 + 텍스트 변환.
// 팩 형식: { schemaVersion:1, id, title, levels: [{id, title, rows[]}] }
// 텍스트 형식: 행을 줄로 이은 문자열 (에디터 입출력용)

import { parseLevel, validateLevel, solveLevel, serializeLevel } from './puzzle-logic.js';

export function validatePuzzlePack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { ok: false, errors: ['팩이 객체가 아닙니다.'] };
  if (pack.schemaVersion !== 1) errors.push('schemaVersion은 1이어야 합니다.');
  if (!pack.id) errors.push('id가 없습니다.');
  if (!pack.title) errors.push('title이 없습니다.');
  if (!Array.isArray(pack.levels) || pack.levels.length === 0) {
    errors.push('levels 배열이 비어 있습니다.');
    return { ok: false, errors };
  }
  const ids = new Set();
  for (const [i, entry] of pack.levels.entries()) {
    const at = `levels[${i}](${entry?.id ?? '?'})`;
    if (!entry?.id) { errors.push(`${at}: id가 없습니다.`); continue; }
    if (ids.has(entry.id)) errors.push(`${at}: 중복 id입니다.`);
    ids.add(entry.id);
    let level;
    try {
      level = parseLevel(entry.id, entry.rows);
    } catch (err) {
      errors.push(`${at}: ${err.message}`);
      continue;
    }
    const v = validateLevel(level);
    for (const e of v.errors) errors.push(`${at}: ${e}`);
    if (v.ok && !solveLevel(level)) errors.push(`${at}: 솔버로 풀 수 없는 레벨입니다.`);
  }
  return { ok: errors.length === 0, errors };
}

export function gridToText(level) {
  return serializeLevel(level).join('\n');
}

export function serializeGridText(level) {
  return serializeLevel(level).join('\n');
}

export function difficultyLabel(moveCount) {
  if (moveCount <= 10) return '쉬움';
  if (moveCount <= 25) return '보통';
  return '어려움';
}

// 짧은 공유 코드: 행을 '|'로 이어 base64url로 압축한다 (칠판에 띄우기 좋게).
export function encodeShortCode(level) {
  const rows = serializeLevel(level);
  const joined = rows.join('|');
  const bytes = new TextEncoder().encode(joined);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function decodeShortCode(code) {
  const b64 = String(code ?? '').trim().replaceAll('-', '+').replaceAll('_', '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const text = new TextDecoder().decode(bytes);
  const rows = text.includes('|') ? text.split('|') : text.split('\n');
  return parseLevel('shared', rows);
}

export function parseGridText(text) {
  const rows = String(text ?? '').split(/\r?\n/);
  const errors = [];
  const width = Math.max(0, ...rows.map((r) => r.length));
  rows.forEach((row, i) => {
    if (row.length !== width) errors.push({ line: i + 1, message: `너비가 다릅니다 (${row.length}/${width}).` });
  });
  const padded = rows.map((r) => r.padEnd(width, ' '));
  let level = null;
  try {
    level = parseLevel('custom', padded);
  } catch (err) {
    errors.push({ line: 0, message: err.message });
  }
  return { level, errors };
}
