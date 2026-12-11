import { createRng } from './shared/rng.js';
import { createStorage } from './shared/storage.js';
import { validateWorksheetPack } from './worksheet-pack.js';
import { parseImportedLines, buildWorksheet, filterWrongOnly, serializePack, parsePackJson, sortQuestions, estimatePages, normalizePackForSharing } from './worksheet-logic.js';
import { registerServiceWorker, initPwa } from './pwa.js';

const STORAGE_KEY = 'worksheet-studio:v1';
const PACK_FILES = [
  { file: 'math-grade4.json', label: '큰 수의 덧셈과 뺄셈 (수학)' },
  { file: 'math-grade5.json', label: '소수 연산 (수학)' },
  { file: 'korean-words.json', label: '어휘의 뜻 쓰기 (국어)' },
  { file: 'math-grade6.json', label: '비율과 백분율 (수학)' },
  { file: 'science-light-sound.json', label: '빛과 소리 (과학)' },
];

const storage = createStorage();
const $ = (sel) => document.querySelector(sel);
const els = {
  banner: $('#storage-banner'),
  packField: $('#pack-field'), packSelect: $('#pack-select'),
  importPanel: $('#import-panel'), importText: $('#import-text'),
  importStatus: $('#import-status'), importErrors: $('#import-errors'),
  printButton: $('#print-button'),
  emptyPreview: $('#empty-preview'),
  paper: $('#worksheet-paper'), answerPaper: $('#answer-paper'),
  wsTitle: $('#ws-title'), wsNameLine: $('#ws-name-line'), wsGuide: $('#ws-guide'),
  wsQuestions: $('#ws-questions'), answerTitle: $('#answer-title'), answerBody: $('#answer-body'),
  checklistForm: $('#checklist-form'),
};

const packs = new Map();

function loadSaved() { return storage.get(STORAGE_KEY, {}) ?? {}; }
function saveSaved(patch) {
  storage.set(STORAGE_KEY, { ...loadSaved(), ...patch });
  if (!storage.isPersistent) els.banner.hidden = false;
}

// ---------- 자료 선택 토글 ----------
function currentSource() {
  return document.querySelector('input[name="source"]:checked').value;
}
function refreshSourcePanels() {
  const isPack = currentSource() === 'pack';
  els.packField.hidden = !isPack;
  els.importPanel.hidden = isPack;
  if (!isPack) refreshImportStatus();
}
for (const radio of document.querySelectorAll('input[name="source"]')) {
  radio.addEventListener('change', refreshSourcePanels);
}

// ---------- 직접 입력 파싱 미리보기 ----------
function refreshImportStatus() {
  const { questions, errors } = parseImportedLines(els.importText.value);
  els.importStatus.textContent = questions.length > 0
    ? `파싱된 문항 ${questions.length}개 (오류 ${errors.length}줄)`
    : '문항을 입력하면 개수를 알려 드립니다.';
  els.importErrors.replaceChildren(...errors.map((e) => {
    const li = document.createElement('li');
    li.textContent = `${e.line}번째 줄: ${e.message}`;
    return li;
  }));
}
els.importText.addEventListener('input', refreshImportStatus);

// ---------- 교사 검수 체크리스트 ----------
function restoreChecklist() {
  const saved = loadSaved().checklist ?? {};
  for (const box of els.checklistForm.querySelectorAll('input[type="checkbox"]')) {
    box.checked = Boolean(saved[box.name]);
  }
  if (!storage.isPersistent) els.banner.hidden = false;
}
els.checklistForm.addEventListener('change', () => {
  const checklist = {};
  for (const box of els.checklistForm.querySelectorAll('input[type="checkbox"]')) {
    checklist[box.name] = box.checked;
  }
  saveSaved({ checklist });
});

// ---------- 워크시트 생성 ----------
function guideText(type) {
  if (type === 'short') return '빈칸에 알맞은 답을 쓰세요.';
  if (type === 'choice') return '알맞은 보기를 골라 번호를 쓰세요.';
  return '빈칸에 답을 쓰거나, 맞는 보기를 고르세요. 문항마다 표시된 유형을 확인하세요.';
}

