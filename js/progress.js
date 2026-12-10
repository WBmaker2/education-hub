// 허브 진도 파서 (스위트 공용 모듈 스냅샷). ?progress=<id>:<0-100>을 읽는다.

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
