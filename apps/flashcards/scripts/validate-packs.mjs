// 콘텐츠 팩 대량 검증 파이프라인: content/packs 의 전 팩을 스키마 v1으로 검증한다.
// 사용: npm run validate-packs  (하나라도 실패하면 exit 1)
import { readFile, readdir } from 'node:fs/promises';
import { validateCardPack } from '../js/card-pack.js';

const dir = new URL('../content/packs/', import.meta.url);
const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();

let failed = 0;
let totalCards = 0;
for (const file of files) {
  const pack = JSON.parse(await readFile(new URL(file, dir), 'utf8'));
  const { ok, errors } = validateCardPack(pack);
  if (ok) {
    totalCards += pack.cards.length;
    console.log(`OK   ${file} — ${pack.title} ${pack.cards.length}장`);
  } else {
    failed += 1;
    for (const e of errors) console.log(`FAIL ${file} — ${e}`);
  }
}
console.log(`팩 ${files.length}개, 카드 ${totalCards}장, 실패 팩 ${failed}개`);
process.exit(failed > 0 ? 1 : 0);
