import { createStorage } from './shared/storage.js';
import { runProgram, validateMissionsPack } from './interpreter.js';
import { registerServiceWorker, initPwa } from './pwa.js';
import { reportComplete, reportProgress, reportWeak } from './progress.js';

const STORAGE_KEY = 'coding-playground:v1';
const storage = createStorage();
const $ = (sel) => document.querySelector(sel);
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const els = {
  banner: $('#storage-banner'), error: $('#load-error'),
  missionSelect: $('#mission-select'), missionGoal: $('#mission-goal'),
  board: $('#board'), programList: $('#program-list'), programEmpty: $('#program-empty'),
  hintText: $('#hint-text'), feedback: $('#run-feedback'), record: $('#record-summary'),
};

const BLOCK_LABELS = {
  forward: '앞으로 가기', turnLeft: '왼쪽으로 돌기', turnRight: '오른쪽으로 돌기',
  repeat: '반복하기', ifFrontClear: '앞이 비었으면',
};
const SIMPLE_BLOCKS = ['forward', 'turnLeft', 'turnRight'];
const ARROWS = { N: '⬆️', E: '➡️', S: '⬇️', W: '⬅️' };

let missions = [];
let currentMission = null;
let program = [];
let hintLevel = 0;
let playing = false;
let playTimer = null;
let playCancelled = false;

function loadSaved() { return storage.get(STORAGE_KEY, {}) ?? {}; }
function saveSaved(patch) {
  storage.set(STORAGE_KEY, { ...loadSaved(), ...patch });
  if (!storage.isPersistent) els.banner.hidden = false;
}

function cloneProgram(p) {
  return JSON.parse(JSON.stringify(p ?? []));
}

function defaultBlock(type) {
  if (type === 'repeat') return { repeat: 2, blocks: ['forward'] };
  if (type === 'ifFrontClear') return { ifFrontClear: { blocks: ['forward'] } };
  return type;
}

// ---------- 보드 ----------
function renderBoard(pos) {
  const mission = currentMission;
  if (!mission) return;
  const map = mission.map;
  const wallSet = new Set((map.walls ?? []).map((w) => `${w.x},${w.y}`));
  const starSet = new Set((map.stars ?? []).map((s) => `${s.x},${s.y}`));
  const robotPos = pos ?? { ...map.start };
  els.board.style.gridTemplateColumns = `repeat(${map.width}, 1fr)`;
  const cells = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const k = `${x},${y}`;
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.setAttribute('role', 'gridcell');
      if (wallSet.has(k)) {
        cell.classList.add('is-wall');
        cell.setAttribute('aria-label', '벽');
      } else if (x === robotPos.x && y === robotPos.y) {
        const onGoal = x === map.goal.x && y === map.goal.y;
        cell.classList.add(onGoal ? 'is-robot-on-goal' : 'is-robot');
        cell.textContent = '🤖';
        cell.setAttribute('aria-label', `로봇 (${ARROWS[robotPos.dir] ?? ''})`);
      } else if (x === map.goal.x && y === map.goal.y) {
        cell.classList.add('is-goal');
        cell.textContent = '🚩';
        cell.setAttribute('aria-label', '목표');
      } else if (starSet.has(k)) {
        cell.classList.add('is-star');
        cell.textContent = '⭐';
        cell.setAttribute('aria-label', '별');
      } else {
        cell.setAttribute('aria-label', '빈칸');
      }
      cells.push(cell);
    }
  }
  els.board.replaceChildren(...cells);
}

// ---------- 프로그램 렌더링 ----------
function blockName(block) {
  if (typeof block === 'string') return BLOCK_LABELS[block] ?? block;
  if ('repeat' in block) return BLOCK_LABELS.repeat;
  if ('ifFrontClear' in block) return BLOCK_LABELS.ifFrontClear;
  return '블록';
}

