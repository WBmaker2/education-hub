// G07 몬테카를로 원주율 시뮬레이션.
// 단위 정사각형 [0,1]×[0,1]에 무작위 점을 찍어 반지름 1인 사분원 안에 든 비율 × 4 = π 추정값.
// simulateBounces는 난수 2개를 써서 점(x,y)을 만들고 "원 안이면 1, 아니면 0"을 반환한다 (결정적).

export const PARAM_LIMITS = {
  speed: [1, 50],
  angleDeg: [0, 90],
  lengthM: [0.1, 3],
  freqHz: [0.1, 5],
  wavelengthM: [0.1, 5],
};

export function validateParams(params) {
  const errors = [];
  for (const [key, [min, max]] of Object.entries(PARAM_LIMITS)) {
    if (!(key in params)) continue;
    const v = params[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
      errors.push(`${key}는 ${min}~${max} 범위여야 합니다.`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/** rng()∈[0,1) 시드 난수로 표본 hits를 만든다. 결정적이다. */
export function simulateBounces(rng, count = 2000) {
  const samples = [];
  for (let i = 0; i < count; i++) {
    const x = rng();
    const y = rng();
    samples.push(x * x + y * y <= 1 ? 1 : 0);
  }
  return samples;
}

export function estimatePi(samples) {
  if (samples.length === 0) return 0;
  const inside = samples.filter((v) => v === 1).length;
  return (4 * inside) / samples.length;
}
