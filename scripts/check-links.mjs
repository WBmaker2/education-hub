// 배포 후 점검: games.json의 live URL 전수 응답 확인. 하나라도 실패하면 exit 1.
import { readFile } from 'node:fs/promises';

const data = JSON.parse(await readFile(new URL('../data/games.json', import.meta.url), 'utf8'));
const BASE = 'https://wbmaker2.github.io/education-hub/';
const live = data.games.filter((g) => g.status === 'live');

let failed = 0;
for (const game of live) {
  try {
    const url = game.url.startsWith('http') ? game.url : new URL(game.url, BASE).toString();
    const res = await fetch(url, { redirect: 'follow' });
    console.log(`${res.ok ? 'OK  ' : 'FAIL'} ${res.status} ${game.url}`);
    if (!res.ok) failed += 1;
  } catch (err) {
    failed += 1;
    console.log(`FAIL ${game.url} (${err.message})`);
  }
}
console.log(`점검 ${live.length}건, 실패 ${failed}건`);
process.exit(failed > 0 ? 1 : 0);
