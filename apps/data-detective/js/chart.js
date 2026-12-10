// G04 차트 모듈 (의존성 없는 SVG 생성). G07 실험 기록 그래프로 재사용 예정이므로
// 입력 데이터({label, value}[])와 옵션만으로 SVG 문자열을 만든다.
// 사용자 입력 라벨은 반드시 escapeXml로 이스케이프한다.

const PALETTE = ['#e4002b', '#111111', '#005fcc', '#14632f', '#b8860b', '#8a5a2b', '#0f766e', '#9d4e00'];

export function escapeXml(text) {
  return String(text)
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function fmt(n) {
  return Math.round(n * 100) / 100;
}

export function buildBarChart(data, { width = 640, height = 340 } = {}) {
  const maxValue = data.reduce((m, d) => Math.max(m, d.value), 0);
  const padL = 44; const padR = 16; const padT = 28; const padB = 40;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const slot = plotW / Math.max(data.length, 1);
  const barW = Math.min(64, slot * 0.62);
  const baseY = padT + plotH;

  const parts = data.map((d, i) => {
    const h = maxValue > 0 ? (d.value / maxValue) * plotH : 0;
    const x = padL + slot * i + (slot - barW) / 2;
    const y = baseY - h;
    const fill = d.value === maxValue && maxValue > 0 ? PALETTE[0] : PALETTE[1];
    return [
      `<rect class="bar" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(barW)}" height="${fmt(h)}" fill="${fill}"></rect>`,
      `<text x="${fmt(x + barW / 2)}" y="${fmt(y - 6)}" text-anchor="middle" font-size="15" font-weight="700" fill="#111111">${escapeXml(d.value)}</text>`,
      `<text x="${fmt(x + barW / 2)}" y="${fmt(baseY + 22)}" text-anchor="middle" font-size="14" fill="#111111">${escapeXml(d.label)}</text>`,
    ].join('');
  });

  const summary = data.map((d) => `${d.label} ${d.value}`).join(', ');
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="막대 그래프: ${escapeXml(summary)}">`
    + `<title>막대 그래프 — ${escapeXml(summary)}</title>`
    + `<line x1="${padL}" x2="${width - padR}" y1="${baseY}" y2="${baseY}" stroke="#111111" stroke-width="2"></line>`
    + parts.join('') + '</svg>';
}

export function buildGroupedBarChart(datasets, { width = 640, height = 340 } = {}) {
  const labels = [...new Set(datasets.flatMap((ds) => ds.data.map((d) => d.label)))];
  const allValues = datasets.flatMap((ds) => ds.data.map((d) => d.value));
  const maxValue = Math.max(0, ...allValues);
  const padL = 44; const padR = 16; const padT = 32; const padB = 40;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const baseY = padT + plotH;
  const slot = plotW / Math.max(labels.length, 1);
  const groupW = slot * 0.7;
  const barW = groupW / Math.max(datasets.length, 1);
  const parts = [];
  labels.forEach((label, li) => {
    datasets.forEach((ds, di) => {
      const row = ds.data.find((d) => d.label === label);
      const v = row?.value ?? 0;
      const h = maxValue > 0 ? (v / maxValue) * plotH : 0;
      const x = padL + slot * li + (groupW - barW * datasets.length) / 2 + di * barW;
      const y = baseY - h;
      parts.push(`<rect class="bar" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(barW - 2)}" height="${fmt(h)}" fill="${PALETTE[di % PALETTE.length]}"></rect>`);
      parts.push(`<text x="${fmt(x + barW / 2)}" y="${fmt(y - 5)}" text-anchor="middle" font-size="12" font-weight="700" fill="#111111">${escapeXml(v)}</text>`);
    });
    parts.push(`<text x="${fmt(padL + slot * li + slot / 2)}" y="${fmt(baseY + 22)}" text-anchor="middle" font-size="14" fill="#111111">${escapeXml(label)}</text>`);
  });
  const legend = datasets.map((ds, di) =>
    `<rect x="${padL + di * 90}" y="6" width="14" height="14" fill="${PALETTE[di % PALETTE.length]}"></rect><text x="${padL + di * 90 + 18}" y="18" font-size="13" fill="#111111">${escapeXml(ds.name)}</text>`).join('');
  const summary = datasets.map((ds) => `${ds.name}: ${ds.data.map((d) => `${d.label} ${d.value}`).join(', ')}`).join(' / ');
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="겹쳐 비교 막대 그래프: ${escapeXml(summary)}">`
    + `<title>겹쳐 비교 막대 그래프 — ${escapeXml(summary)}</title>${legend}`
    + `<line x1="${padL}" x2="${width - padR}" y1="${baseY}" y2="${baseY}" stroke="#111111" stroke-width="2"></line>`
    + parts.join('') + '</svg>';
}

export function buildPieChart(data, { size = 340 } = {}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total <= 0) {
    return `<svg viewBox="0 0 ${size} ${size}" width="100%" role="img" aria-label="데이터가 없습니다">`
      + `<text x="50%" y="50%" text-anchor="middle" font-size="16" fill="#595959">데이터가 없습니다</text></svg>`;
  }
  const cx = size / 2; const cy = size / 2; const r = size * 0.38;
  let angle = -Math.PI / 2;
  const slices = [];
  data.forEach((d, i) => {
    if (d.value <= 0) return;
    const sweep = (d.value / total) * Math.PI * 2;
    const mid = angle + sweep / 2;
    const x1 = cx + r * Math.cos(angle); const y1 = cy + r * Math.sin(angle);
    const end = angle + sweep;
    const x2 = cx + r * Math.cos(end); const y2 = cy + r * Math.sin(end);
    const large = sweep > Math.PI ? 1 : 0;
    slices.push(`<path class="slice" d="M ${fmt(cx)} ${fmt(cy)} L ${fmt(x1)} ${fmt(y1)} A ${fmt(r)} ${fmt(r)} 0 ${large} 1 ${fmt(x2)} ${fmt(y2)} Z" fill="${PALETTE[i % PALETTE.length]}" stroke="#ffffff" stroke-width="2"></path>`);
    const lx = cx + r * 0.68 * Math.cos(mid); const ly = cy + r * 0.68 * Math.sin(mid);
    slices.push(`<text x="${fmt(lx)}" y="${fmt(ly)}" text-anchor="middle" font-size="13" font-weight="700" fill="#ffffff">${escapeXml(d.label)} ${escapeXml(d.value)}</text>`);
    angle = end;
  });
  const summary = data.map((d) => `${d.label} ${d.value}`).join(', ');
  return `<svg viewBox="0 0 ${size} ${size}" width="100%" role="img" aria-label="원 그래프: ${escapeXml(summary)}">`
    + `<title>원 그래프 — ${escapeXml(summary)}</title>` + slices.join('') + '</svg>';
}
