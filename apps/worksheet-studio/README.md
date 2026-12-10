# 교과서 워크시트 스튜디오 (worksheet-studio)

문항 팩을 고르거나 문항 텍스트를 붙여 넣으면 인쇄용 워크시트(A4)와 정답지를 만드는 도구입니다.

- 배포 URL: https://wbmaker2.github.io/worksheet-studio/
- 내장 팩: `content/packs/` (큰 수 덧셈·뺄셈 12문항, 소수 연산 12문항, 어휘 뜻 쓰기 12문항)
- 직접 입력 변환 형식: 한 줄에 `문제 | 정답 | 해설` (해설 생략 가능)
- 교사 검수 체크리스트: `docs/TEACHER_CHECKLIST.md` (앱 안 체크박스도 같은 항목, 브라우저에 저장)
- 저장 키: `worksheet-studio:v1`

## 실행·테스트

```bash
node --test          # 단위 테스트 (파싱·생성·팩 스키마·정답 재계산)
python3 -m http.server 8000
```

인쇄는 미리보기에서 "인쇄하기"를 누르면 되며, 설정 화면은 인쇄되지 않습니다. 정답지는 마지막 페이지로 분리됩니다.
