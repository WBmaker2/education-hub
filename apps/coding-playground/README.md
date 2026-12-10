# 코딩 미니게임 놀이터 (coding-playground)

블록을 조립해 로봇을 움직여 별을 모으는 코딩 미션 3종입니다.

- 배포 URL: https://wbmaker2.github.io/coding-playground/
- 블록: 앞으로 가기, 왼쪽/오른쪽 돌기, 반복하기(횟수 선택), 앞이 비었으면(조건)
- 미션 팩: `content/packs/missions.json` (미션 3종 + 예시 해법 + 단계별 힌트)
- 인터프리터: `js/interpreter.js` (순수 함수, 최대 500단계 제한)
- 저장 키: `coding-playground:v1` (미션별 프로그램, 완료 기록)
- 공통 엔진: `js/shared/` 스냅샷 `shared v1.0`

## 실행·테스트

```bash
node --test          # 인터프리터·미션 팩 검증 테스트
python3 -m http.server 8000
```

힌트는 단계별로 열립니다. 만든 프로그램은 미션마다 브라우저에 저장되어 다시 열면 이어서 고칠 수 있습니다.
