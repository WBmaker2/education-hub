# 리듬 수학 게임 (rhythm-math)

WebAudio 박자에 맞춰 답하고, 타이밍 등급(PERFECT/GOOD/OK)으로 보너스를 받는 수학 게임입니다.

- 배포 URL: https://wbmaker2.github.io/rhythm-math/
- 속도 BPM 90/110/130, 난이도 1~3단계, 한 판 10문제
- 소리 지연 보정: 박자를 두드려 기기 지연을 재서 판정에 보상합니다 (`docs/AUDIO_QA.md` 참고)
- 저장 키: `rhythm-math:v1` (최고 기록, 보정값)
- 공통 엔진: `js/shared/` 스냅샷 `shared v1.0`, 문제 생성은 수학 아레나 로직 복사본

## 실행·테스트

```bash
node --test          # 타이밍 판정·보정·문제 생성 테스트
python3 -m http.server 8000
```

소리를 켜고 플레이하세요. 박자 점 4개가 현재 박자를 표시합니다.
