import { createStorage } from './shared/storage.js';
import {
  parseLevel, validateLevel, solveLevel, applyMoves, serializeLevel, createLevel, DIRECTIONS, explainUnsolvable,
} from './puzzle-logic.js';
import { validatePuzzlePack, serializeGridText, parseGridText, encodeShortCode, decodeShortCode, difficultyLabel } from './puzzle-pack.js';
import { registerServiceWorker, initPwa } from './pwa.js';
import { reportComplete, reportProgress } from './progress.js';

const STORAGE_KEY = 'puzzle-maker:v1';
const storage = createStorage();
const $ = (sel) => document.querySelector(sel);
const els = {
  banner: $('#storage-banner'), error: $('#load-error'),
  levelSelect: $('#level-select'), board: $('#board'),
  moveCount: $('#move-count'), bestMoves: $('#best-moves'),
  playStatus: $('#play-status'), hintText: $('#hint-text'), hintButton: $('#hint-button'),
  undoButton: $('#undo-button'),
  editorBoard: $('#editor-board'), editorStatus: $('#editor-status'),
  editorTool: $('#editor-tool'), editorWidth: $('#editor-width'), editorHeight: $('#editor-height'),
  customList: $('#custom-list'),
};

let builtinLevels = [];
let playState = null;
let editorLevel = null;

function loadSaved() { return storage.get(STORAGE_KEY, {}) ?? {}; }
function saveSaved(patch) {
  storage.set(STORAGE_KEY, { ...loadSaved(), ...patch });
  if (!storage.isPersistent) els.banner.hidden = false;
}
function cellKey(x, y) { return `${x},${y}`; }

function cellChar(level, x, y) {
  const k = cellKey(x, y);
  const isWall = level.walls.some((w) => cellKey(w.x, w.y) === k);
  const isGoal = level.goals.some((g) => cellKey(g.x, g.y) === k);
  const isBox = level.boxes.some((b) => cellKey(b.x, b.y) === k);
  const isPlayer = level.player && level.player.x === x && level.player.y === y;
  if (isWall) return '#';
  if (isPlayer) return isGoal ? '+' : '@';
  if (isBox) return isGoal ? '*' : '$';
  if (isGoal) return '.';
  return ' ';
}

function cellClass(ch) {
  return {
    '#': 'cell is-wall', '@': 'cell is-player', '+': 'cell is-player-on-goal',
    '$': 'cell is-box', '*': 'cell is-box-on-goal', '.': 'cell is-goal', ' ': 'cell',
  }[ch] ?? 'cell';
}

function renderBoard(level, container, onCell) {
  container.style.gridTemplateColumns = `repeat(${level.width}, 1fr)`;
  const wallSet = new Set(level.walls.map((w) => cellKey(w.x, w.y)));
  void wallSet;
  const cells = [];
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const ch = cellChar(level, x, y);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = cellClass(ch);
      btn.dataset.x = x; btn.dataset.y = y;
      btn.textContent = ch === ' ' ? '' : ch;
      btn.setAttribute('aria-label', `(${x + 1}, ${y + 1}) ${ch === ' ' ? '빈칸' : ch}`);
      if (!onCell) btn.disabled = true;
      else btn.addEventListener('click', () => onCell(x, y, btn));
      cells.push(btn);
    }
  }
  container.replaceChildren(...cells);
}

// ---------- 플레이 ----------
function startPlay(level) {
  playState = { initial: level, current: level, history: [], moves: 0, solved: false };
  els.hintText.hidden = true;
  els.playStatus.textContent = '상자를 목표(.)에 모두 올려 보세요.';
  els.playStatus.className = 'status-text';
  renderPlay();
  const sol = solveLevel(level);
  els.bestMoves.textContent = sol ? sol.moves.length : '풀 수 없음';
}

function renderPlay() {
  renderBoard(playState.current, els.board, null);
  els.moveCount.textContent = playState.moves;
  els.undoButton.disabled = playState.history.length === 0;
}

function isSolvedLevel(level) {
  const goalSet = new Set(level.goals.map((g) => cellKey(g.x, g.y)));
  return level.boxes.length > 0 && level.boxes.every((b) => goalSet.has(cellKey(b.x, b.y)));
}

