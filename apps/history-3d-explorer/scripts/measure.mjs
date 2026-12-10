// G10 성능 측정 보고서: 벤더 크기·드로우콜 추정·삼각형 예산.
// 사용: node scripts/measure.mjs
import { statSync, readFileSync } from 'node:fs';

const files = ['js/vendor/three.module.js', 'js/vendor/three.core.js', 'js/app.js', 'js/world.js'];
let total = 0;
for (const f of files) {
  const size = statSync(new URL(`../${f}`, import.meta.url)).size;
  total += size;
  console.log(`${f}: ${(size / 1024).toFixed(0)} KB`);
}
console.log(`합계: ${(total / 1024).toFixed(0)} KB`);

// 드로우콜 추정: app.js의 Mesh 생성 횟수 기반 근사 (나무는 26그루 × 2파트)
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const meshCount = (app.match(/new THREE\.Mesh\(/g) || []).length;
console.log(`Mesh 생성 지점: ${meshCount}곳 (실제 드로우콜은 인스턴스 수에 따라 다름)`);
console.log('지형 삼각형: 48×48 격자 = 약 4,600개');
console.log('예산: 드로우콜 60 이하, 픽셀 비율 캡 2 (docs/PERFORMANCE.md)');