function renderItem(item) {
  const li = document.createElement('li');
  li.dataset.questionId = item.id;
  li.draggable = true;
  const tools = document.createElement('span');
  tools.className = 'q-tools no-print';
  for (const [dir, label] of [[-1, '위로'], [1, '아래로']]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-ghost q-move';
    btn.textContent = label;
    btn.dataset.dir = dir;
    btn.dataset.qid = item.id;
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const list = els.wsQuestions;
      const rows = [...list.children];
      const idx = rows.indexOf(li);
      const target = rows[idx + dir];
      if (!target) return;
      if (dir < 0) list.insertBefore(li, target); else list.insertBefore(li, target.nextSibling);
      renumberPreview();
    });
    tools.append(btn);
  }
  li.append(tools);
  const prompt = document.createElement('p');
  prompt.textContent = item.prompt;
  prompt.style.margin = '0';
  li.append(prompt);

  if (item.type === 'short') {
    const blank = document.createElement('span');
    blank.className = 'blank-line';
    blank.setAttribute('aria-hidden', 'true');
    li.append(document.createTextNode('답: '), blank);
  } else {
    const ol = document.createElement('ol');
    ol.className = 'ws-choices';
    ol.style.listStyle = 'none';
    item.choices.forEach((choice, i) => {
      const li2 = document.createElement('li');
      const num = document.createElement('span');
      num.className = 'choice-num';
      num.textContent = `${i + 1}.`;
      li2.append(num, document.createTextNode(choice));
      ol.append(li2);
    });
    li.append(ol);
  }
  return li;
}

function buildAndRender(e) {
  e.preventDefault();
  const form = new FormData(e.target);
  let questions = [];
  let defaultTitle = '';

  if (currentSource() === 'pack') {
    const pack = packs.get(String(form.get('pack')));
    if (!pack) return;
    questions = pack.questions;
    defaultTitle = pack.title;
  } else {
    const parsed = parseImportedLines(els.importText.value);
    refreshImportStatus();
    questions = parsed.questions;
    defaultTitle = '직접 만든 워크시트';
    if (questions.length === 0) {
      els.importStatus.textContent = '사용할 수 있는 문항이 없습니다. 형식을 확인해 주세요.';
      els.importText.focus();
      return;
    }
  }

  if (form.get('wrongOnly') === 'on') {
    questions = filterWrongOnly(questions, new Set(loadSaved().wrongIds ?? []));
  }

  questions = sortQuestions(questions, String(form.get('sortMode') ?? 'original'));

  const rng = createRng((Date.now() % 2147483647) || 1);
  const items = buildWorksheet(rng, questions, {
    type: String(form.get('type')),
    shuffleOrder: form.get('shuffleOrder') === 'on',
  });

  const wrongOnly = form.get('wrongOnly') === 'on';
  const baseTitle = String(form.get('title') || '').trim() || defaultTitle;
  els.wsTitle.textContent = wrongOnly
    ? (questions.length === 0 ? `${baseTitle} (틀린 문제 없음 · 전체 복습)` : `${baseTitle} — 오답 재출력`)
    : baseTitle;
  els.wsNameLine.hidden = form.get('showName') !== 'on';
  els.wsGuide.textContent = guideText(String(form.get('type')));
  const pageEl = document.querySelector('#page-estimate');
  if (pageEl) pageEl.textContent = `예상 페이지 ${estimatePages(items.length)}장 (문항 ${items.length}개 기준, 정답지 별도)`;
  els.wsQuestions.replaceChildren(...items.map(renderItem));

  els.answerTitle.textContent = `${els.wsTitle.textContent} — 정답 및 해설`;
  els.answerBody.replaceChildren(...items.map((item) => {
    const tr = document.createElement('tr');
    const tdNum = document.createElement('td'); tdNum.textContent = item.number;
    const tdAns = document.createElement('td'); tdAns.textContent = item.answer;
    const tdExp = document.createElement('td'); tdExp.textContent = item.explanation || '—';
    tr.append(tdNum, tdAns, tdExp);
    return tr;
  }));
  els.answerPaper.hidden = form.get('showAnswers') !== 'on';

  els.emptyPreview.hidden = true;
  els.paper.hidden = false;
  els.printButton.disabled = false;
  saveSaved({ builds: (loadSaved().builds ?? 0) + 1, lastTitle: els.wsTitle.textContent });
  $('#worksheet-paper').scrollIntoView({ block: 'start' });
}
$('#build-form').addEventListener('submit', buildAndRender);
els.printButton.addEventListener('click', () => window.print());

