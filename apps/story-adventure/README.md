# 분기 스토리 어드벤처 (story-adventure)

선택할 때마다 전개가 갈리는 이야기 2편을 읽는 어드벤처입니다. 읽은 길은 기록되며, 다른 선택지로 다른 재미를 볼 수 있습니다.

- 배포 URL: https://wbmaker2.github.io/story-adventure/
- 수록작: 숲속 친구 구출 대작전, 등대섬의 비밀 편지 (스토리 팩 스키마 v1)
- 저장 키: `story-adventure:v1` (완독 표시, 마지막으로 읽은 길)
- 공통 엔진: `js/shared/` 스냅샷 `shared v1.0`; 스토리 플레이어는 `js/story-engine.js` (이후 G10 내러티브 재사용 예정)

## 실행·테스트

```bash
node --test          # 스토리 그래프 검증·플레이어 테스트 (끊긴 링크·도달 불가·순환 검출)
python3 -m http.server 8000
```