function move(dir) {
  if (!playState || playState.solved) return;
  const before = playState.current;
  const after = applyMoves(before, [dir]);
  const moved = JSON.stringify(after.player) !== JSON.stringify(before.player)
    || JSON.stringify(after.boxes) !== JSON.stringify(before.boxes);
  if (!moved) return;
  playState.history.push(before);
  playState.current = after;
  playState.moves += 1;
  renderPlay();
  if (isSolvedLevel(after)) {
    playState.solved = true;
    els.playStatus.textContent = `완성! ${playState.moves}번 움직여 퍼즐을 풀었어요.`;
    els.playStatus.className = 'status-text is-ok';
    const saved = loadSaved();
    const best = { ...(saved.best ?? {}) };
    const id = playState.initial.id;
    if (!best[id] || playState.moves < best[id]) best[id] = playState.moves;
    saveSaved({ best });
    els.hintButton.disabled = true;
  }
}

for (const btn of document.querySelectorAll('.dpad-btn')) {
  btn.addEventListener('click', () => move(btn.dataset.dir));
}
document.addEventListener('keydown', (e) => {
  if (els.playStatus === document.activeElement) return;
  if (['input', 'select', 'textarea'].includes(document.activeElement?.tagName.toLowerCase())) return;
  const map = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', w: 'U', s: 'D', a: 'L', d: 'R' };
  const dir = map[e.key];
  if (dir) { e.preventDefault(); move(dir); }
});

els.undoButton.addEventListener('click', () => {
  if (!playState || playState.history.length === 0) return;
  playState.current = playState.history.pop();
  playState.moves = Math.max(0, playState.moves - 1);
  playState.solved = false;
  els.hintButton.disabled = false;
  renderPlay();
});
$('#restart-button').addEventListener('click', () => {
  if (playState) startPlay(playState.initial);
});
els.hintButton.addEventListener('click', () => {
  if (!playState) return;
  const sol = solveLevel(playState.current);
  if (!sol) {
    els.hintText.textContent = '힌트: 이 상태에서는 풀 수 없을지도 몰라요. 다시 시작해 보세요.';
  } else if (sol.moves.length === 0) {
    els.hintText.textContent = '힌트: 이미 다 맞췄어요!';
  } else {
    const names = { U: '위', D: '아래', L: '왼쪽', R: '오른쪽' };
    els.hintText.textContent = `힌트: ${names[sol.moves[0]]}쪽으로 움직여 보세요. (남은 최적 이동 ${sol.moves.length}번)`;
  }
  els.hintText.hidden = false;
});

// ---------- 편집기 ----------
function newEditorLevel() {
  const w = Number(els.editorWidth.value);
  const h = Number(els.editorHeight.value);
  editorLevel = createLevel(w, h);
  editorLevel.player = { x: 1, y: Math.floor(h / 2) };
  editorLevel.boxes = [{ x: 2, y: Math.floor(h / 2) }];
  editorLevel.goals = [{ x: w - 2, y: Math.floor(h / 2) }];
  renderEditor();
  setEditorStatus('새 레벨을 준비했어요. 칸을 클릭해 벽·상자·목표를 배치하세요.', '');
}

function setEditorStatus(text, kind) {
  els.editorStatus.textContent = text;
  els.editorStatus.className = `status-text${kind ? ` is-${kind}` : ''}`;
}

function renderEditor() {
  renderBoard(editorLevel, els.editorBoard, (x, y) => {
    applyTool(x, y);
  });
}

function applyTool(x, y) {
  const tool = els.editorTool.value;
  const k = cellKey(x, y);
  const walls = editorLevel.walls.filter((w) => cellKey(w.x, w.y) !== k);
  const boxes = editorLevel.boxes.filter((b) => cellKey(b.x, b.y) !== k);
  const goals = editorLevel.goals.filter((g) => cellKey(g.x, g.y) !== k);
  let player = editorLevel.player && cellKey(editorLevel.player.x, editorLevel.player.y) !== k
    ? editorLevel.player : null;

  if (player && player.x === x && player.y === y) player = null;

  if (tool === '#') walls.push({ x, y });
  else if (tool === '@') player = { x, y };
  else if (tool === '$') boxes.push({ x, y });
  else if (tool === '.') goals.push({ x, y });
  editorLevel = { ...editorLevel, walls, boxes, goals, player };
  renderEditor();
}

function checkEditor() {
  const v = validateLevel(editorLevel);
  if (!v.ok) {
    setEditorStatus(`검증 실패: ${v.errors.join(' ')}`, 'bad');
    return null;
  }
  const sol = solveLevel(editorLevel);
  if (!sol) {
    setEditorStatus(explainUnsolvable(editorLevel) || '솔버가 풀 수 없는 레벨입니다.', 'bad');
    return null;
  }
  setEditorStatus(`풀 수 있는 레벨입니다! 최적 해는 ${sol.moves.length}번 이동입니다.`, 'ok');
  return sol;
}
$('#editor-validate').addEventListener('click', checkEditor);
$('#editor-save').addEventListener('click', () => {
  if (!checkEditor()) return;
  const saved = loadSaved();
  const custom = [...(saved.customLevels ?? [])];
  const id = `custom-${Date.now()}`;
  custom.push({ id, title: `내 레벨 ${custom.length + 1}`, rows: serializeLevel(editorLevel) });
  saveSaved({ customLevels: custom });
  setEditorStatus('저장했어요! 위쪽 레벨 선택에서 바로 풀어 볼 수 있습니다.', 'ok');
  refreshLevelSelect();
  refreshCustomList();
  els.levelSelect.value = id;
  startPlay(parseLevel(id, custom[custom.length - 1].rows));
});
$('#editor-new').addEventListener('click', newEditorLevel);