// ---------- 팩 로드 ----------
async function init() {
  restoreChecklist();
  refreshSourcePanels();
  try {
    const loaded = await Promise.all(PACK_FILES.map(async ({ file, label }) => {
      const res = await fetch(`content/packs/${file}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${file} HTTP ${res.status}`);
      const pack = await res.json();
      const { ok, errors } = validateWorksheetPack(pack);
      if (!ok) throw new Error(`${file}: ${errors.join(', ')}`);
      return { pack, label };
    }));
    for (const { pack, label } of loaded) {
      packs.set(pack.id, pack);
      const opt = document.createElement('option');
      opt.value = pack.id;
      opt.textContent = `${pack.title} — ${label} ${pack.questions.length}문항`;
      els.packSelect.append(opt);
    }
    restoreImportedPacks();
    els.packSelect.disabled = false;
    const savedTitle = loadSaved().lastTitle;
    if (savedTitle) $('#title-input').value = savedTitle;
  } catch (err) {
    console.error(err);
    els.importStatus.textContent = '팩을 불러오지 못했습니다. 페이지를 새로고침해 주세요.';
  }
}

init();
initPwa();

// ---------- 팩 JSON 가져오기/내보내기 ----------
document.querySelector('#pack-import')?.addEventListener('click', () => {
  const text = document.querySelector('#pack-json-input').value;
  const status = document.querySelector('#pack-io-status');
  const { ok, pack: parsedPack, errors } = parsePackJson(text);
  const validated = ok ? validateWorksheetPack(parsedPack) : { ok: false, errors };
  if (!validated.ok) {
    status.textContent = `가져오기 실패: ${validated.errors.join(' ')}`;
    return;
  }
  packs.set(parsedPack.id, parsedPack);
  const opt = document.createElement('option');
  opt.value = parsedPack.id;
  opt.textContent = `${parsedPack.title} — 가져온 팩 ${parsedPack.questions.length}문항`;
  els.packSelect.append(opt);
  els.packSelect.value = parsedPack.id;
  status.textContent = '가져오기 완료. 이제 워크시트를 만들 수 있습니다.';
  saveSaved({ importedPacks: [...packs.values()].filter((pk) => !PACK_FILES.some((f) => pk.id && false)).map((pk) => pk) });
});

document.querySelector('#pack-export')?.addEventListener('click', () => {
  const status = document.querySelector('#pack-io-status');
  const pack = packs.get(els.packSelect.value);
  if (!pack) {
    status.textContent = '내보낼 팩이 없습니다.';
    return;
  }
  document.querySelector('#pack-json-input').value = serializePack(normalizePackForSharing(pack));
  status.textContent = '내보내기 완료. 위 칸의 텍스트를 복사해 공유하세요.';
});


// 가져온 팩 삭제/복원
document.querySelector('#pack-delete')?.addEventListener('click', () => {
  const status = document.querySelector('#pack-io-status');
  const id = els.packSelect.value;
  const saved = loadSaved();
  const imported = saved.importedPacks ?? [];
  const found = imported.find((pk) => pk.id === id);
  if (!found) {
    status.textContent = '내장 팩은 삭제할 수 없습니다. 가져온 팩만 삭제할 수 있어요.';
    return;
  }
  packs.delete(id);
  saveSaved({ importedPacks: imported.filter((pk) => pk.id !== id) });
  [...els.packSelect.options].forEach((opt) => { if (opt.value === id) opt.remove(); });
  status.textContent = '가져온 팩을 삭제했어요.';
});

function restoreImportedPacks() {
  const imported = loadSaved().importedPacks ?? [];
  for (const pk of imported) {
    if (packs.has(pk.id)) continue;
    packs.set(pk.id, pk);
    const opt = document.createElement('option');
    opt.value = pk.id;
    opt.textContent = `${pk.title} — 가져온 팩 ${pk.questions.length}문항`;
    els.packSelect.append(opt);
  }
}


function renumberPreview() {
  [...els.wsQuestions.children].forEach((li, i) => {
    li.dataset.number = String(i + 1);
  });
  // 정답표도 같은 순서로 다시 맞춘다 (번호만 갱신)
  const rows = [...els.answerBody.children];
  rows.forEach((tr, i) => {
    const first = tr.children[0];
    if (first) first.textContent = String(i + 1);
  });
}

// 드래그앤드롭 재배열 (마우스) — 위/아래 버튼이 키보드 대체 수단
let dragSrc = null;
els.wsQuestions?.addEventListener('dragstart', (e) => {
  dragSrc = e.target.closest('li');
  if (dragSrc) e.dataTransfer.effectAllowed = 'move';
});
els.wsQuestions?.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
});
els.wsQuestions?.addEventListener('drop', (e) => {
  e.preventDefault();
  const target = e.target.closest('li');
  if (!dragSrc || !target || dragSrc === target) return;
  const list = els.wsQuestions;
  const rect = target.getBoundingClientRect();
  const before = (e.clientY - rect.top) < rect.height / 2;
  if (before) list.insertBefore(dragSrc, target); else list.insertBefore(dragSrc, target.nextSibling);
  renumberPreview();
});
