# 어휘·독해 플래시카드 (flashcards)

카드 뒤집기 학습, 단어–뜻 짝 맞추기, 뜻 맞히기 퀴즈 세 가지 모드로 어휘를 익히는 게임입니다.

- 배포 URL: https://wbmaker2.github.io/flashcards/
- 덱 팩: `content/packs/` (초등 어휘 24장 · 영단어 24장 · 사자성어 16장, 카드 스키마 v1)
- 저장 키: `flashcards:v1` (덱별 아는 카드, 모드별 최고 기록). 저장할 수 없으면 메모리 모드로 동작합니다.
- 공통 엔진: `js/shared/` 스냅샷 `shared v1.0` (수학 아레나와 동일 스냅샷)

## 실행·테스트

```bash
node --test                     # 단위 테스트 (덱 로직·팩 스키마·실제 팩 파일)
npm run validate-packs          # content/packs 전 팩 대량 검증
python3 -m http.server 8000     # 로컬 확인
```

## 덱 추가 방법

`content/packs/`에 스키마 v1 JSON(`front/back/hint` 필수, `example` 선택)을 넣고
`js/app.js`의 `DECK_FILES`에 파일을 추가하면 됩니다. 커밋 전 `validate-packs` 통과가 기준입니다.
