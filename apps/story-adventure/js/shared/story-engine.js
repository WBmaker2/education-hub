// G06 스토리 노드 플레이어 엔진 (순수 함수).
// 노드 그래프 검증을 여기서 수행한다: 끊긴 링크, 도달 불가 노드, 사이클, 필수 필드.
// 이 엔진은 G10(3D 역사 탐험)의 내러티브에서도 재사용할 예정이므로 shared 승격 후보로 둔다.

export function validateStoryGraph(nodes) {
  const errors = [];
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return { ok: false, errors: ['nodes가 비어 있습니다.'] };
  }
  const byId = new Map();
  for (const n of nodes) {
    if (byId.has(n.id)) errors.push(`중복 노드 id: ${n.id}`);
    byId.set(n.id, n);
  }
  if (!byId.has('start')) errors.push('start 노드가 없습니다.');

  for (const n of nodes) {
    if (n.ending) continue;
    if (!Array.isArray(n.choices) || n.choices.length === 0) {
      errors.push(`노드 ${n.id}: 선택지(choices)가 없거나 결말(ending)이 없습니다.`);
      continue;
    }
    for (const c of n.choices) {
      if (!byId.has(c.next)) errors.push(`노드 ${n.id}: 없는 노드로 연결됨 (${c.next})`);
    }
  }

  // 도달 가능성 (start에서 BFS)
  const reachable = new Set();
  const onStack = new Set();
  const visit = (id) => {
    if (onStack.has(id)) {
      errors.push(`순환이 발견됨: ${id}`);
      return;
    }
    if (reachable.has(id)) return;
    const node = byId.get(id);
    if (!node) return;
    reachable.add(id);
    onStack.add(id);
    if (!node.ending) {
      for (const c of node.choices ?? []) visit(c.next);
    }
    onStack.delete(id);
  };
  if (byId.has('start')) visit('start');
  for (const n of nodes) {
    if (!reachable.has(n.id)) errors.push(`도달할 수 없는 노드: ${n.id}`);
  }

  return { ok: errors.length === 0, errors };
}

export function validateStoryPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return { ok: false, errors: ['팩이 객체가 아닙니다.'] };
  if (pack.schemaVersion !== 1) errors.push('schemaVersion은 1이어야 합니다.');
  if (!pack.id) errors.push('id가 없습니다.');
  if (!pack.title) errors.push('title이 없습니다.');
  if (!pack.authorNote && pack.schemaVersion === 1 && !pack.title) {
    errors.push('title이 없습니다.');
  }
  if (!Array.isArray(pack.nodes) || pack.nodes.length === 0) {
    errors.push('nodes가 비어 있습니다.');
    return { ok: false, errors };
  }
  for (const [i, n] of pack.nodes.entries()) {
    const at = `nodes[${i}](${n?.id ?? '?'})`;
    if (!n || typeof n !== 'object') { errors.push(`${at}: 객체가 아닙니다.`); continue; }
    if (!n.id) errors.push(`${at}: id가 없습니다.`);
    if (!n.text) errors.push(`${at}: text가 없습니다.`);
    if (n.ending) continue;
    if (!Array.isArray(n.choices)) { errors.push(`${at}: 선택지(choices)나 결말(ending)이 필요합니다.`); continue; }
    for (const [j, c] of n.choices.entries()) {
      if (!c.label) errors.push(`${at}.choices[${j}]: label이 없습니다.`);
      if (!c.next) errors.push(`${at}.choices[${j}]: next가 없습니다.`);
    }
  }
  const graph = validateStoryGraph(pack.nodes);
  errors.push(...graph.errors);
  return { ok: errors.length === 0, errors };
}

export function createPlayer(pack) {
  const byId = new Map(pack.nodes.map((n) => [n.id, n]));
  return {
    pack,
    byId,
    path: ['start'],
    current() { return byId.get(this.path[this.path.length - 1]); },
    get finished() { return Boolean(this.current()?.ending); },
  };
}

export function choose(player, index) {
  const node = player.current();
  if (node?.ending) throw new Error('이미 결말에 도달했습니다. 선택지를 고를 수 없습니다.');
  const choices = node?.choices ?? [];
  if (!Number.isInteger(index) || index < 0 || index >= choices.length) {
    throw new Error(`선택지 번호가 잘못되었습니다: ${index}`);
  }
  const next = choices[index].next;
  const byId = player.byId;
  if (!byId.has(next)) throw new Error(`없는 노드입니다: ${next}`);
  const nextPlayer = createPlayer(player.pack);
  nextPlayer.path = [...player.path, next];
  return nextPlayer;
}

export function sceneSummary(text, maxLen = 40) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function comprehensionQuestion(node) {
  if (!node || node.ending) return null;
  const choices = node.choices ?? [];
  if (choices.length === 0) return null;
  const firstLabel = choices[0].label;
  const others = choices.slice(1).map((c) => c.label);
  const distractors = others.length >= 1 ? others.slice(0, 2) : ['아무것도 하지 않는다'];
  return {
    prompt: '이 장면에서 한 핵심 행동은 무엇인가요?',
    answer: firstLabel,
    choices: [firstLabel, ...distractors],
    explanation: `첫 번째 선택지(${firstLabel})가 이 장면의 핵심 행동입니다.`,
  };
}

export function endingOf(player) {
  return player.current()?.ending ?? null;
}
