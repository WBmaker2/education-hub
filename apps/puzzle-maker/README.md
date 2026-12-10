# 퍼즐 메이커 스튜디오 (puzzle-maker)

상자를 밀어 목표에 맞추는 퍼즐을 풀고, 나만의 레벨을 만들어 BFS 솔버로 검증·저장할 수 있습니다.

- 배포 URL: https://wbmaker2.github.io/puzzle-maker/
- 내장 팩: `content/packs/levels.json` (기본 레벨 3종)
- 솔버: `js/puzzle-logic.js`의 BFS — 풀 수 없는 레벨은 저장 전에 걸러 냅니다
- 저장 키: `puzzle-maker:v1` (레벨별 최고 이동 수, 만든 레벨)
- 공통 엔진: `js/shared/` 스냅샷 `shared v1.0`

## 실행·테스트

```bash
node --test          # 파서·검증·솔버·팩 테스트
python3 -m http.server 8000
```

방향키(WASD 포함)와 화면 버튼으로 조작합니다. 힌트는 현재 상태에서 최적의 다음 이동을 알려 줍니다.