function renderProgramList() {
  els.programEmpty.hidden = program.length > 0;
  const renderBlocks = (blocks, isNested) => blocks.map((block, index) => {
    const isWrapper = typeof block === 'object';
    const li = document.createElement('li');
    li.className = 'block-item';
    li.dataset.index = index;

    const head = document.createElement('div');
    head.className = 'block-head';
    const name = document.createElement('span');
    name.className = 'block-name';
    name.textContent = isNested ? `${index + 1}. ${blockName(block)}` : blockName(block);

    if (isWrapper && 'repeat' in block) {
      const wrap = document.createElement('span');
      wrap.className = 'repeat-control';
      wrap.append(document.createTextNode('반복 '));
      head.append(wrap);
      const select = document.createElement('select');
      select.setAttribute('aria-label', '몇 번 반복할까요?');
      for (let n = 1; n <= 9; n++) {
        const opt = document.createElement('option');
        opt.value = n; opt.textContent = `${n}번`;
        if (block.repeat === n) opt.selected = true;
        select.append(opt);
      }
      select.addEventListener('change', () => {
        block.repeat = Number(select.value);
        persistProgram();
      });
      wrap.append(select, document.createTextNode('번 반복'));
    }
    head.append(name);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn block-delete';
    del.textContent = '지우기';
    del.setAttribute('aria-label', `${blockName(block)} 블록 지우기`);
    del.addEventListener('click', () => {
      blocks.splice(index, 1);
      persistProgram();
      renderProgramList();
    });
    head.append(del);
    li.append(head);

    if (isWrapper) {
      const innerBlocks = 'repeat' in block ? block.blocks : block.ifFrontClear.blocks;
      const nested = document.createElement('div');
      nested.className = 'block-nested';
      nested.append(...renderBlocks(innerBlocks, true));

      const palette = document.createElement('div');
      palette.className = 'inner-palette';
      palette.setAttribute('aria-label', '안에 넣을 블록');
      for (const type of [...SIMPLE_BLOCKS, 'repeat']) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn';
        btn.textContent = `+ ${BLOCK_LABELS[type]}`;
        btn.addEventListener('click', () => {
          innerBlocks.push(defaultBlock(type));
          persistProgram();
          renderProgramList();
        });
        palette.append(btn);
      }
      li.append(nested, palette);
    }
    return li;
  });

  els.programList.replaceChildren(...renderBlocks(program, false));
}

function persistProgram() {
  if (!currentMission) return;
  const saved = loadSaved();
  saveSaved({
    programs: { ...(saved.programs ?? {}), [currentMission.id]: cloneProgram(program) },
  });
}

// ---------- 팔레트 ----------
for (const btn of document.querySelectorAll('[data-add]')) {
  btn.addEventListener('click', () => {
    program.push(defaultBlock(btn.dataset.add));
    persistProgram();
    renderProgramList();
  });
}
$('#clear-button').addEventListener('click', () => {
  program = [];
  persistProgram();
  renderProgramList();
  resetFeedback();
});

// ---------- 힌트 ----------
function refreshHintButton() {
  $('#hint-button').textContent = hintLevel > 0 ? `다음 힌트 보기 (${hintLevel}개 봄)` : '힌트 보기';
}
$('#hint-button').addEventListener('click', () => {
  if (!currentMission) return;
  const hints = currentMission.hints ?? [];
  if (hintLevel >= hints.length) {
    els.hintText.textContent = '더 이상 힌트가 없어요. 블록을 바꿔 보세요!';
    els.hintText.hidden = false;
    return;
  }
  els.hintText.textContent = hints[hintLevel];
  hintLevel += 1;
  els.hintText.hidden = false;
  refreshHintButton();
});

// ---------- 실행 ----------
function resetFeedback() {
  els.feedback.textContent = '';
  els.feedback.className = 'feedback';
  renderBoard(null);
}