// 레벨 코드 내보내기/가져오기 (텍스트 코드 공유)
const codeArea = document.querySelector('#editor-code');
document.querySelector('#editor-export')?.addEventListener('click', () => {
  if (codeArea) codeArea.value = encodeShortCode(editorLevel);
  setEditorStatus('레벨 코드를 복사해 친구에게 보낼 수 있어요.', '');
});
document.querySelector('#editor-import')?.addEventListener('click', () => {
  if (!codeArea) return;
  let level = null;
  let errors = [];
  try {
    level = decodeShortCode(codeArea.value.trim());
  } catch {
    const parsed = parseGridText(codeArea.value);
    level = parsed.level;
    errors = parsed.errors;
  }
  if (!level || errors.length > 0) {
    setEditorStatus(`가져오기 실패: ${errors.map((e) => e.message).join(' ') || '코드를 확인하세요.'}`, 'bad');
    return;
  }
  editorLevel = level;
  const sol = checkEditor();
  if (sol) setEditorStatus('가져온 레벨을 편집기에 불러왔어요. 저장하면 내 레벨이 됩니다.', 'ok');
});

els.editorWidth.addEventListener('change', newEditorLevel);
els.editorHeight.addEventListener('change', newEditorLevel);

function refreshLevelSelect() {
  const saved = loadSaved();
  const all = [
    ...builtinLevels.map((lv) => ({ id: lv.id, title: lv.title ?? lv.id, rows: lv.rows })),
    ...(saved.customLevels ?? []),
  ].sort((a, b) => {
    const done = (loadSaved().best ?? {});
    const da = done[a.id] ? 1 : 0;
    const db = done[b.id] ? 1 : 0;
    if (da !== db) return da - db;
    return 0;
  });
  els.levelSelect.replaceChildren(...all.map((entry) => {
    const opt = document.createElement('option');
    opt.value = entry.id;
    const solved = loadSaved().best?.[entry.id];
    const rowsForEntry = entry.rows ?? builtinLevels.find((b) => b.id === entry.id)?.rows;
    let diff = '';
    if (rowsForEntry) {
      try {
        const sol = solveLevel(parseLevel(entry.id, rowsForEntry));
        if (sol) diff = ` · ${difficultyLabel(sol.moves.length)} (${sol.moves.length}번)`;
      } catch { /* 무시 */ }
    }
    opt.textContent = `${entry.title}${diff}${solved ? ' ✓ 완료' : ''}`;
    return opt;
  }));
}

function refreshCustomList() {
  const saved = loadSaved();
  const list = saved.customLevels ?? [];
  els.customList.replaceChildren(...list.map((entry) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = entry.title;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-ghost';
    del.textContent = '삭제';
    del.addEventListener('click', () => {
      saveSaved({ customLevels: (loadSaved().customLevels ?? []).filter((c) => c.id !== entry.id) });
      refreshCustomList();
      refreshLevelSelect();
    });
    li.append(span, del);
    return li;
  }));
}

els.levelSelect.addEventListener('change', () => {
  const id = els.levelSelect.value;
  const saved = loadSaved();
  const custom = (saved.customLevels ?? []).find((c) => c.id === id);
  const builtin = builtinLevels.find((l) => l.id === id);
  const rows = custom?.rows ?? builtin?.rows;
  if (rows) startPlay(parseLevel(id, rows));
});

// ---------- 로드 ----------
async function init() {
  try {
    const res = await fetch('content/packs/levels.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const pack = await res.json();
    const { ok, errors } = validatePuzzlePack(pack);
    if (!ok) throw new Error(errors.join(', '));
    builtinLevels = pack.levels;
    els.levelSelect.disabled = false;
    refreshLevelSelect();
    renderLibraryCustom();
    startPlay(parseLevel(builtinLevels[0].id, builtinLevels[0].rows));
    newEditorLevel();
  } catch (err) {
    console.error(err);
    els.error.hidden = false;
  }
}

function renderLibraryCustom() { refreshCustomList(); }

init();
initPwa();
