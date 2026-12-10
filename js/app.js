import { validateGames, filterGames, collectOptions, searchGames, curatedStarters } from './registry.js';
import { CHANGELOG_HTML } from './changelog.js';
import { registerServiceWorker } from './pwa.js';
import { progressFromUrl, loadHubProgress, saveHubProgress, mergeProgressWithMeta, sortByRecent, progressLabel, clearHubProgress, dashboardSummary } from './hub-progress.js';

const els = {
  list: document.querySelector('#game-list'),
  error: document.querySelector('#load-error'),
  empty: document.querySelector('#empty-message'),
  count: document.querySelector('#result-count'),
  subject: document.querySelector('#filter-subject'),
  grade: document.querySelector('#filter-grade'),
  type: document.querySelector('#filter-type'),
  footerStatus: document.querySelector('#footer-status'),
  dialog: document.querySelector('#changelog-dialog'),
  dialogBody: document.querySelector('#changelog-body'),
};

let games = [];
let hubProgress = {};

function fillSelect(select, options) {
  select.replaceChildren(new Option('전체', '전체'));
  for (const o of options) select.add(new Option(o, o));
}

function cardElement(game, index) {
  const li = document.createElement('li');
  const live = game.status === 'live' && game.url;
  li.className = `game-card${live ? '' : ' is-planned'}`;

  const idx = document.createElement('p');
  idx.className = 'index';
  idx.setAttribute('aria-hidden', 'true');
  idx.textContent = String(index + 1).padStart(2, '0');

  const title = document.createElement('h3');
  title.textContent = game.title;

  const summary = document.createElement('p');
  summary.className = 'summary';
  summary.textContent = live ? game.summary : '준비 중입니다. 곧 만나요.';

  const tags = document.createElement('ul');
  tags.className = 'tags';
  for (const t of [...game.subjects, ...game.grades, game.type]) {
    const tag = document.createElement('li');
    tag.className = 'tag';
    tag.textContent = t;
    tags.append(tag);
  }

  const phase = document.createElement('p');
  phase.className = 'phase-note';
  phase.textContent = `Phase ${game.phase}`;

  li.append(idx, title, summary, tags, phase);

  // 진도 표시: 게임이 돌려준 progress 파라미터(또는 저장된 값)
  const pct = hubProgress[game.id] ?? 0;
  if (pct > 0) {
    const bar = document.createElement('div');
    bar.className = 'progress-bar';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-valuenow', String(pct));
    bar.setAttribute('aria-label', `${game.title} 진행률 ${pct}%`);
    const fill = document.createElement('div');
    fill.className = 'progress-fill';
    fill.style.width = `${pct}%`;
    bar.append(fill);
    const label = document.createElement('p');
    label.className = 'progress-label';
    const at = hubProgress.meta?.[game.id]?.at;
    label.textContent = progressLabel(pct) + (at ? ` · 마지막 플레이 ${at}` : '');
    li.append(bar, label);
  }

  if (live) {
    const link = document.createElement('a');
    link.className = 'btn btn-start btn-pulse';
    link.href = game.url;
    link.textContent = '게임 시작';
    link.setAttribute('aria-label', `${game.title} 시작하기`);
    li.append(link);
  } else {
    const badge = document.createElement('p');
    badge.className = 'badge';
    badge.textContent = game.status === 'in-dev' ? '개발 중' : '준비 중';
    li.append(badge);
  }
  return li;
}

function render() {
  // 최근 플레이한 게임을 앞서 보여 준다 (필터 결과 안에서만 정렬)
  const ordered = sortByRecent(games, hubProgress.meta ?? {});
  const searched = searchGames(ordered, document.querySelector('#filter-search')?.value ?? '');
  const filtered = filterGames(searched, {
    subject: els.subject.value,
    grade: els.grade.value,
    type: els.type.value,
  });
  // 카드 인덱스는 전체 목록 기준 번호를 유지한다 (필터와 무관하게 01~10).
  els.list.replaceChildren(
    ...filtered.map((g) => cardElement(g, games.indexOf(g))),
  );
  els.empty.hidden = filtered.length > 0;
  els.count.textContent = `게임 ${filtered.length}종`;
}

async function init() {
  document.querySelector('#progress-reset')?.addEventListener('click', () => {
    clearHubProgress(globalThis.localStorage ?? { removeItem: () => {} });
    hubProgress = {};
    render();
  });
  // 게임이 돌려준 진도 파라미터를 저장된 진행률에 병합한다.
  hubProgress = mergeProgressWithMeta(loadHubProgress(globalThis.localStorage ?? { getItem: () => null, setItem: () => {} }), progressFromUrl());
  saveHubProgress(globalThis.localStorage ?? { getItem: () => null, setItem: () => {} }, hubProgress);
  els.dialogBody.innerHTML = CHANGELOG_HTML;
  document.querySelector('#changelog-open').addEventListener('click', () => els.dialog.showModal());
  document.querySelector('#changelog-close').addEventListener('click', () => els.dialog.close());
  els.dialog.addEventListener('click', (e) => { if (e.target === els.dialog) els.dialog.close(); });

  try {
    const res = await fetch('data/games.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const { ok, errors } = validateGames(data);
    if (!ok) throw new Error(errors.join(' / '));
    games = data.games;

    const opts = collectOptions(games);
    fillSelect(els.subject, opts.subjects);
    fillSelect(els.grade, opts.grades);
    fillSelect(els.type, opts.types);
    for (const sel of [els.subject, els.grade, els.type]) {
      sel.addEventListener('change', render);
    }
    document.querySelector('#filter-form').addEventListener('submit', (e) => e.preventDefault());

    render();
    renderCurated();
    document.querySelector('#filter-search')?.addEventListener('input', render);
    const liveCount = games.filter((g) => g.status === 'live').length;
    const summary = dashboardSummary(hubProgress, games.length);
    els.footerStatus.textContent = summary.started > 0
      ? `연결된 게임 ${liveCount}종 · 시작한 게임 ${summary.started}종 · 완료 ${summary.completed}종`
      : `연결된 게임 ${liveCount}종 · 전체 ${games.length}종`;
  } catch (err) {
    console.error(err);
    els.error.hidden = false;
  }
}

init();
registerServiceWorker();

function renderCurated() {
  const section = document.querySelector('#curated-section');
  const list = document.querySelector('#curated-list');
  if (!section || !list) return;
  const starters = curatedStarters(games, 3);
  if (starters.length === 0) { section.hidden = true; return; }
  section.hidden = false;
  list.replaceChildren(...starters.map((g) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'btn btn-start btn-pulse';
    a.href = g.url;
    a.textContent = `${g.title} 시작하기`;
    a.setAttribute('aria-label', `${g.title} 시작하기`);
    li.append(a);
    return li;
  }));
}
