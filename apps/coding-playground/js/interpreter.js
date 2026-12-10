// G09 블록 인터프리터 (순수 함수).
// 블록 형식:
//   'forward' | 'turnLeft' | 'turnRight'
//   { repeat: n, blocks: [...] }
//   { ifFrontClear: { blocks: [...] } }
// 실행은 최대 MAX_STEPS 단계로 제한해 무한 반복을 막는다.

export const MAX_STEPS = 500;
export const DIRECTION_NAMES = { N: '북쪽', E: '동쪽', S: '남쪽', W: '서쪽' };

const DELTAS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const TURN_RIGHT = { N: 'E', E: 'S', S: 'W', W: 'N' };
const TURN_LEFT = { N: 'W', W: 'S', S: 'E', E: 'N' };

function cellKey(x, y) { return `${x},${y}`; }

function frontCell(pos) {
  const [dx, dy] = DELTAS[pos.dir];
  return { x: pos.x + dx, y: pos.y + dy };
}

function isFree(map, wallSet, x, y) {
  return x >= 0 && y >= 0 && x < map.width && y < map.height && !wallSet.has(cellKey(x, y));
}

export function runProgram(map, program) {
  if (!map || !map.start) throw new Error('미션 맵에 시작 위치가 없습니다.');
  const wallSet = new Set((map.walls ?? []).map((w) => cellKey(w.x, w.y)));
  const starSet = new Set((map.stars ?? []).map((s) => cellKey(s.x, s.y)));
  const collected = new Set();
  const pos = { x: map.start.x, y: map.start.y, dir: map.start.dir ?? 'E' };
  if (starSet.has(cellKey(pos.x, pos.y))) collected.add(cellKey(pos.x, pos.y));

  let steps = 0;
  let stopped = false;

  function execBlock(block) {
    if (stopped) return;
    if (typeof block === 'string') {
      if (steps >= MAX_STEPS) { stopped = true; return; }
      if (block === 'forward') {
        const next = frontCell(pos);
        if (isFree(map, wallSet, next.x, next.y)) {
          pos.x = next.x; pos.y = next.y;
          steps += 1;
          if (starSet.has(cellKey(pos.x, pos.y))) collected.add(cellKey(pos.x, pos.y));
        }
      } else if (block === 'turnLeft') {
        pos.dir = TURN_LEFT[pos.dir]; steps += 1;
      } else if (block === 'turnRight') {
        pos.dir = TURN_RIGHT[pos.dir]; steps += 1;
      } else {
        throw new Error(`알 수 없는 블록입니다: ${block}`);
      }
      return;
    }
    if (block && typeof block === 'object' && 'repeat' in block) {
      if (!Number.isInteger(block.repeat) || block.repeat < 1) throw new Error('repeat 횟수는 1 이상의 정수여야 합니다.');
      for (let i = 0; i < block.repeat; i++) {
        for (const inner of block.blocks ?? []) execBlock(inner);
        if (stopped) return;
      }
      return;
    }
    if (block && typeof block === 'object' && 'ifFrontClear' in block) {
      const next = frontCell(pos);
      if (isFree(map, wallSet, next.x, next.y)) {
        for (const inner of block.ifFrontClear.blocks ?? []) execBlock(inner);
      }
      return;
    }
    throw new Error(`알 수 없는 블록 형식입니다: ${JSON.stringify(block)}`);
  }

  for (const block of program ?? []) execBlock(block);

  const atGoal = pos.x === map.goal.x && pos.y === map.goal.y;
  const allStars = collected.size >= starSet.size;
  return {
    success: atGoal && allStars,
    steps,
    starsCollected: collected.size,
    starsTotal: starSet.size,
    final: { ...pos },
    hitLimit: stopped,
  };
}

export function validateMission(mission) {
  const errors = [];
  if (!mission || typeof mission !== 'object') return { ok: false, errors: ['미션이 객체가 아닙니다.'] };
  if (!mission.id) errors.push('id가 없습니다.');
  if (!mission.title) errors.push('title이 없습니다.');
  if (!mission.goalText) errors.push('goalText가 없습니다.');
  const map = mission.map;
  if (!map) { errors.push('map이 없습니다.'); return { ok: false, errors }; }
  if (!Number.isInteger(map.width) || map.width < 1 || !Number.isInteger(map.height) || map.height < 1) {
    errors.push('맵 크기가 올바르지 않습니다.');
  }
  if (!map.start || !map.goal) errors.push('시작(start)이나 목표(goal)가 없습니다.');
  const inBounds = (p, name) => {
    if (!p) return;
    if (!(p.x >= 0 && p.y >= 0 && p.x < map.width && p.y < map.height)) {
      errors.push(`${name}이 맵 밖에 있습니다: (${p.x},${p.y})`);
    }
  };
  inBounds(map.start, 'start');
  inBounds(map.goal, 'goal');
  for (const s of map.stars ?? []) inBounds(s, 'star');
  for (const w of map.walls ?? []) inBounds(w, 'wall');
  if (!Array.isArray(mission.solution) || mission.solution.length === 0) {
    errors.push('solution(예시 해법)이 없습니다.');
  } else {
    try {
      const r = runProgram(map, mission.solution);
      if (!r.success) errors.push('예시 해법(solution)으로 미션을 풀 수 없습니다.');
    } catch (err) {
      errors.push(`예시 해법 오류: ${err.message}`);
    }
  }
  if (!Array.isArray(mission.hints) || mission.hints.length < 2) {
    errors.push('힌트가 2개 미만입니다.');
  }
  return { ok: errors.length === 0, errors };
}

export function validateMissionsPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { ok: false, errors: ['팩이 객체가 아닙니다.'] };
  if (pack.schemaVersion !== 1) errors.push('schemaVersion은 1이어야 합니다.');
  if (!pack.id) errors.push('id가 없습니다.');
  if (!pack.title) errors.push('title이 없습니다.');
  if (!Array.isArray(pack.missions) || pack.missions.length === 0) {
    errors.push('missions 배열이 비어 있습니다.');
    return { ok: false, errors };
  }
  const ids = new Set();
  for (const [i, m] of pack.missions.entries()) {
    const at = `missions[${i}](${m?.id ?? '?'})`;
    if (m?.id && ids.has(m.id)) errors.push(`${at}: 중복 id입니다.`);
    if (m?.id) ids.add(m.id);
    const v = validateMission(m);
    for (const e of v.errors) errors.push(`${at}: ${e}`);
  }
  return { ok: errors.length === 0, errors };
}
