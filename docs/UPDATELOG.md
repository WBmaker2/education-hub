# 업데이트 내역

## 2026-12-11

- 오늘의 복습(게임이 보낸 약점 태그)·교사 요약 복사 추가, 약점 태그 수신, 서비스워커 설치 캐시·옛 캐시 정리, 공통 코드 shared v1.2 동기화 (앱 매니페스트 링크 정리 포함)

- 원격 정리 완료: 세부 프로그램 원격 레포 10종 삭제 (GitHub), 로컬 백업 _legacy-repos-backup은 보관 유지

- 단일 레포 통합: 세부 프로그램 10종을 `apps/<id>/`로 이전, 외부 URL은 허브 하나로 통일 (게임 내용과 저장 키 유지)

## 2026-12-10

- UI 토큰·상태 통일 반영 (간격/텍스트/라인 토큰, 버튼·폼 포커스 상태, color-scheme light)

- 프로그램별 개선 후속(P09~P18) 배선 완료: 덱 목표·필터, 팩 삭제·정렬, 추세 질문·겹쳐 보기, 박자 패턴 재생, 이해 질문·미니 에디터, 표 복사·기록, 퍼즐 이유 설명, 중첩 반복·힌트 표시, G10 연도/좌표 표시

- 프로그램별 개선(P01~P18) 반영: 약수 팩 플레이 연결, 비교 미션 질문, 간격 반복, FPS 측정, 반복 UI·실행 멈춤, 허브 경로·계속하기·즐겨찾기, 오답 추천, 콘텐츠 확장

- 2주 스프린트 반영: 다중 프로필·진도 입출력(허브), PWA 업데이트 배너·설치 안내, 공통 코드 동기화

- 단기·중기 개선 반영: 공통 코드 동기화, PWA 캐시 정책, (게임별) 콘텐츠 확장·아카이브 메타데이터

- PWA 오프라인 설치 지원 추가
- 게임 진도 표시: 게임이 URL 파라미터로 돌려준 진행률을 카드에 표시
- 아카이브 등록부(`scripts/check-all.mjs`)와 스위트 `docs/ARCHIVE_REGISTRY.md` 준비


## 2026-12-09

- 허브 개설: 게임 카드 10종(수학 아레나 배틀 연결 완료, 나머지 9종 준비 중) 표시
- 과목·학년·유형 필터와 업데이트 내역 모달 추가
- 배포 완료: https://wbmaker2.github.io/education-hub/
- G02 어휘·독해 플래시카드 연결 완료: https://wbmaker2.github.io/flashcards/
- G03 교과서 워크시트 스튜디오 연결 완료 (Phase 1 완료): https://wbmaker2.github.io/worksheet-studio/
- G04 데이터 탐정 통계 놀이 연결 완료: https://wbmaker2.github.io/data-detective/
- G05 리듬 수학 게임 연결 완료 (Phase 2 완료): https://wbmaker2.github.io/rhythm-math/
- G06 분기 스토리 어드벤처 연결 완료: https://wbmaker2.github.io/story-adventure/
- 공통 코드 백포트 완료: 스토리 플레이어 엔진(`js/story-engine.js`)을 shared v1.1로 승격해 G10·G06에 복제 (버전 표기: 각 레포 js/shared/VERSION.txt)
- G07 가상 과학 실험실 연결 완료 (Phase 3 완료): https://wbmaker2.github.io/science-lab/
- G08 퍼즐 메이커 스튜디오 연결 완료: https://wbmaker2.github.io/puzzle-maker/
- G09 코딩 미니게임 놀이터 연결 완료 (Phase 4 완료): https://wbmaker2.github.io/coding-playground/
- G10 3D 역사·지리 탐험 연결 완료 (Phase 5 완료, 전 게임 연결): https://wbmaker2.github.io/history-3d-explorer/
