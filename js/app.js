import { validateGames, filterGames, collectOptions, searchGames, curatedStarters, learningPathForGrade, continueGame } from './registry.js?v=hub2';
import { CHANGELOG_HTML } from './changelog.js';
import { registerServiceWorker, initPwa } from './pwa.js';
import { progressFromUrl, weakFromUrl, loadHubProgress, saveHubProgress, mergeProgressWithMeta, sortByRecent, progressLabel, clearHubProgress, dashboardSummary, reviewRecommendations, teacherSummaryText } from './hub-progress.js';
import { createProfile, listProfiles, selectProfile, currentProfileId, deleteProfile, exportProgress, importProgress, migrateLegacy, loadProfileProgress, saveProfileProgress } from './profiles.js';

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


const FAV_KEY = 'education-hub:favorites';
function loadFavorites() {
  try { return new Set(JSON.parse(globalThis.localStorage?.getItem(FAV_KEY) ?? '[]')); }
  catch { return new Set(); }
}
function saveFavorites(set) {
  try { globalThis.localStorage?.setItem(FAV_KEY, JSON.stringify([...set])); } catch { /* 무시 */ }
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

  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = 'btn btn-ghost fav-btn';
  const favs = loadFavorites();
  const isFav = favs.has(game.id);
  favBtn.textContent = isFav ? '★ 즐겨찾기' : '☆ 즐겨찾기';
  favBtn.setAttribute('aria-pressed', String(isFav));
  favBtn.setAttribute('aria-label', `${game.title} 즐겨찾기 ${isFav ? '해제' : '추가'}`);
  favBtn.addEventListener('click', () => {
    const set = loadFavorites();
    if (set.has(game.id)) set.delete(game.id); else set.add(game.id);
    saveFavorites(set);
    render();
  });
  li.append(favBtn);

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
  let filtered = filterGames(searched, {
    subject: els.subject.value,
    grade: els.grade.value,
    type: els.type.value,
  });
  if (document.querySelector('#fav-only')?.checked) {
    const favs = loadFavorites();
    filtered = filtered.filter((g) => favs.has(g.id));
  }
  // 카드 인덱스는 전체 목록 기준 번호를 유지한다 (필터와 무관하게 01~10).
  els.list.replaceChildren(
    ...filtered.map((g) => cardElement(g, games.indexOf(g))),
  );
  renderContinue();
  renderReview();
  els.empty.hidden = filtered.length > 0;
  els.count.textContent = `게임 ${filtered.length}종`;
}

async function init() {
  document.querySelector('#progress-reset')?.addEventListener('click', () => {
    clearHubProgress(globalThis.localStorage ?? { removeItem: () => {} });
    hubProgress = {};
    render();
  });
  setupProfileUi();
  loadActiveProgress();
  // 게임이 돌려준 진도·약점 파라미터를 저장된 진행률에 병합한다.
  const reported = progressFromUrl();
  const weak = weakFromUrl();
  if (reported) {
    hubProgress = mergeProgressWithMeta(hubProgress, {
      ...reported,
      ...(weak && weak.id === reported.id ? { weak: weak.tag } : {}),
    });
  } else if (weak) {
    hubProgress = mergeProgressWithMeta(hubProgress, {
      id: weak.id,
      percent: hubProgress[weak.id] ?? hubProgress.meta?.[weak.id]?.percent ?? 0,
      weak: weak.tag,
    });
  }
  persistProgress();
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
    renderLearningPath(els.grade.value === '전체' ? '초등 3~6' : els.grade.value);
    document.querySelector('#filter-search')?.addEventListener('input', render);
    document.querySelector('#fav-only')?.addEventListener('change', render);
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
initPwa();

function renderContinue() {
  const section = document.querySelector('#continue-section');
  if (!section) return;
  const game = continueGame(games, hubProgress.meta ?? {});
  section.hidden = !game;
  if (!game) return;
  const link = section.querySelector('a');
  const pct = hubProgress.meta?.[game.id]?.percent ?? 0;
  if (link) {
    link.href = game.url;
    link.textContent = `${game.title} 계속하기 (진행률 ${pct}%)`;
  }
}

function renderReview() {
  const section = document.querySelector('#review-section');
  const list = document.querySelector('#review-list');
  if (!section || !list) return;
  const recs = reviewRecommendations(games, hubProgress.meta ?? {});
  section.hidden = recs.length === 0;
  if (recs.length === 0) return;
  const byId = new Map(games.map((g) => [g.id, g]));
  list.replaceChildren(...recs.map((r) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'btn btn-start btn-pulse';
    a.href = byId.get(r.id)?.url ?? '#';
    a.textContent = `${r.title} 복습하기 (약한 유형: ${r.weak})`;
    a.setAttribute('aria-label', `${r.title} 복습하기`);
    li.append(a);
    return li;
  }));
}

