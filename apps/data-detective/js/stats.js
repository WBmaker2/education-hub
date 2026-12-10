// G04 통계 계산 (순수 함수). 차트·미션·자유 실험실이 함께 쓴다.

export function validateData(data) {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('데이터가 없습니다: 항목을 1개 이상 입력하세요.');
  }
  for (const [i, d] of data.entries()) {
    if (!d || typeof d.label !== 'string' || d.label.trim() === '') {
      throw new Error(`label이 비어 있습니다 (항목 ${i + 1}).`);
    }
    if (typeof d.value !== 'number' || !Number.isFinite(d.value) || d.value < 0) {
      throw new Error(`값이 올바르지 않습니다 (항목 ${i + 1}: ${d.label}). 0 이상의 숫자를 입력하세요.`);
    }
  }
  return true;
}

export function surveyTemplate() {
  return [
    { label: '아침밥', value: 0 },
    { label: '점심밥', value: 0 },
    { label: '운동', value: 0 },
    { label: '독서', value: 0 },
    { label: '숙제', value: 0 },
  ];
}

export function summarize(data) {
  validateData(data);
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const max = data.reduce((best, d) => (d.value > best.value ? d : best), data[0]);
  const min = data.reduce((best, d) => (d.value < best.value ? d : best), data[0]);
  return {
    count: data.length,
    total,
    mean: total / data.length,
    max: { ...max },
    min: { ...min },
    range: max.value - min.value,
  };
}
