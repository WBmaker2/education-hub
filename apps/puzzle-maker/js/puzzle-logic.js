// G08 퍼즐(소코반식 상자 밀기) 핵심 로직 — 순수 함수.
// 맵 기호: # 벽, ' ' 빈칸, @ 플레이어, $ 상자, . 목표, * 목표 위 상자, + 목표 위 플레이어
// 좌표계: x는 열(0부터), y는 행(0부터).

export const CELL = { WALL: '#', EMPTY: ' ', PLAYER: '@', BOX: '$', GOAL: '.', BOX_ON_GOAL: '*', PLAYER_ON_GOAL: '+' };

export const DIRECTIONS = {
  U: { dx: 0, dy: -1 },
  D: { dx: 0, dy: 1 },
  L: { dx: -1, dy: 0 },
  R: { dx: 1, dy: 0 },
};

const key = (x, y) => `${x},${y}`;

export function createLevel(width, height) {
  const walls = new Set();
  for (let x = 0; x < width; x++) { walls.add(key(x, 0)); walls.add(key(x, height - 1)); }
  for (let y = 0; y < height; y++) { walls.add(key(0, y)); walls.add(key(width - 1, y)); }
  return {
    id: 'custom', title: '', width, height,
    walls: [...walls].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; }),
    player: null, boxes: [], goals: [],
  };
}

export function parseLevel(id, rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('레벨 행이 비어 있습니다.');
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  const walls = []; const boxes = []; const goals = [];
  let player = null;

  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      switch (ch) {
        case CELL.WALL: walls.push({ x, y }); break;
        case CELL.EMPTY: break;
        case CELL.PLAYER:
          if (player) throw new Error('플레이어가 두 명입니다.');
          player = { x, y }; break;
        case CELL.BOX: boxes.push({ x, y }); break;
        case CELL.GOAL: goals.push({ x, y }); break;
        case CELL.BOX_ON_GOAL: boxes.push({ x, y }); goals.push({ x, y }); break;
        case CELL.PLAYER_ON_GOAL:
          if (player) throw new Error('플레이어가 두 명입니다.');
          player = { x, y }; goals.push({ x, y }); break;
        default: throw new Error(`알 수 없는 문자입니다: "${ch}" (${x},${y})`);
      }
    });
  });

  return { id, title: '', width, height, walls, player, boxes, goals };
}

export function serializeLevel(level) {
  const wallSet = new Set(level.walls.map((w) => key(w.x, w.y)));
  const goalSet = new Set(level.goals.map((g) => key(g.x, g.y)));
  const boxSet = new Set(level.boxes.map((b) => key(b.x, b.y)));
  const rows = [];
  for (let y = 0; y < level.height; y++) {
    let row = '';
    for (let x = 0; x < level.width; x++) {
      const k = key(x, y);
      if (wallSet.has(k)) row += CELL.WALL;
      else if (level.player && level.player.x === x && level.player.y === y) {
        row += goalSet.has(k) ? CELL.PLAYER_ON_GOAL : CELL.PLAYER;
      } else if (boxSet.has(k)) row += goalSet.has(k) ? CELL.BOX_ON_GOAL : CELL.BOX;
      else if (goalSet.has(k)) row += CELL.GOAL;
      else row += CELL.EMPTY;
    }
    rows.push(row);
  }
  return rows;
}

export function validateLevel(level) {
  const errors = [];
  if (!level.player) errors.push('플레이어(@)가 없습니다.');
  if (level.boxes.length === 0) errors.push('상자($)가 없습니다.');
  if (level.goals.length === 0) errors.push('목표(.)가 없습니다.');
  if (level.boxes.length !== level.goals.length) {
    errors.push(`상자(${level.boxes.length}개)와 목표(${level.goals.length}개)의 수가 다릅니다.`);
  }
  return { ok: errors.length === 0, errors };
}

function cloneState(level) {
  return {
    ...level,
    player: level.player ? { ...level.player } : null,
    boxes: level.boxes.map((b) => ({ ...b })),
  };
}