function renderLearningPath(grade) {
  const list = document.querySelector('#learning-path-list');
  if (!list) return;
  const path = learningPathForGrade(games, grade);
  list.replaceChildren(...path.map((g, i) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'btn btn-ghost path-link';
    a.href = g.url;
    a.textContent = `${i + 1}. ${g.title}`;
    li.append(a);
    return li;
  }));
}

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

// ---------- 프로필·진도 입출력 (Task 2) ----------

function profileStorage() {
  return globalThis.localStorage ?? { getItem: () => null, setItem: () => {}, removeItem: () => {} };
}

function refreshProfileSelect() {
  const sel = document.querySelector('#profile-select');
  if (!sel) return;
  const storage = profileStorage();
  const list = listProfiles(storage);
  const current = currentProfileId(storage);
  sel.replaceChildren(...list.map((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    if (p.id === current) opt.selected = true;
    return opt;
  }));
  if (list.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '프로필 없음 (기본)';
    sel.append(opt);
  }
}

function loadActiveProgress() {
  const storage = profileStorage();
  migrateLegacy(storage);
  const id = currentProfileId(storage);
  if (id) {
    hubProgress = loadProfileProgress(storage, id);
  } else {
    hubProgress = loadHubProgress(storage);
  }
  return id;
}

function persistProgress() {
  const storage = profileStorage();
  const id = currentProfileId(storage);
  if (id) saveProfileProgress(storage, id, hubProgress);
  saveHubProgress(storage, hubProgress);
}

function setupProfileUi() {
  const storage = profileStorage();
  migrateLegacy(storage);
  refreshProfileSelect();

  document.querySelector('#profile-add')?.addEventListener('click', () => {
    // 별명/번호를 권장한다 (실명 금지 아님, 안내만)
    const name = globalThis.prompt?.('프로필 별명이나 번호를 입력하세요 (예: 토끼반-3)');
    if (!name) return;
    const profile = createProfile(storage, name);
    selectProfile(storage, profile.id);
    hubProgress = {};
    refreshProfileSelect();
    render();
  });

  document.querySelector('#profile-select')?.addEventListener('change', (e) => {
    selectProfile(storage, e.target.value);
    loadActiveProgress();
    render();
  });

  document.querySelector('#teacher-summary')?.addEventListener('click', async () => {
    const sel = document.querySelector('#profile-select');
    const profileName = sel?.selectedOptions?.[0]?.textContent ?? '';
    const text = teacherSummaryText(games, hubProgress, profileName);
    try {
      await navigator.clipboard.writeText(text);
      els.footerStatus.textContent = '교사 요약을 클립보드에 복사했어요.';
    } catch {
      els.footerStatus.textContent = '복사하지 못했어요. 브라우저 권한을 확인하세요.';
    }
  });

  document.querySelector('#progress-export')?.addEventListener('click', async () => {
    const id = currentProfileId(storage);
    const text = id ? exportProgress(storage, id) : JSON.stringify(hubProgress, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      els.footerStatus.textContent = '진도를 클립보드에 복사했어요. 다른 기기에서 가져오기 하세요.';
    } catch {
      els.footerStatus.textContent = '복사하지 못했어요. 브라우저 권한을 확인하세요.';
    }
  });

  const dialog = document.querySelector('#progress-dialog');
  document.querySelector('#progress-import-open')?.addEventListener('click', () => dialog?.showModal());
  document.querySelector('#progress-dialog-close')?.addEventListener('click', () => dialog?.close());
  document.querySelector('#progress-import')?.addEventListener('click', () => {
    const text = document.querySelector('#progress-import-text').value;
    const status = document.querySelector('#progress-import-status');
    let id = currentProfileId(storage);
    if (!id) {
      const profile = createProfile(storage, '가져온 프로필');
      selectProfile(storage, profile.id);
      id = profile.id;
      refreshProfileSelect();
    }
    const result = importProgress(storage, id, text);
    if (!result.ok) {
      status.textContent = `가져오기 실패: ${result.errors.join(' ')}`;
      return;
    }
    loadActiveProgress();
    status.textContent = '가져오기 완료.';
    render();
  });
}
