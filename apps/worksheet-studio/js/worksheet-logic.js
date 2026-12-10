// G03 워크시트 생성 로직 (순수 함수).
// 변환 절차: 긴 텍스트를 "문제 | 정답 | 해설" 줄 단위로 파싱해 문항 목록으로 만든다.
import { randInt } from './shared/rng.js';

export function parseImportedLines(text) {
  const questions = [];
  const errors = [];
  const seenPrompts = new Set();
  const lines = String(text ?? '').split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    if (raw.trim() === '') return;
    const parts = raw.split('|').map((s) => s.trim());
    if (parts.length < 2) {
      errors.push({ line: lineNo, message: '구분자 "|"가 없습니다. "문제 | 정답" 형식으로 적어 주세요.' });
      return;
    }
    const [prompt, answer, explanation = ''] = parts;
    if (!prompt) { errors.push({ line: lineNo, message: '문제(prompt)가 비어 있습니다.' }); return; }
    if (!answer) { errors.push({ line: lineNo, message: '정답(answer)이 비어 있습니다.' }); return; }
    if (seenPrompts.has(prompt)) { errors.push({ line: lineNo, message: '이전 줄과 같은 문제입니다.' }); return; }
    seenPrompts.add(prompt);
    questions.push({
      id: `imported-${questions.length + 1}`,
      prompt, answer, hint: '', explanation,
    });
  });
  return { questions, errors };
}

function shuffle(rng, items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function makeChoices(rng, answer, allAnswers) {
  const answerStr = String(answer);
  const values = new Set([answerStr]);
  const numeric = Number(answerStr);
  const isNumeric = answerStr.trim() !== '' && Number.isFinite(numeric);

  if (isNumeric) {
    for (const c of [numeric + 1, numeric - 1, numeric + 10, numeric - 10, numeric + 2]) {
      if (values.size >= 4) break;
      if (c >= 0) values.add(String(Math.round(c * 100) / 100));
    }
    let guard = 0;
    while (values.size < 4 && guard < 50) {
      guard += 1;
      values.add(String(Math.max(0, Math.round((numeric + randInt(rng, -9, 9)) * 100) / 100)));
    }
  } else {
    for (const other of shuffle(rng, allAnswers.map(String).filter((a) => a !== answerStr))) {
      if (values.size >= 4) break;
      values.add(other);
    }
    let guard = 0;
    while (values.size < 4 && guard < 50) {
      guard += 1;
      values.add(`${answerStr} 보기 ${guard}`);
    }
  }
  return shuffle(rng, [...values]).slice(0, 4);
}

export function buildWorksheet(rng, questions, { type = 'short', shuffleOrder = false } = {}) {
  const allAnswers = questions.map((q) => String(q.answer));
  const ordered = shuffleOrder ? shuffle(rng, questions) : [...questions];
  return ordered.map((q, i) => {
    const itemType = type === 'mixed'
      ? (randInt(rng, 0, 1) === 0 ? 'short' : 'choice')
      : type;
    return {
      number: i + 1,
      id: q.id,
      prompt: q.prompt,
      answer: String(q.answer),
      explanation: q.explanation ?? '',
      hint: q.hint ?? '',
      type: itemType,
      choices: itemType === 'choice' ? makeChoices(rng, q.answer, allAnswers) : null,
    };
  });
}

/**
 * 오답 재출력: 틀린 문항 id 집합만 남긴다. 비어 있으면 전체를 반환한다
 * (틀린 게 없으면 전체 복습본을 만든다는 뜻).
 */
export function filterWrongOnly(questions, wrongIds) {
  if (!wrongIds || wrongIds.size === 0) return [...questions];
  return questions.filter((q) => wrongIds.has(q.id));
}

export function sortQuestions(questions, mode = 'original') {
  const arr = [...questions];
  if (mode === 'easy-first') {
    return arr.sort((a, b) => String(a.prompt).length - String(b.prompt).length);
  }
  if (mode === 'hard-first') {
    return arr.sort((a, b) => String(b.prompt).length - String(a.prompt).length);
  }
  return arr;
}

export function moveQuestion(questions, from, to) {
  const arr = [...questions];
  if (from < 0 || from >= arr.length || to < 0 || to >= arr.length) return arr;
  const [item] = arr.splice(from, 1);
  arr.splice(to, 0, item);
  return arr;
}

export function estimatePages(questionCount, perPage = 8) {
  if (!questionCount || questionCount <= 0) return 0;
  return Math.ceil(questionCount / perPage);
}

export function normalizePackForSharing(pack) {
  return {
    schemaVersion: 1,
    id: pack.id,
    title: pack.title,
    subject: pack.subject ?? '',
    grade: pack.grade ?? '',
    unit: pack.unit ?? '',
    source: 'worksheet-studio',
    questions: (pack.questions ?? []).map((q) => ({
      id: q.id,
      prompt: q.prompt,
      answer: q.answer,
      hint: q.hint ?? '',
      explanation: q.explanation ?? '',
    })),
  };
}

/** 팩을 JSON 텍스트로 내보낸다 (교사가 저장·공유). */
export function serializePack(pack) {
  return JSON.stringify(pack, null, 2);
}

/** 가져온 JSON 텍스트를 검증해 팩으로 만든다. */
export function parsePackJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text ?? ''));
  } catch {
    return { ok: false, pack: null, errors: ['JSON 형식이 아닙니다.'] };
  }
  const errors = [];
  if (!parsed || typeof parsed !== 'object') errors.push('팩이 객체가 아닙니다.');
  if (parsed?.schemaVersion !== 1) errors.push('schemaVersion은 1이어야 합니다.');
  if (!Array.isArray(parsed?.questions) || parsed.questions.length === 0) {
    errors.push('questions 배열이 비어 있습니다.');
  }
  return { ok: errors.length === 0, pack: parsed, errors };
}
