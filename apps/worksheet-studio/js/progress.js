// 허브 진도 보고 (스위트 공용 모듈 스냅샷).
// 게임은 허브로 돌아가는 링크에 ?progress=<id>:<0-100>을 붙여 완료 상태를 돌려준다.
// 허브는 이 파라미터를 읽어 카드 진행률을 표시한다 (설계 §12 확장 방식).

export function parseProgressParam(search) {
  const params = new URLSearchParams(search ?? '');
  const raw = params.get('progress');
  if (!raw) return null;
  const sep = raw.lastIndexOf(':');
  if (sep <= 0) return null;
  const id = raw.slice(0, sep);
  const percent = Number(raw.slice(sep + 1));
  if (!/^[a-z0-9-]+$/.test(id)) return null;
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return null;
  return { id, percent: Math.round(percent) };
}

export function progressFromUrl(url = globalThis.location?.search ?? '') {
  return parseProgressParam(url);
}

// 약점 태그: 게임이 허브 링크에 ?weak=<id>:<tag>를 붙여 보낸다 (예: 오답 최다 유형, 모르는 카드 덱).
// 태그는 영문 소문자·숫자·한글·하이픈만 허용하고 24자 이하로 제한한다.
export function parseWeakParam(search) {
  const params = new URLSearchParams(search ?? '');
  const raw = params.get('weak');
  if (!raw) return null;
  const sep = raw.lastIndexOf(':');
  if (sep <= 0) return null;
  const id = raw.slice(0, sep);
  const tag = raw.slice(sep + 1);
  if (!/^[a-z0-9-]+$/.test(id)) return null;
  if (!tag || tag.length > 24 || !/^[a-z0-9가-힣-]+$/.test(tag)) return null;
  return { id, tag };
}

export function weakFromUrl(url = globalThis.location?.search ?? '') {
  return parseWeakParam(url);
}

export function reportWeak(id, tag) {
  if (!tag || typeof tag !== 'string') return;
  const clean = tag.trim().slice(0, 24);
  if (!/^[a-z0-9가-힣-]+$/.test(clean) || !/^[a-z0-9-]+$/.test(id)) return;
  for (const link of hubLinks()) {
    try {
      const url = new URL(link.href);
      url.searchParams.set('weak', `${id}:${clean}`);
      link.href = url.toString();
    } catch {
      // 잘못된 href는 무시
    }
  }
}

function hubLinks() {
  return document.querySelectorAll('a[href*="education-hub"], a[href^="../../"]');
}

export function reportProgress(id, percent) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  for (const link of hubLinks()) {
    try {
      const url = new URL(link.href);
      url.searchParams.set('progress', `${id}:${p}`);
      link.href = url.toString();
    } catch {
      // 잘못된 href는 무시
    }
  }
}

export function reportComplete(id) {
  reportProgress(id, 100);
}
