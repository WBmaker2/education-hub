# 3D 역사·지리 탐험 (history-3d-explorer)

3D 공간을 돌아다니며 장소마다 역사·지리 이야기를 여는 탐험 게임입니다. 한강을 따라 여섯 곳을 방문하면 편지 이야기가 완성됩니다.

- 배포 URL: https://wbmaker2.github.io/history-3d-explorer/
- 조작: WASD·방향키·화면 버튼으로 이동, 마우스 드래그로 둘러보기. 장소에 가까이 가면 이야기가 열립니다
- 월드·스토리 팩: `content/packs/han-river.json` (랜드마크 6곳 + 분기 스토리)
- 3D 엔진: Three.js r187을 `vendor/three.module.js`로 포함 (CDN 없음, `vendor/README.md` 참고)
- 공통 엔진: `js/shared/` 스냅샷 `shared v1.1` (스토리 플레이어를 G06에서 승격해 백포트 완료)
- 저장 키: `history-3d-explorer:v1` (방문한 장소·위치·이동 거리)
- 성능 예산: `docs/PERFORMANCE.md`

## 실행·테스트

```bash
node --test          # 월드·스토리 팩 검증 테스트
python3 -m http.server 8000
```

WebGL을 쓸 수 없는 기기에서는 3D 화면 대신 장소 목록과 이야기로 탐험할 수 있습니다.
