import { createStorage } from './shared/storage.js';
import { validateStoryPack, createPlayer, choose, endingOf, sceneSummary, comprehensionQuestion } from './shared/story-engine.js';
import { registerServiceWorker, initPwa } from './pwa.js';
import { reportComplete } from './progress.js';

const STORAGE_KEY = 'story-adventure:v1';
const PACK_FILES = [
  { file: 'forest-adventure.json', label: '숲속 친구 구출 대작전' },
  { file: 'lighthouse-mystery.json', label: '등대섬의 비밀 편지' },
  { file: 'sea-explorer.json', label: '바다 탐험대의 비밀 지도' },
];
const TYPE_MS = 24;

const storage = createStorage();
const $ = (sel) => document.querySelector(sel);
const els = {
  banner: $('#storage-banner'), error: $('#load-error'),
  library: $('#screen-library'), read: $('#screen-read'),
  bookList: $('#book-list'), record: $('#record-summary'),
  readTitle: $('#read-title'), readProgress: $('#read-progress'),
  storyText: $('#story-text'), choiceList: $('#choice-list'),
  endingBox: $('#ending-box'), endingText: $('#ending-text'),
  pathList: $('#path-list'), undoButton: $('#undo-button'),
};

const packs = new Map();
let player = null;
let skipTypewriter = false;
let typeTimer = null;

function loadSaved() { return storage.get(STORAGE_KEY, {}) ?? {}; }
function saveSaved(patch) {
  storage.set(STORAGE_KEY, { ...loadSaved(), ...patch });
  if (!storage.isPersistent) els.banner.hidden = false;
}

function refreshRecord() {
  const saved = loadSaved();
  const finished = Object.values(saved.finished ?? {}).filter(Boolean).length;
  els.record.textContent = finished > 0
    ? `끝까지 읽은 이야기 ${finished}권`
    : '아직 완독한 이야기가 없습니다.';
  if (!storage.isPersistent) els.banner.hidden = false;
}

function showScreen(name) {
  els.library.hidden = name !== 'library';
  els.read.hidden = name !== 'read';
  const heading = name === 'library' ? '#library-title' : '#read-title';
  $(heading).focus();
}

// ---------- 서재 ----------
function renderLibrary() {
  const saved = loadSaved();
  els.bookList.replaceChildren(...packs.values().map((pack, i) => {
    const li = document.createElement('li');
    li.className = 'book-card';

    const idx = document.createElement('p');
    idx.className = 'index';
    idx.setAttribute('aria-hidden', 'true');
    idx.textContent = String(i + 1).padStart(2, '0');

    const title = document.createElement('h2');
    title.textContent = pack.title;

    const note = document.createElement('p');
    note.className = 'note';
    note.textContent = pack.authorNote ?? '';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-start btn-pulse';
    btn.textContent = saved.finished?.[pack.id] ? '다시 읽기' : '읽기 시작';
    btn.addEventListener('click', () => startReading(pack));
    li.append(idx, title, note);
    if (saved.finished?.[pack.id]) {
      const badge = document.createElement('span');
      badge.className = 'done-badge';
      badge.textContent = '완독';
      li.append(badge);
    }
    li.append(btn);
    return li;
  }));
  refreshRecord();
}

// ---------- 읽기 ----------
function startReading(pack) {
  player = createPlayer(pack);
  els.readTitle.textContent = pack.title;
  showScreen('read');
  renderNode();
}

function renderNode() {
  const node = player.current();
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const instant = skipTypewriter || reduced;

  clearInterval(typeTimer);
  if (instant) {
    els.storyText.textContent = node.text;
  } else {
    els.storyText.textContent = '';
    let i = 0;
    typeTimer = setInterval(() => {
      i += 1;
      els.storyText.textContent = node.text.slice(0, i);
      if (i >= node.text.length) clearInterval(typeTimer);
    }, TYPE_MS);
  }

  els.readProgress.textContent = `${player.path.length}번째 장면`;
  els.pathList.replaceChildren(...player.path.map((id) => {
    const li = document.createElement('li');
    li.textContent = sceneSummary(player.byId.get(id)?.text ?? id, 28);
    return li;
  }));
  els.undoButton.disabled = player.path.length <= 1;
  els.endingBox.hidden = !player.finished;

  for (const btn of els.choiceList.querySelectorAll('button')) btn.disabled = false;
  els.choiceList.replaceChildren(...(node.choices ?? []).map((choice, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.textContent = choice.label;
    btn.addEventListener('click', () => pickChoice(i));
    return btn;
  }));

  if (player.finished) {
    els.endingText.textContent = endingOf(player);
    saveSaved({
      finished: { ...(loadSaved().finished ?? {}), [player.pack.id]: true },
      lastChoices: { ...(loadSaved().lastChoices ?? {}), [player.pack.id]: player.path },
    });
    refreshRecord();
  }
  els.storyText.setAttribute('tabindex', '-1');
  els.storyText.focus({ preventScroll: true });
}

function pickChoice(index) {
  // 타이핑 중이면 먼저 완성하고, 두 번째 클릭으로 선택을 적용한다.
  if (typeTimer) {
    clearInterval(typeTimer);
    typeTimer = null;
    els.storyText.textContent = player.current().text;
    return;
  }
  try {
    player = choose(player, index);
  } catch (err) {
    console.error(err);
    return;
  }
  renderNode();
}

