# 교육 게임 허브 (education-hub)

교육용 게임 10종과 허브를 하나의 레포에서 관리합니다. 각 게임은 `apps/<id>/` 폴더에 있고, 허브 카드에서 바로 실행합니다.

- 배포 URL: https://wbmaker2.github.io/education-hub/
- 게임 등록부: `data/games.json` (게임 배포가 끝날 때마다 해당 항목만 갱신)
- 상태 전이: `planned`(준비 중) → `in-dev` → `live`

## 구조

- 허브 본체: 루트(index.html, data/games.json)
- 게임 10종: `apps/<id>/` (각 폴더가 독립 실행, 루트 sw.js가 오프라인 캐시 전담)
- 테스트: `npm test` (허브+앱 전체)

## 실행·테스트

```bash
# tests
node --test

# 로컬 확인 (브라우저에서 이 폴더를 서빙)
python3 -m http.server 8000

# 배포 후 링크 점검
node scripts/check-links.mjs
```

## 배포

GitHub Pages: Settings → Pages에서 배포 브랜치를 `main`(/root)으로 설정합니다.
