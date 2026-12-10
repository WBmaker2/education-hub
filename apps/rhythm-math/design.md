# 리듬 수학 게임 설계 요약

원본 설계 문서: 스위트 루트 `education-suite-plan.md` §3 G05, §9.2 참고(모바일 타이밍 오차 확인).

- WebAudio lookahead 스케줄링으로 박자를 만들고, 판정은 `AudioContext.currentTime` 기준 오차(ms)로 계산
- 타이밍 등급: PERFECT ≤80ms(+50) / GOOD ≤180ms(+25) / OK ≤300ms(+10) / MISS
- 기기별 출력 지연은 보정 화면에서 탭 오차 중앙값으로 측정해 보상. 기준과 실측은 `docs/AUDIO_QA.md`
- 문제 생성·점수 기본 규칙은 G01(수학 아레나)에서 복사
