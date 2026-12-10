# 데이터 탐정 통계 놀이 (data-detective)

그래프를 읽고 합계·평균·최대·최소를 추리하는 미션 게임과, 내 데이터를 입력해 실시간 차트를 만드는 자유 실험실입니다.

- 배포 URL: https://wbmaker2.github.io/data-detective/
- 미션 팩: `content/packs/missions.json` (미션 3종: 과일 투표, 날씨 일기, 도서 대출)
- 차트 모듈: `js/chart.js` (의존성 없는 SVG 막대·원 그래프. 이후 과학 실험실의 실험 기록 그래프로 재사용 예정)
- 저장 키: `data-detective:v1` (완료 미션, 최고 점수, 자유 실험실 데이터)
- 공통 엔진: `js/shared/` 스냅샷 `shared v1.0`

## 실행·테스트

```bash
node --test          # 통계·차트·미션 문항·팩 스키마 테스트
python3 -m http.server 8000
```

미션 데이터는 항목 4개 이상, 평균이 정수여야 합니다(팩 검증에서 확인). 그래프는 "표로 보기"로 같은 데이터를 표 형태로도 볼 수 있습니다.
