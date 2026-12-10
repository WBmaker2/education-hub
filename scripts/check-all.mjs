// 스위트 전체 URL 점검: 허브 + 게임 10종. 하나라도 실패하면 exit 1.
// 사용: node scripts/check-all.mjs
import { readFile } from 'node:fs/promises';

const data = JSON.parse(await readFile(new URL('../data/games.json', import.meta.url), 'utf8'));
const BASE = 'https://wbmaker2.github.io/education-hub/';
const urls = [
  { label: '허브', url: BASE },
  ...data.games.filter((g) => g.status === 'live').map((g) => ({
    label: g.title,
    url: g.url.startsWith('http') ? g.url : new URL(g.url, BASE).toString(),
  })),
];

let failed = 0;
for (const item of urls) {
  try {
    const res = await fetch(item.url, { redirect: 'follow' });
    console.log(`${res.ok ? 'OK  ' : 'FAIL'} ${res.status} ${item.label} — ${item.url}`);
    if (!res.ok) failed += 1;
  } catch (err) {
    failed += 1;
    console.log(`FAIL ${item.label} — ${item.url} (${err.message})`);
  }
}
console.log(`점검 ${urls.length}건, 실패 ${failed}건`);
process.exit(failed > 0 ? 1 : 0);
