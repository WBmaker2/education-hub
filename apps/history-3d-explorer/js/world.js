// G10 역사·지리 탐험 — 월드 데이터와 이동 로직 (순수 함수).
// 렌더링(three.js)은 app.js가 담당하고, 좌표·탐험 판정은 여기서 계산한다.
// 지형 높이: heightAt(x,z) — 삼각 함수로 만든 완만한 언덕 (지형 생성과 지표 판정이 공유).

import { validateStoryPack } from './shared/story-engine.js';

export function heightAt(x, z) {
  return Math.sin(x * 0.045) * Math.cos(z * 0.05) * 2.2
    + Math.sin((x + z) * 0.021) * 1.6
    + Math.cos(x * 0.11 - z * 0.07) * 0.5;
}

export function createWorldState(pack) {
  return {
    pack,
    pos: { x: -34, z: 0, y: heightAt(-34, 0) },
    yawDeg: 90,
    visited: new Set(),
    distance: 0,
  };
}

export function turnWorld(state, deg) {
  return { ...state, yawDeg: ((state.yawDeg + deg) % 360 + 360) % 360 };
}

export function moveWorld(state, steps = 1) {
  const rad = (state.yawDeg * Math.PI) / 180;
  const x = state.pos.x + Math.sin(rad) * steps;
  const z = state.pos.z + Math.cos(rad) * steps;
  return {
    ...state,
    pos: { x, z, y: heightAt(x, z) },
    distance: state.distance + Math.abs(steps),
    visited: new Set(state.visited),
  };
}

export function nearestLandmark(landmarks, pos) {
  let best = null;
  for (const lm of landmarks) {
    const d = Math.hypot(lm.x - pos.x, lm.z - pos.z);
    if (!best || d < best.distance) best = { ...lm, distance: d };
  }
  return best;
}

export function totalDistance(state) {
  return state.distance;
}

export function validateWorldPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { ok: false, errors: ['팩이 객체가 아닙니다.'] };
  if (pack.schemaVersion !== 1) errors.push('schemaVersion은 1이어야 합니다.');
  if (!pack.id) errors.push('id가 없습니다.');
  if (!pack.title) errors.push('title이 없습니다.');
  if (!Array.isArray(pack.landmarks) || pack.landmarks.length === 0) {
    errors.push('landmarks가 비어 있습니다.');
  } else {
    const ids = new Set();
    for (const [i, lm] of pack.landmarks.entries()) {
      const at = `landmarks[${i}](${lm?.id ?? '?'})`;
      if (!lm?.id) errors.push(`${at}: id가 없습니다.`);
      else if (ids.has(lm.id)) errors.push(`${at}: 중복 id입니다.`);
      else ids.add(lm.id);
      if (!lm.name) errors.push(`${at}: name이 없습니다.`);
      if (!Number.isFinite(lm.x) || !Number.isFinite(lm.z)) errors.push(`${at}: 좌표(x,z)가 숫자가 아닙니다.`);
      if (!lm.description) errors.push(`${at}: description이 없습니다.`);
    }
  }
  if (pack.story) {
    const v = validateStoryPack(pack.story);
    for (const e of v.errors) errors.push(`story: ${e}`);
  } else {
    errors.push('story가 없습니다.');
  }
  return { ok: errors.length === 0, errors };
}
