# 코딩 미니게임 놀이터 설계 요약

원본 설계 문서: 스위트 루트 `education-suite-plan.md` §3 G09, §9.1(인터프리터 테스트).

- 블록 인터프리터: forward/turnLeft/turnRight + repeat(n) + ifFrontClear, 중첩 가능, 최대 500단계
- 미션 판정: 목표 도달 + 별 전부 수집. 팩 검증에서 예시 해법이 실제로 풀리는지 확인
- 힌트는 미리 만든 단계별 힌트 데이터로 제공 (런타임 생성 없음)
- 프로그램은 미션별로 `coding-playground:v1`에 저장