function flattenSteps(map, blocks) {
  // 애니메이션용: 실행 과정을 단계별 위치로 펼친다. interpreter와 같은 규칙을 따른다.
  const wallSet = new Set((map.walls ?? []).map((w) => `${w.x},${w.y}`));
  const pos = { ...map.start };
  const frames = [{ ...pos }];
  const deltas = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const right = { N: 'E', E: 'S', S: 'W', W: 'N' };
  const left = { N: 'W', W: 'S', S: 'E', E: 'N' };
  let guard = 0;

  function exec(block) {
    if (guard++ > 2000) return;
    if (typeof block === 'string') {
      if (block === 'turnLeft') { pos.dir = left[pos.dir]; frames.push({ ...pos }); }
      else if (block === 'turnRight') { pos.dir = right[pos.dir]; frames.push({ ...pos }); }
      else if (block === 'forward') {
        const [dx, dy] = deltas[pos.dir];
        const nx = pos.x + dx; const ny = pos.y + dy;
        if (nx >= 0 && ny >= 0 && nx < map.width && ny < map.height && !wallSet.has(`${nx},${ny}`)) {
          pos.x = nx; pos.y = ny;
        }
        frames.push({ ...pos });
      }
      return;
    }
    if ('repeat' in block) {
      for (let i = 0; i < block.repeat; i++) for (const b of block.blocks ?? []) exec(b);
      return;
    }
    if ('ifFrontClear' in block) {
      const [dx, dy] = deltas[pos.dir];
      const nx = pos.x + dx; const ny = pos.y + dy;
      if (nx >= 0 && ny >= 0 && nx < map.width && ny < map.height && !wallSet.has(`${nx},${ny}`)) {
        for (const b of block.ifFrontClear.blocks ?? []) exec(b);
      }
    }
  }
  for (const b of blocks) exec(b);
  return frames;
}

function playSteps(frames, done) {
  playCancelled = false;
  if (reducedMotion() || frames.length <= 1) {
    renderBoard(frames[frames.length - 1]);
    done();
    return;
  }
  let i = 0;
  const tick = () => {
    if (playCancelled) { done(); return; }
    renderBoard(frames[i]);
    i += 1;
    if (i < frames.length) playTimer = setTimeout(tick, 380);
    else done();
  };
  tick();
}

function stopPlayback() {
  if (!playing) return;
  playCancelled = true;
  if (playTimer) clearTimeout(playTimer);
  playing = false;
  const stopBtn = document.querySelector('#stop-button');
  if (stopBtn) stopBtn.hidden = true;
  els.feedback.className = 'feedback is-bad';
  els.feedback.textContent = '실행을 멈췄어요. 블록을 바꿔 다시 실행해 보세요.';
}

$('#run-button').addEventListener('click', () => {
  if (!currentMission || playing) return;
  if (program.length === 0) {
    els.feedback.className = 'feedback is-bad';
    els.feedback.textContent = '블록을 먼저 쌓아 주세요.';
    return;
  }
  playing = true;
  const stopBtnRef = document.querySelector('#stop-button');
  if (stopBtnRef) stopBtnRef.hidden = false;
  const result = runProgram(currentMission.map, cloneProgram(program));
  const frames = flattenSteps(currentMission.map, cloneProgram(program));
  playSteps(frames, () => {
    if (playCancelled) return;
    playing = false;
    if (stopBtnRef) stopBtnRef.hidden = true;
    if (result.success) {
      els.feedback.className = 'feedback is-ok';
      els.feedback.textContent = `미션 성공! ${result.steps}단계로 별 ${result.starsCollected}개를 모두 모았어요.${hintLevel > 0 ? ` (힌트 ${hintLevel}개 사용)` : ''}`;
      const saved = loadSaved();
      const completed = new Set(saved.completed ?? []);
      completed.add(currentMission.id);
      saveSaved({
        completed: [...completed],
        hintUse: { ...(saved.hintUse ?? {}), [currentMission.id]: hintLevel },
      });
      reportProgress('coding-playground', missions.length ? Math.round((completed.size / missions.length) * 100) : 0);
      if (hintLevel > 0) reportWeak('coding-playground', currentMission.id);
      if (completed.size >= missions.length && missions.length > 0) reportComplete('coding-playground');
      refreshRecord();
    } else {
      els.feedback.className = 'feedback is-bad';
      const parts = [];
      if (result.final.x !== currentMission.map.goal.x || result.final.y !== currentMission.map.goal.y) {
        parts.push('목표 지점에 닿지 못했어요');
      }
      if (result.starsCollected < result.starsTotal) {
        parts.push(`별을 ${result.starsCollected}/${result.starsTotal}개 모았어요`);
      }
      els.feedback.textContent = `미션 실패: ${parts.join(' · ')}. 블록을 바꿔 다시 실행해 보세요.`;
    }
  });
});