function step(state, dir, wallSet) {
  const { dx, dy } = DIRECTIONS[dir];
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  if (wallSet.has(key(nx, ny))) return state;

  const boxIndex = state.boxes.findIndex((b) => b.x === nx && b.y === ny);
  if (boxIndex >= 0) {
    const bx = nx + dx; const by = ny + dy;
    if (wallSet.has(key(bx, by))) return state;
    if (state.boxes.some((b) => b.x === bx && b.y === by)) return state;
    const next = cloneState(state);
    next.boxes[boxIndex] = { x: bx, y: by };
    next.player = { x: nx, y: ny };
    return next;
  }
  const next = cloneState(state);
  next.player = { x: nx, y: ny };
  return next;
}

export function applyMoves(level, moves) {
  const wallSet = new Set(level.walls.map((w) => key(w.x, w.y)));
  let state = cloneState(level);
  for (const move of moves) {
    if (!DIRECTIONS[move]) throw new Error(`잘못된 이동입니다: ${move}`);
    state = step(state, move, wallSet);
  }
  return state;
}

function stateKey(state) {
  const boxes = state.boxes.map((b) => key(b.x, b.y)).sort().join(';');
  return `${state.player.x},${state.player.y}|${boxes}`;
}

function isSolved(state) {
  const goalSet = new Set(state.goals.map((g) => key(g.x, g.y)));
  return state.boxes.every((b) => goalSet.has(key(b.x, b.y)));
}

/**
 * BFS 솔버: 플레이어 이동까지 포함한 최소 이동 수의 해를 찾는다.
 * 풀 수 없으면 null. 상태 수는 상자 배치 × 플레이어 위치로, 작은 레벨(≤6×6, 상자 ≤3)에 적합하다.
 */
export function explainUnsolvable(level) {
  const v = validateLevel(level);
  if (!v.ok) return `풀 수 없습니다: ${v.errors.join(' ')}`;
  if (solveLevel(level)) return '';
  const wallSet = new Set(level.walls.map((w) => `${w.x},${w.y}`));
  const goalSet = new Set(level.goals.map((g) => `${g.x},${g.y}`));
  for (const box of level.boxes) {
    if (goalSet.has(`${box.x},${box.y}`)) continue;
    const up = wallSet.has(`${box.x},${box.y - 1}`);
    const down = wallSet.has(`${box.x},${box.y + 1}`);
    const left = wallSet.has(`${box.x - 1},${box.y}`);
    const right = wallSet.has(`${box.x + 1},${box.y}`);
    if ((up && down) || (left && right)) {
      return `풀 수 없습니다: 상자(${box.x + 1}, ${box.y + 1})가 벽 사이에 끼어 움직일 수 없습니다.`;
    }
    if (up && left) return `풀 수 없습니다: 상자(${box.x + 1}, ${box.y + 1})가 모퉁이에 갇혔습니다.`;
  }
  return '풀 수 없습니다: 상자를 벽에서 떼어 다시 배치해 보세요.';
}

export function solveLevel(level, maxStates = 200000) {
  const wallSet = new Set(level.walls.map((w) => key(w.x, w.y)));
  const start = cloneState(level);
  if (isSolved(start)) return { moves: [] };
  const visited = new Set([stateKey(start)]);
  const queue = [{ state: start, moves: [] }];
  let head = 0;
  while (head < queue.length) {
    if (visited.size > maxStates) return null;
    const { state, moves } = queue[head++];
    for (const dir of Object.keys(DIRECTIONS)) {
      const next = step(state, dir, wallSet);
      if (next === state) continue;
      const k = stateKey(next);
      if (visited.has(k)) continue;
      visited.add(k);
      const nextMoves = [...moves, dir];
      if (isSolved(next)) return { moves: nextMoves };
      queue.push({ state: next, moves: nextMoves });
    }
  }
  return null;
}
