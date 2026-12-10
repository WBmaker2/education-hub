// 허브 등록부(games.json) 검증·필터 순수 함수. 브라우저와 Node 테스트가 함께 쓴다.

const STATUSES = ['planned', 'in-dev', 'live'];

export function validateGames(data) {
  const errors = [];
  if (!data || !Array.isArray(data.games)) {
    return { ok: false, errors: ['games 배열이 없습니다.'] };
  }
  const seen = new Set();
  for (const [i, g] of data.games.entries()) {
    const at = `games[${i}](${g?.id ?? '?'})`;
    if (!g || typeof g !== 'object') { errors.push(`${at}: 객체가 아닙니다.`); continue; }
    if (!g.id) errors.push(`${at}: id가 없습니다.`);
    else if (seen.has(g.id)) errors.push(`${at}: 중복 id입니다.`);
    else seen.add(g.id);
    if (!g.title) errors.push(`${at}: title이 없습니다.`);
    if (!STATUSES.includes(g.status)) errors.push(`${at}: status는 ${STATUSES.join('/')} 중 하나여야 합니다.`);
    if (g.status === 'live' && !g.url) errors.push(`${at}: live 상태인데 url이 없습니다.`);
    if (!Array.isArray(g.subjects) || g.subjects.length === 0) errors.push(`${at}: subjects가 없습니다.`);
    if (!Array.isArray(g.grades) || g.grades.length === 0) errors.push(`${at}: grades가 없습니다.`);
    if (!g.type) errors.push(`${at}: type이 없습니다.`);
    if (!g.summary) errors.push(`${at}: summary가 없습니다.`);
  }
  return { ok: errors.length === 0, errors };
}

function match(value, list) {
  return !value || value === '전체' || list.includes(value);
}

export function filterGames(games, { subject, grade, type } = {}) {
  return games.filter((g) =>
    match(subject, g.subjects) && match(grade, g.grades) && match(type, [g.type]));
}

export function searchGames(games, query) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return [...games];
  return games.filter((g) => {
    const haystack = [g.title, g.summary, g.type, ...(g.subjects ?? []), ...(g.grades ?? [])]
      .join(' ').toLowerCase();
    return haystack.includes(q);
  });
}

// 처음 시작하기 좋은 게임: live 상태이면서 phase가 가장 이른 것부터 (기본값)
export function curatedStarters(games, count = 3) {
  return games
    .filter((g) => g.status === 'live')
    .map((g) => ({ ...g, live: true }))
    .sort((a, b) => (a.phase ?? 99) - (b.phase ?? 99))
    .slice(0, count);
}

export function learningPathForGrade(games, grade) {
  return games
    .filter((g) => g.status === 'live' && (g.grades ?? []).includes(grade))
    .sort((a, b) => (a.phase ?? 99) - (b.phase ?? 99));
}

export function continueGame(games, meta) {
  if (!meta || Object.keys(meta).length === 0) return null;
  const sorted = Object.entries(meta)
    .filter(([, m]) => m && m.percent > 0 && m.percent < 100)
    .sort((a, b) => String(b[1].at ?? '').localeCompare(String(a[1].at ?? '')));
  if (sorted.length === 0) return null;
  return games.find((g) => g.id === sorted[0][0] && g.status === 'live') ?? null;
}

export function collectOptions(games) {
  const pick = (fn) => [...new Set(games.flatMap(fn))];
  return {
    subjects: pick((g) => g.subjects),
    grades: pick((g) => g.grades),
    types: pick((g) => [g.type]),
  };
}
