// PWA 서비스 워커 등록 + 업데이트/설치 안내 (스위트 공용 모듈 스냅샷).
// 각 레포는 initPwa() 한 줄로 연결한다. 정책: docs/PWA_POLICY.md (스위트 루트)

export function registerServiceWorker({ onUpdateReady } = {}) {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  const register = () => navigator.serviceWorker
    .register('../../sw.js', { scope: '../../' })
    .then((reg) => {
      const watch = (worker) => {
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            onUpdateReady?.();
          }
        });
      };
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        onUpdateReady?.();
      }
      reg.addEventListener('updatefound', () => {
        if (reg.installing) watch(reg.installing);
      });
      return reg;
    })
    .catch(() => null);
  // 페이지 로드가 끝난 뒤 등록해 첫 화면을 방해하지 않는다.
  if (document.readyState === 'complete') return register();
  return new Promise((resolve) => {
    globalThis.addEventListener('load', () => resolve(register()), { once: true });
  });
}

function ensureStyle() {
  if (document.getElementById('pwa-style')) return;
  const style = document.createElement('style');
  style.id = 'pwa-style';
  style.textContent = `
.pwa-banner{position:sticky;top:0;z-index:50;display:flex;gap:.6rem;align-items:center;justify-content:space-between;
background:#111;color:#fff;padding:.7rem 1rem;font:700 15px/1.4 system-ui,sans-serif}
.pwa-banner[hidden]{display:none}
.pwa-banner button{font:inherit;font-weight:700;min-height:44px;padding:.45rem 1rem;border-radius:999px;
border:2px solid #fff;background:#e4002b;color:#fff;cursor:pointer}
.pwa-banner button[data-close]{background:transparent}
.pwa-install-btn{position:fixed;right:1rem;bottom:1rem;z-index:50;font:700 15px system-ui,sans-serif;
min-height:48px;padding:.65rem 1.2rem;border-radius:999px;border:2px solid #111;background:#e4002b;color:#fff;cursor:pointer}
.pwa-install-btn[hidden]{display:none}
@media (prefers-reduced-motion: reduce){.pwa-banner,.pwa-install-btn{transition:none}}
`;
  document.head.append(style);
}

export function showUpdateBanner(message = '새 버전이 준비됐습니다. 새로고침하면 최신 내용으로 바뀝니다.') {
  ensureStyle();
  let banner = document.getElementById('pwa-update-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'pwa-update-banner';
    banner.className = 'pwa-banner';
    banner.setAttribute('role', 'status');
    banner.innerHTML = '<span></span><span><button type="button" data-refresh>새로고침</button> <button type="button" data-close aria-label="안내 닫기">닫기</button></span>';
    document.body.prepend(banner);
    banner.querySelector('[data-close]').addEventListener('click', () => { banner.hidden = true; });
    banner.querySelector('[data-refresh]').addEventListener('click', async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      } catch { /* 무시 */ }
      globalThis.location.reload();
    });
  }
  banner.querySelector('span').textContent = message;
  banner.hidden = false;
  return banner;
}

let deferredInstall = null;

export function setupInstallPrompt() {
  ensureStyle();
  globalThis.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstall = event;
    let btn = document.getElementById('pwa-install');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'pwa-install';
      btn.type = 'button';
      btn.className = 'pwa-install-btn';
      btn.textContent = '이 기기에 설치';
      document.body.append(btn);
    }
    btn.hidden = false;
    btn.onclick = async () => {
      if (!deferredInstall) return;
      deferredInstall.prompt();
      await deferredInstall.userChoice.catch(() => null);
      btn.hidden = true;
      deferredInstall = null;
    };
  });
}

export function initPwa() {
  setupInstallPrompt();
  return registerServiceWorker({ onUpdateReady: () => showUpdateBanner() });
}