document.querySelector('#stop-button')?.addEventListener('click', stopPlayback);

// ---------- 미션 전환 ----------
function refreshRecord() {
  const saved = loadSaved();
  const done = saved.completed ?? [];
  const hintUse = saved.hintUse ?? {};
  const hintNote = done.length && Object.values(hintUse).some((n) => n > 0)
    ? ` · 힌트 사용 미션 ${Object.values(hintUse).filter((n) => n > 0).length}개`
    : '';
  els.record.textContent = done.length
    ? `완료한 미션 ${done.length}개 / 전체 ${missions.length}개${hintNote}`
    : '아직 완료한 미션이 없습니다.';
  if (!storage.isPersistent) els.banner.hidden = false;
}

function selectMission(mission) {
  currentMission = mission;
  hintLevel = 0;
  els.hintText.hidden = true;
  refreshHintButton();
  els.missionGoal.textContent = mission.goalText;
  const saved = loadSaved();
  program = cloneProgram(saved.programs?.[mission.id] ?? []);
  renderBoard(null);
  renderProgramList();
  resetFeedback();
}

els.missionSelect.addEventListener('change', () => {
  const mission = missions.find((m) => m.id === els.missionSelect.value);
  if (mission) selectMission(mission);
});

// ---------- 로드 ----------
async function init() {
  try {
    const res = await fetch('content/packs/missions.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const pack = await res.json();
    const { ok, errors } = validateMissionsPack(pack);
    if (!ok) throw new Error(errors.join(', '));
    missions = pack.missions;
    els.missionSelect.replaceChildren(...missions.map((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.title;
      return opt;
    }));
    els.missionSelect.disabled = false;
    selectMission(missions[0]);
    refreshRecord();
  } catch (err) {
    console.error(err);
    els.error.hidden = false;
  }
}

init();
initPwa();


// 의사코드 보기 + 되감기 (P16)
function toPseudocode(blocks, indent = 0) {
  const pad = '  '.repeat(indent);
  const lines = [];
  for (const block of blocks ?? []) {
    if (typeof block === 'string') {
      const label = { forward: '앞으로 가기', turnLeft: '왼쪽으로 돌기', turnRight: '오른쪽으로 돌기' }[block] ?? block;
      lines.push(pad + label);
    } else if ('repeat' in block) {
      lines.push(`${pad}반복 ${block.repeat}번:`);
      lines.push(...toPseudocode(block.blocks, indent + 1));
    } else if ('ifFrontClear' in block) {
      lines.push(`${pad}앞이 비었으면:`);
      lines.push(...toPseudocode(block.ifFrontClear.blocks, indent + 1));
    }
  }
  return lines;
}

document.querySelector('#pseudocode-button')?.addEventListener('click', () => {
  const pre = document.querySelector('#pseudocode');
  if (!pre) return;
  pre.textContent = toPseudocode(program).join('\n') || '(아직 블록이 없습니다)';
  pre.hidden = false;
});

document.querySelector('#rewind-button')?.addEventListener('click', () => {
  if (!currentMission) return;
  renderBoard(null);
  els.feedback.textContent = '처음으로 되감았어요. 실행하기로 다시 볼 수 있습니다.';
});
