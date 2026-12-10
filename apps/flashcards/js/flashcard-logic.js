// G02 플래시카드 핵심 로직 (순수 함수). rng는 shared createRng를 주입받는다.
import { randInt } from './shared/rng.js';

export function shuffle(rng, items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildMatchTiles(rng, cards, pairCount = 6) {
  const picked = shuffle(rng, cards).slice(0, Math.min(pairCount, cards.length));
  const tiles = picked.flatMap((c) => [
    { tileId: `${c.id}:word`, cardId: c.id, kind: 'word', text: c.front },
    { tileId: `${c.id}:meaning`, cardId: c.id, kind: 'meaning', text: c.back },
  ]);
  return shuffle(rng, tiles);
}

export function isMatch(a, b) {
  return Boolean(a && b && a.tileId !== b.tileId && a.cardId === b.cardId);
}

// 간격 반복 (로컬 우선): 단계별 간격(일) 0,1,3,7,14...
export const REVIEW_INTERVALS = [0, 1, 3, 7, 14, 30];

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function recordReview(state, cardId, correct, today) {
  const prev = state?.[cardId] ?? { step: 0, due: today, reviews: 0 };
  const step = correct
    ? Math.min((prev.step ?? 0) + 1, REVIEW_INTERVALS.length - 1)
    : 0;
  // 틀리면 0단계로 떨어지지만 오늘 다시 보지 않도록 내일로 미룬다.
  const interval = correct ? REVIEW_INTERVALS[step] : 1;
  return {
    ...state,
    [cardId]: {
      step,
      due: addDays(today, interval),
      reviews: (prev.reviews ?? 0) + 1,
      lastAt: today,
      lastCorrect: Boolean(correct),
    },
  };
}

export function dueCards(cards, state, today) {
  return cards.filter((card) => {
    const rec = state?.[card.id];
    if (!rec) return true;
    return (rec.due ?? today) <= today;
  });
}

const EMOJI_HINTS = {
  apple: '🍎', banana: '🍌', book: '📖', school: '🏫', friend: '🧑‍🤝‍🧑',
  water: '💧', happy: '😊', run: '🏃', sing: '🎤', read: '📚',
  mountain: '⛰️', river: '🏞️', sun: '☀️', moon: '🌙', star: '⭐',
  flower: '🌸', tree: '🌳', dog: '🐶', cat: '🐱', bird: '🐦', fish: '🐟',
  house: '🏠', door: '🚪', window: '🪟',
  pencil: '✏️', eraser: '🧽', notebook: '📓', desk: '🪑',
};

export function emojiHintFor(front) {
  const key = String(front ?? '').trim().toLowerCase();
  return EMOJI_HINTS[key] ?? '';
}

export function speechLangFor(text) {
  return /[a-zA-Z]/.test(String(text ?? '')) ? 'en-US' : 'ko-KR';
}

export function filterKnownOnly(cards, knownIds, onlyKnown = true) {
  if (!onlyKnown) return [...cards];
  const known = knownIds instanceof Set ? knownIds : new Set(knownIds ?? []);
  return cards.filter((c) => known.has(c.id));
}

export function deckGoalProgress(cards, knownIds, goalCount) {
  const goal = Number(goalCount);
  if (!goal || goal <= 0) return 0;
  const known = knownIds instanceof Set ? knownIds : new Set(knownIds ?? []);
  const hit = cards.filter((c) => known.has(c.id)).length;
  return Math.min(100, Math.round((hit / goal) * 100));
}

export function buildQuiz(rng, cards, count = 10) {
  const picked = shuffle(rng, cards).slice(0, Math.min(count, cards.length));
  return picked.map((card) => {
    const distractors = shuffle(rng, cards.filter((c) => c.id !== card.id))
      .slice(0, 3).map((c) => c.back);
    return {
      cardId: card.id,
      prompt: card.front,
      hint: card.hint,
      answer: card.back,
      example: card.example ?? '',
      choices: shuffle(rng, [card.back, ...distractors]),
    };
  });
}
