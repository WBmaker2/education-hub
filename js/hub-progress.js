// 허브 전용 진도 저장 헬퍼. 파싱은 공용 progress.js를 쓴다.
import { parseProgressParam, parseWeakParam } from './progress.js';

export { parseProgressParam, parseWeakParam };
export function progressFromUrl(url = globalThis.location?.search ?? '') {
  return parseProgressParam(url);
}
export function weakFromUrl(url = globalThis.location?.search ?? '') {
  return parseWeakParam(url);
}

const STORAGE_KEY = 'education-hub:v1';

export function loadHubProgress(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveHubProgress(storage, progress) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // 저장 실패는 무시 (표시만으로 충분)
  }
}

export function mergeProgress(saved, incoming) {
  if (!incoming) return saved;
  const prev = saved[incoming.id] ?? 0;
  if (incoming.percent <= prev) return saved;
  return { ...saved, [incoming.id]: incoming.percent };
}

// 메타 포함 병합: { [id]: percent, meta: { [id]: {percent, at} } }
// 기존 평면 형식({id: percent})도 함께 유지해 하위호환한다.
function cleanWeakTag(tag) {
  if (!tag || typeof tag !== 'string') return null;
  const clean = tag.trim();
  if (!clean || clean.length > 24 || !/^[a-z0-9가-힣-]+$/.test(clean)) return null;
  return clean;
}

export function mergeProgressWithMeta(saved, incoming, at = new Date().toISOString().slice(0, 10)) {
  if (!incoming) return saved;
  const meta = saved.meta ?? {};
  const prevMeta = meta[incoming.id] ?? { percent: saved[incoming.id] ?? 0, plays: 0 };
  const plays = (prevMeta.plays ?? 0) + 1;
  const weak = cleanWeakTag(incoming.weak) ?? cleanWeakTag(prevMeta.weak);
  // 진행률이 같아도 플레이 횟수와 날짜는 갱신한다 (대시보드용)
  return {
    ...saved,
    [incoming.id]: Math.max(prevMeta.percent ?? 0, incoming.percent),
    meta: {
      ...meta,
      [incoming.id]: {
        percent: Math.max(prevMeta.percent ?? 0, incoming.percent),
        at,
        plays,
        ...(weak ? { weak } : {}),
      },
    },
  };
}

// 오늘의 복습 추천: 약점 태그가 기록된 게임을 최근 플레이 순으로 돌려준다.
export function reviewRecommendations(games, meta) {
  const byId = new Map(games.map((g) => [g.id, g]));
  return Object.entries(meta ?? {})
    .filter(([, m]) => m?.weak)
    .map(([id, m]) => ({ id, title: byId.get(id)?.title ?? id, weak: m.weak, at: m.at ?? '' }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

// 교사용 요약: 복사해 붙여넣을 수 있는 텍스트를 만든다 (서버 없이 기기 안 정보만).
export function teacherSummaryText(games, saved, profileName) {
  const meta = saved?.meta ?? {};
  const summary = dashboardSummary(saved ?? {}, games.length);
  const lines = [
    `프로필: ${profileName || '기본 프로필'}`,
    `플레이한 게임: ${summary.started}/${summary.total} (완료 ${summary.completed})`,
  ];
  for (const game of games) {
    const m = meta[game.id];
    if (!m) continue;
    const weak = cleanWeakTag(m.weak);
    lines.push(
      `- ${game.title}: 진행률 ${m.percent ?? saved[game.id] ?? 0}%, 마지막 플레이 ${m.at ?? '-'}${weak ? `, 약한 유형: ${weak}` : ''}`,
    );
  }
  return lines.join('\n');
}

export function dashboardSummary(saved, totalGames) {
  const meta = saved.meta ?? {};
  const started = Object.keys(meta).length;
  const completed = Object.values(meta).filter((m) => (m.percent ?? 0) >= 100).length;
  return { started, completed, total: totalGames };
}

export function sortByRecent(games, meta) {
  return [...games].sort((a, b) => {
    const atA = meta?.[a.id]?.at ?? '';
    const atB = meta?.[b.id]?.at ?? '';
    if (atA && atB) return atB.localeCompare(atA);
    if (atA) return -1;
    if (atB) return 1;
    return 0;
  });
}

export function progressLabel(percent) {
  if (!percent || percent <= 0) return '';
  if (percent >= 100) return '완료했어요!';
  return `진행률 ${percent}%`;
}

export function clearHubProgress(storage) {
  try { storage.removeItem(STORAGE_KEY); } catch { /* 무시 */ }
}