$('#restart-button').addEventListener('click', () => {
  if (player) startReading(player.pack);
});
$('#other-endings-button').addEventListener('click', () => {
  if (player) startReading(player.pack);
});
els.undoButton.addEventListener('click', () => {
  if (!player || player.path.length <= 1) return;
  const p = createPlayer(player.pack);
  p.path = player.path.slice(0, -1);
  // createPlayer의 path 교체 후 current()가 새 끝 노드를 가리키도록 재생성한다.
  player = withPath(player.pack, p.path);
  clearInterval(typeTimer);
  renderNode();
});
function withPath(pack, path) {
  const p = createPlayer(pack);
  p.path = [...path];
  return p;
}
$('#skip-button').addEventListener('click', () => {
  skipTypewriter = !skipTypewriter;
  if (skipTypewriter) {
    clearInterval(typeTimer);
    typeTimer = null;
    if (player) els.storyText.textContent = player.current().text;
  }
});

for (const btn of document.querySelectorAll('.library-button')) {
  btn.addEventListener('click', () => {
    clearInterval(typeTimer);
    player = null;
    renderLibrary();
    showScreen('library');
  });
}

// ---------- 로드 ----------
async function init() {
  try {
    const loaded = await Promise.all(PACK_FILES.map(async ({ file }) => {
      const res = await fetch(`content/packs/${file}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${file} HTTP ${res.status}`);
      const pack = await res.json();
      const { ok, errors } = validateStoryPack(pack);
      if (!ok) throw new Error(`${file}: ${errors.join(', ')}`);
      return pack;
    }));
    for (const pack of loaded) packs.set(pack.id, pack);
    renderLibrary();
  } catch (err) {
    console.error(err);
    els.error.hidden = false;
  }
}

init();
initPwa();


// 글자 크기 크게/보통 토글 + 소리로 듣기
let largeText = false;
document.querySelector('#font-size-button')?.addEventListener('click', () => {
  largeText = !largeText;
  document.querySelector('.story-book')?.classList.toggle('text-large', largeText);
});
document.querySelector('#narrate-button')?.addEventListener('click', () => {
  if (!player || !('speechSynthesis' in globalThis)) return;
  globalThis.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(player.current().text);
  utter.lang = 'ko-KR';
  utter.rate = 0.95;
  globalThis.speechSynthesis.speak(utter);
});


// 이해 질문 + 미니 에디터 (P13)
let quizAnswered = false;
document.querySelector('#quiz-button')?.addEventListener('click', () => {
  if (!player) return;
  const q = comprehensionQuestion(player.current());
  const box = document.querySelector('#quiz-box');
  if (!q || !box) return;
  quizAnswered = false;
  box.hidden = false;
  document.querySelector('#quiz-prompt').textContent = q.prompt;
  document.querySelector('#quiz-feedback').textContent = '';
  const list = document.querySelector('#quiz-choices');
  list.replaceChildren(...q.choices.map((choice) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.textContent = choice;
    btn.addEventListener('click', () => {
      if (quizAnswered) return;
      quizAnswered = true;
      const ok = choice === q.answer;
      document.querySelector('#quiz-feedback').textContent = ok
        ? `맞혔어요! ${q.explanation}`
        : `아쉬워요. 정답은 "${q.answer}"입니다. ${q.explanation}`;
      document.querySelector('#quiz-feedback').className = ok ? 'feedback is-ok' : 'feedback is-bad';
    });
    return btn;
  }));
});

function customBookPack(title, startText, labelA, labelB, endingText) {
  return {
    schemaVersion: 1,
    id: `custom-${Date.now().toString(36)}`,
    title: title || '나의 이야기',
    nodes: [
      { id: 'start', text: startText || '이야기가 시작됩니다.', choices: [
        { label: labelA || '앞으로 가기', next: 'end' },
        { label: labelB || '뒤로 가기', next: 'end' },
      ] },
      { id: 'end', text: endingText || '이야기가 끝났습니다.', ending: endingText || '나의 결말' },
    ],
  };
}

function refreshCustomBooks() {
  const list = document.querySelector('#custom-book-list');
  if (!list) return;
  const saved = loadSaved().customBooks ?? [];
  list.replaceChildren(...saved.map((pack) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-start';
    btn.textContent = `${pack.title} 읽기`;
    btn.addEventListener('click', () => startReading(pack));
    li.append(btn);
    return li;
  }));
}

document.querySelector('#editor-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = (id) => document.querySelector(id)?.value?.trim() ?? '';
  const pack = customBookPack(
    val('#story-title-input'), val('#story-start-text'),
    val('#story-choice-a'), val('#story-choice-b'), val('#story-ending-text'),
  );
  const v = validateStoryPack(pack);
  const status = document.querySelector('#editor-status');
  if (!v.ok) {
    status.textContent = `저장 실패: ${v.errors.join(' ')}`;
    return;
  }
  saveSaved({ customBooks: [...(loadSaved().customBooks ?? []), pack] });
  status.textContent = '저장했어요! 위 목록에서 바로 읽을 수 있습니다.';
  refreshCustomBooks();
});
refreshCustomBooks();
