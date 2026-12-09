# 교육 게임 허브 (education-hub)

교육용 게임 10종을 한곳에 모아 보여 주는 허브 페이지입니다. 게임 자체는 포함하지 않고 각 게임의 배포 URL로 연결합니다.

- 배포 URL: https://wbmaker2.github.io/education-hub/
- 게임 등록부: `data/games.json` (게임 배포가 끝날 때마다 해당 항목만 갱신)
- 상태 전이: `planned`(준비 중) → `in-dev` → `live`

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
