// 허브 다중 프로필 (공용 태블릿 대응).
// 프로필은 이름이 아니라 별명/번호로 만들고, 실명 입력은 권장하지 않는다.
// 키 규약:
//   education-hub:profiles        [{id, name, createdAt}]
//   education-hub:current-profile  현재 프로필 id (문자열)
//   education-hub:profile:<id>     프로필별 진도 JSON (hub-progress 형식)
//   education-hub:v1               구형식 (마이그레이션 원본)

const PROFILES_KEY = 'education-hub:profiles';
const CURRENT_KEY = 'education-hub:current-profile';
const LEGACY_KEY = 'education-hub:v1';

function safeGet(storage, key) {
  try { return storage.getItem(key); } catch { return null; }
}
function safeSet(storage, key, value) {
  try { storage.setItem(key, value); return true; } catch { return false; }
}
function safeRemove(storage, key) {
  try { storage.removeItem(key); } catch { /* 무시 */ }
}

export function listProfiles(storage) {
  try {
    const raw = safeGet(storage, PROFILES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveProfiles(storage, list) {
  safeSet(storage, PROFILES_KEY, JSON.stringify(list));
}

export function createProfile(storage, name) {
  const clean = String(name ?? '').trim().slice(0, 20) || '프로필';
  const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const profile = { id, name: clean, createdAt: new Date().toISOString().slice(0, 10) };
  const list = [...listProfiles(storage), profile];
  saveProfiles(storage, list);
  safeSet(storage, `education-hub:profile:${id}`, JSON.stringify({}));
  return profile;
}

export function selectProfile(storage, id) {
  safeSet(storage, CURRENT_KEY, id);
}

export function currentProfileId(storage) {
  return safeGet(storage, CURRENT_KEY);
}

export function deleteProfile(storage, id) {
  saveProfiles(storage, listProfiles(storage).filter((p) => p.id !== id));
  safeRemove(storage, `education-hub:profile:${id}`);
  if (currentProfileId(storage) === id) safeRemove(storage, CURRENT_KEY);
}

export function profileStorageKey(id) {
  return `education-hub:profile:${id}`;
}

export function loadProfileProgress(storage, id) {
  try {
    const raw = safeGet(storage, profileStorageKey(id));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveProfileProgress(storage, id, data) {
  safeSet(storage, profileStorageKey(id), JSON.stringify(data));
}

export function exportProgress(storage, id) {
  return JSON.stringify(loadProfileProgress(storage, id), null, 2);
}

export function importProgress(storage, id, jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(String(jsonText ?? ''));
  } catch {
    return { ok: false, errors: ['JSON 형식이 아닙니다.'] };
  }
  const errors = [];
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errors: ['진도 데이터가 객체가 아닙니다.'] };
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (key === 'meta') continue;
    if (!/^[a-z0-9-]+$/.test(key)) errors.push(`잘못된 게임 id입니다: ${key}`);
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
      errors.push(`${key}의 진행률이 올바르지 않습니다.`);
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  saveProfileProgress(storage, id, parsed);
  return { ok: true, errors: [] };
}

export function migrateLegacy(storage) {
  const raw = safeGet(storage, LEGACY_KEY);
  if (!raw) return false;
  const profiles = listProfiles(storage);
  if (profiles.length > 0) return false;
  let legacy;
  try { legacy = JSON.parse(raw); } catch { return false; }
  if (!legacy || Object.keys(legacy).length === 0) return false;
  const profile = createProfile(storage, '기본 프로필');
  saveProfileProgress(storage, profile.id, legacy);
  selectProfile(storage, profile.id);
  return true;
}
