// shared v1.0 — localStorage 래퍼. 저장 실패(전용 모드·쿼터 초과 등) 시
// 메모리 맵으로 폴백하고 isPersistent=false로 알려 화면 배너를 띄우게 한다.

export function createStorage(backend) {
  const memory = new Map();
  let persistent = true;

  const resolveBackend = () => {
    if (backend) return backend;
    try {
      const ls = globalThis.localStorage;
      // 접근 가능 여부만 확인 (일부 환경은 접근 자체가 throw)
      const probe = `${backend ?? 'math-arena'}:probe`;
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    } catch {
      return null;
    }
  };

  const store = resolveBackend();

  return {
    get isPersistent() { return persistent && store !== null; },
    get(key, fallback) {
      if (store) {
        try {
          const raw = store.getItem(key);
          if (raw !== null && raw !== undefined) return JSON.parse(raw);
        } catch {
          persistent = false;
        }
      }
      return memory.has(key) ? memory.get(key) : fallback;
    },
    set(key, value) {
      memory.set(key, value);
      if (store) {
        try {
          store.setItem(key, JSON.stringify(value));
        } catch {
          persistent = false;
        }
      }
    },
    remove(key) {
      memory.delete(key);
      try { store?.removeItem(key); } catch { persistent = false; }
    },
  };
}
