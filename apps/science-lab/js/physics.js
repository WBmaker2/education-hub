// G07 가상 과학 실험실 — 물리 공식 (순수 함수). 단위 테스트로 검증한다.
// 중력가속도 g = 9.8 m/s² (교과서 기준값)

export const GRAVITY = 9.8;

/** 실험별 교과 단원 매핑(선택 화면 안내·수업 순서용). 키는 탭 id 접미사와 같다. */
export const EXPERIMENT_UNITS = {
  cannon: { title: '포물선 운동', unit: '운동과 힘', grade: '중등' },
  pendulum: { title: '진자 운동', unit: '운동과 힘', grade: '중등' },
  refraction: { title: '빛의 굴절', unit: '빛과 소리', grade: '초등 4~6' },
  wave: { title: '파동', unit: '빛과 소리', grade: '초등 4~6' },
  montecarlo: { title: '무작위 실험(π)', unit: '확률과 통계', grade: '중등' },
};

/** 수업에서 따라가는 권장 순서: 빛과 소리 → 운동과 힘 → 확률. */
export const GUIDED_ORDER = ['refraction', 'wave', 'pendulum', 'cannon', 'montecarlo'];

export function unitForExperiment(id) {
  return EXPERIMENT_UNITS[id] ?? null;
}

function toRad(deg) { return (deg * Math.PI) / 180; }

/** 발사체 위치: 속도·각도로 발사한 물체의 시각 t에서의 (x, y). y는 0 미만으로 내려가지 않는다. */
export function projectilePosition({ speed, angleDeg }, t) {
  if (!(speed >= 0)) throw new Error('속도는 0 이상이어야 합니다.');
  if (!(angleDeg >= 0 && angleDeg <= 90)) throw new Error('발사각은 0~90도여야 합니다.');
  if (!(t >= 0)) throw new Error('시간은 0 이상이어야 합니다.');
  const rad = toRad(angleDeg);
  const vx = speed * Math.cos(rad);
  const vy = speed * Math.sin(rad);
  return {
    x: vx * t,
    y: Math.max(0, vy * t - 0.5 * GRAVITY * t * t),
  };
}

/** 수평 도달 거리: R = v²·sin(2θ) / g */
export function projectileRange({ speed, angleDeg }) {
  if (!(speed >= 0)) throw new Error('속도는 0 이상이어야 합니다.');
  if (!(angleDeg >= 0 && angleDeg <= 90)) throw new Error('발사각은 0~90도여야 합니다.');
  return (speed * speed * Math.sin(2 * toRad(angleDeg))) / GRAVITY;
}

/** 단진자 주기: T = 2π√(L/g). 질량에 무관하다. */
export function pendulumPeriod(lengthM) {
  if (!(lengthM > 0)) throw new Error('길이는 양수여야 합니다.');
  return 2 * Math.PI * Math.sqrt(lengthM / GRAVITY);
}

/** 시간 t에서의 파동 표본: y = sin(2π(x/λ - f·t)). 구간은 화면의 2m 고정 길이다. */
export function waveSamples(freqHz, wavelengthM, t, count = 48, spanM = 2) {
  const samples = [];
  for (let i = 0; i < count; i++) {
    const x = count === 1 ? 0 : (i / (count - 1)) * spanM;
    const y = Math.sin(2 * Math.PI * (x / wavelengthM - freqHz * t));
    samples.push({ x, y });
  }
  return samples;
}

/** 파동의 속도: v = f × λ */
export function waveSpeed(freqHz, wavelengthM) {
  if (!(freqHz >= 0) || !(wavelengthM >= 0)) throw new Error('진동수와 파장은 0 이상이어야 합니다.');
  return freqHz * wavelengthM;
}

/**
 * 스넬 법칙: n1·sin(θ1) = n2·sin(θ2).
 * 전반사면(들어가는 각의 사인 > 1)이면 null을 반환한다.
 */
export function refractionAngle(incidentDeg, n1, n2) {
  if (!(incidentDeg >= 0 && incidentDeg <= 90)) throw new Error('입사각은 0~90도여야 합니다.');
  if (!(n1 > 0) || !(n2 > 0)) throw new Error('굴절률은 양수여야 합니다.');
  const sin2 = (n1 / n2) * Math.sin(toRad(incidentDeg));
  if (sin2 > 1) return null;
  return (Math.asin(sin2) * 180) / Math.PI;
}
