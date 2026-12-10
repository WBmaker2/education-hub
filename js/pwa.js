// PWA 서비스 워커 등록 헬퍼 (스위트 공용 모듈 스냅샷).
// 각 레포의 sw.js를 등록한다. 등록 실패(비보안 컨텍스트 등)는 게임 동작에 영향 없음.

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  const register = () => navigator.serviceWorker
    .register('sw.js')
    .then((reg) => {
      if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      return reg;
    })
    .catch(() => null);
  // 페이지 로드가 끝난 뒤 등록해 첫 화면을 방해하지 않는다.
  if (document.readyState === 'complete') return register();
  return new Promise((resolve) => {
    globalThis.addEventListener('load', () => resolve(register()), { once: true });
  });
}
