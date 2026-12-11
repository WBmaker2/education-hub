import { createRng } from './shared/rng.js';
import { scoreAnswer } from './shared/scoring.js';
import { createStorage } from './shared/storage.js';
import { validateCardPack } from './card-pack.js';
import { shuffle, buildMatchTiles, isMatch, buildQuiz, recordReview, dueCards, emojiHintFor, speechLangFor, filterKnownOnly, deckGoalProgress } from './flashcard-logic.js';
import { registerServiceWorker, initPwa } from './pwa.js';
import { reportComplete, reportProgress, reportWeak } from './progress.js';

const STORAGE_KEY = 'flashcards:v1';
const DECK_FILES = [
  { file: 'korean-vocab.json', label: '초등 어휘 (국어)' },
  { file: 'english-basic.json', label: '기본 단어 (영어)' },
  { file: 'idioms.json', label: '사자성어 (국어)' },
  { file: 'school-english.json', label: '학교 생활 영어 (영어)' },
  { file: 'korean-grade45-vocab.json', label: '교과 어휘 (초등 4~5)' },
];
const MATCH_PAIRS = 6;

const storage = createStorage();
const $ = (sel) => document.querySelector(sel);

const els = {
  banner: $('#storage-banner'), error: $('#load-error'),
  setup: $('#screen-setup'), learn: $('#screen-learn'),
  match: $('#screen-match'), quiz: $('#screen-quiz'),
  deckSelect: $('#deck-select'), startButton: $('#start-button'),
  record: $('#record-summary'),
  // learn
  learnProgress: $('#learn-progress'), flashCard: $('#flash-card'),
  cardFront: $('#card-front'), cardBack: $('#card-back'), cardExample: $('#card-example'),
  learnHint: $('#learn-hint'), learnFeedback: $('#learn-feedback'),
  prevButton: $('#prev-button'), nextButton: $('#next-button'),
  learnDone: $('#learn-done'), learnDoneText: $('#learn-done-text'),
  retryUnknown: $('#retry-unknown-button'),
  // match
  matchGrid: $('#match-grid'), matchFound: $('#match-found'),
  matchTries: $('#match-tries'), matchScore: $('#match-score'),
  matchFeedback: $('#match-feedback'), matchDone: $('#match-done'),
  matchDoneText: $('#match-done-text'),
  // quiz
  quizScore: $('#quiz-score'), quizCombo: $('#quiz-combo'), quizCount: $('#quiz-count'),
  quizPrompt: $('#quiz-prompt'), quizHint: $('#quiz-hint'), quizChoices: $('#quiz-choices'),
  quizFeedback: $('#quiz-feedback'), quizDone: $('#quiz-done'), quizDoneText: $('#quiz-done-text'),
};

const packs = new Map();
let learn = null;
let match = null;
let quiz = null;

function loadSaved() {
  return storage.get(STORAGE_KEY, {}) ?? {};
}
function saveSaved(patch) {
  const saved = { ...loadSaved(), ...patch };
  storage.set(STORAGE_KEY, saved);
  if (!storage.isPersistent) els.banner.hidden = false;
  return saved;
}
function knownIdsFor(packId) {
  return new Set(loadSaved().known?.[packId] ?? []);
}

function refreshRecord() {
  const saved = loadSaved();
  const parts = [];
  for (const pack of packs.values()) {
    const n = knownIdsFor(pack.id).size;
    const goal = Number(saved.deckGoals?.[pack.id] ?? 0);
    const pct = deckGoalProgress(pack.cards, knownIdsFor(pack.id), goal);
    if (n > 0) parts.push(goal > 0 ? `${pack.title} 아는 카드 ${n}/${goal}장 (${pct}%)` : `${pack.title} 아는 카드 ${n}장`);
  }
  if (saved.bestQuiz) parts.push(`뜻 맞히기 최고 ${saved.bestQuiz}점`);
  if (saved.bestMatch) parts.push(`짝 맞추기 최고 ${saved.bestMatch}점`);
  els.record.textContent = parts.length ? parts.join(' · ') : '아직 학습 기록이 없습니다. 카드를 뒤집어 보세요.';
  if (!storage.isPersistent) els.banner.hidden = false;
}

function showScreen(name) {
  els.setup.hidden = name !== 'setup';
  els.learn.hidden = name !== 'learn';
  els.match.hidden = name !== 'match';
  els.quiz.hidden = name !== 'quiz';
  const heading = {
    setup: '#setup-title', learn: '#learn-title', match: '#match-title', quiz: '#quiz-title',
  }[name];
  $(heading).focus();
}

// ---------- 학습 ----------
function startLearn(pack, queue) {
  learn = { pack, queue, index: 0, flipped: false };
  els.learnDone.hidden = true;
  renderLearnCard();
  showScreen('learn');
  els.flashCard.focus();
}

function renderLearnCard() {
  const card = learn.queue[learn.index];
  learn.flipped = false;
  els.flashCard.classList.remove('is-flipped');
  els.flashCard.setAttribute('aria-pressed', 'false');
  els.flashCard.setAttribute('aria-label', '카드를 뒤집어 뜻 보기');
  els.cardFront.textContent = card.front;
  const emojiEl = document.querySelector('#card-emoji');
  if (emojiEl) emojiEl.textContent = emojiHintFor(card.front);
  els.cardBack.textContent = card.back;
  els.cardExample.textContent = card.example ?? '';
  els.learnHint.hidden = true;
  els.learnHint.textContent = '';
  const known = knownIdsFor(learn.pack.id);
  els.learnProgress.textContent =
    `${learn.index + 1} / ${learn.queue.length}장 · 이 덱에서 아는 카드 ${known.size}장`;
  els.prevButton.disabled = learn.index === 0;
  els.nextButton.disabled = learn.index >= learn.queue.length - 1;
}

function flipCard() {
  learn.flipped = !learn.flipped;
  els.flashCard.classList.toggle('is-flipped', learn.flipped);
  els.flashCard.setAttribute('aria-pressed', String(learn.flipped));
  els.flashCard.setAttribute('aria-label', learn.flipped ? '카드를 뒤집어 단어로 돌아가기' : '카드를 뒤집어 뜻 보기');
}

function markCurrent(known) {
  const card = learn.queue[learn.index];
  const saved = loadSaved();
  const knownMap = { ...(saved.known ?? {}) };
  const set = new Set(knownMap[learn.pack.id] ?? []);
  if (known) set.add(card.id); else set.delete(card.id);
  knownMap[learn.pack.id] = [...set];
  const today = new Date().toISOString().slice(0, 10);
  const reviews = recordReview(saved.reviews?.[learn.pack.id] ?? {}, card.id, known, today);
  saveSaved({ known: knownMap, reviews: { ...(saved.reviews ?? {}), [learn.pack.id]: reviews } });
  els.learnFeedback.textContent = known
    ? '알았어요로 표시했습니다.'
    : '몰라요로 표시했습니다. 나중에 다시 만나요.';
  els.learnFeedback.className = 'feedback';
  if (learn.index >= learn.queue.length - 1) finishLearn();
  else { learn.index += 1; renderLearnCard(); }
}

function finishLearn() {
  const saved = loadSaved();
  const known = new Set(saved.known?.[learn.pack.id] ?? []);
  const unknown = learn.pack.cards.filter((c) => !known.has(c.id));
  const today = new Date().toISOString().slice(0, 10);
  const dueCount = dueCards(learn.pack.cards, loadSaved().reviews?.[learn.pack.id] ?? {}, today).length;
  els.learnDoneText.textContent =
    `학습 끝! 이 덱에서 아는 카드 ${known.size}장, 아직 모르는 카드 ${unknown.length}장입니다. 오늘 복습할 카드 ${dueCount}장입니다.`;
  els.retryUnknown.disabled = unknown.length === 0;
  els.learnDone.hidden = false;
  reportProgress('flashcards', learn.pack.cards.length ? Math.round((known.size / learn.pack.cards.length) * 100) : 0);
  if (unknown.length > 0) reportWeak('flashcards', learn.pack.id);
  if (unknown.length === 0 && learn.pack.cards.length > 0) reportComplete('flashcards');
  refreshRecord();
}

// ---------- 매칭 ----------
function startMatch(pack, rng) {
  const tiles = buildMatchTiles(rng, pack.cards, MATCH_PAIRS);
  match = {
    pack, tiles, openEl: null, openTile: null,
    found: 0, tries: 0, mismatches: 0, locked: false,
  };
  els.matchDone.hidden = true;
  els.matchFeedback.textContent = '';
  renderMatchHud();
  els.matchGrid.replaceChildren(...tiles.map((tile) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tile';
    btn.dataset.tileId = tile.tileId;
    btn.textContent = '?';
    btn.setAttribute('aria-label', '뒤집지 않은 타일');
    btn.addEventListener('click', () => flipTile(btn, tile));
    return btn;
  }));
  showScreen('match');
}

function matchScoreValue() {
  return Math.max(0, match.found * 100 - match.mismatches * 10);
}

function renderMatchHud() {
  els.matchFound.textContent = `${match.found} / ${MATCH_PAIRS}`;
  els.matchTries.textContent = match.tries;
  els.matchScore.textContent = matchScoreValue();
}

function flipTile(btn, tile) {
  if (!match || match.locked || btn.classList.contains('is-matched') || btn.classList.contains('is-open')) return;
  btn.classList.add('is-open');
  btn.textContent = tile.text;
  btn.setAttribute('aria-label', tile.text);

  if (!match.openEl) {
    match.openEl = btn; match.openTile = tile;
    return;
  }
  const firstBtn = match.openEl; const firstTile = match.openTile;
  match.openEl = null; match.openTile = null;
  match.tries += 1;

  if (isMatch(firstTile, tile)) {
    firstBtn.classList.add('is-matched'); btn.classList.add('is-matched');
    firstBtn.disabled = true; btn.disabled = true;
    match.found += 1;
    els.matchFeedback.className = 'feedback is-ok';
    els.matchFeedback.textContent = '짝을 맞혔어요! +100점';
    renderMatchHud();
    if (match.found >= MATCH_PAIRS) finishMatch();
  } else {
    match.mismatches += 1;
    match.locked = true;
    els.matchFeedback.className = 'feedback is-bad';
    els.matchFeedback.textContent = '짝이 아니에요. 다시 뒤집어 보세요.';
    renderMatchHud();
    setTimeout(() => {
      firstBtn.classList.remove('is-open'); btn.classList.remove('is-open');
      firstBtn.textContent = '?'; btn.textContent = '?';
      firstBtn.setAttribute('aria-label', '뒤집지 않은 타일');
      btn.setAttribute('aria-label', '뒤집지 않은 타일');
      match.locked = false;
    }, 850);
  }
}

function finishMatch() {
  const score = matchScoreValue();
  const saved = loadSaved();
  saveSaved({ bestMatch: Math.max(saved.bestMatch ?? 0, score) });
  els.matchDoneText.textContent = `완성! 시도 ${match.tries}번으로 ${score}점을 얻었어요.`;
  els.matchDone.hidden = false;
  refreshRecord();
  $('#match-again').focus();
}

// ---------- 퀴즈 ----------
function startQuiz(pack, rng) {
  const questions = buildQuiz(rng, pack.cards, 10);
  quiz = { pack, questions, index: 0, score: 0, combo: 0, maxCombo: 0, correct: 0, locked: false };
  els.quizDone.hidden = true;
  renderQuizQuestion();
  showScreen('quiz');
}

function renderQuizQuestion() {
  const q = quiz.questions[quiz.index];
  quiz.locked = false;
  els.quizPrompt.textContent = q.prompt;
  els.quizHint.hidden = true;
  els.quizFeedback.textContent = '';
  els.quizFeedback.className = 'feedback';
  els.quizScore.textContent = quiz.score;
  els.quizCombo.textContent = quiz.combo;
  els.quizCount.textContent = `${quiz.index + 1} / ${quiz.questions.length}`;
  els.quizChoices.replaceChildren(...q.choices.map((choice) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.dataset.value = choice;
    btn.textContent = choice;
    btn.addEventListener('click', () => answerQuiz(choice));
    return btn;
  }));
}

function answerQuiz(choice) {
  if (!quiz || quiz.locked) return;
  const q = quiz.questions[quiz.index];
  const correct = choice === q.answer;
  quiz.locked = true;
  const scored = scoreAnswer({ correct, combo: quiz.combo, timeLeftSec: 0, totalSec: 0 });
  quiz.score += scored.points;
  quiz.combo = scored.combo;
  quiz.maxCombo = Math.max(quiz.maxCombo, quiz.combo);
  if (correct) quiz.correct += 1;

  for (const btn of els.quizChoices.children) {
    btn.disabled = true;
    if (btn.dataset.value === q.answer) btn.classList.add('is-correct');
    else if (btn.dataset.value === choice) btn.classList.add('is-wrong');
  }
  els.quizFeedback.className = `feedback ${correct ? 'is-ok' : 'is-bad'}`;
  els.quizFeedback.textContent = correct
    ? `정답! +${scored.points}점${quiz.combo >= 2 ? ` · ${quiz.combo}콤보` : ''}${q.example ? ` — ${q.example}` : ''}`
    : `아쉬워요. 정답은 ${q.answer}입니다.${q.example ? ` — ${q.example}` : ''}`;
  els.quizScore.textContent = quiz.score;
  els.quizCombo.textContent = quiz.combo;

  const saved = loadSaved();
  const knownMap = { ...(saved.known ?? {}) };
  const set = new Set(knownMap[quiz.pack.id] ?? []);
  if (correct) set.add(q.cardId); else set.delete(q.cardId);
  knownMap[quiz.pack.id] = [...set];
  saveSaved({ known: knownMap });

  setTimeout(() => {
    if (!quiz) return;
    quiz.index += 1;
    if (quiz.index >= quiz.questions.length) finishQuiz();
    else renderQuizQuestion();
  }, 1400);
}

function finishQuiz() {
  const saved = loadSaved();
  saveSaved({ bestQuiz: Math.max(saved.bestQuiz ?? 0, quiz.score) });
  els.quizDoneText.textContent =
    `퀴즈 끝! ${quiz.questions.length}문제 중 ${quiz.correct}개를 맞혔고, 최고 콤보는 ${quiz.maxCombo}콤보, 점수는 ${quiz.score}점입니다.`;
  els.quizDone.hidden = false;
  reportProgress('flashcards', quiz.questions.length ? Math.round((quiz.correct / quiz.questions.length) * 100) : 0);
  if (quiz.correct < quiz.questions.length) reportWeak('flashcards', quiz.pack.id);
  if (quiz.correct === quiz.questions.length && quiz.questions.length > 0) reportComplete('flashcards');
  refreshRecord();
  $('#quiz-again').focus();
}

// ---------- 이벤트 ----------
$('#setup-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const data = new FormData(e.target);
  const pack = packs.get(String(data.get('deck')));
  if (!pack) return;
  const rng = createRng((Date.now() % 2147483647) || 1);
  const mode = String(data.get('mode'));
  const goal = Number(data.get('deckGoal') ?? 0);
  if (goal > 0) saveSaved({ deckGoals: { ...(loadSaved().deckGoals ?? {}), [pack.id]: goal } });
  const baseCards = filterKnownOnly(pack.cards, knownIdsFor(pack.id), data.get('knownOnly') === 'on');
  if (mode === 'learn') startLearn(pack, shuffle(rng, baseCards.length ? baseCards : pack.cards));
  else if (mode === 'match') startMatch({ ...pack, cards: baseCards.length ? baseCards : pack.cards }, rng);
  else startQuiz(pack, rng);
});

els.flashCard.addEventListener('click', () => { if (learn) flipCard(); });
$('#next-button').addEventListener('click', () => {
  if (learn && learn.index < learn.queue.length - 1) { learn.index += 1; renderLearnCard(); }
});
$('#prev-button').addEventListener('click', () => {
  if (learn && learn.index > 0) { learn.index -= 1; renderLearnCard(); }
});
$('#know-button').addEventListener('click', () => { if (learn) markCurrent(true); });
$('#dont-know-button').addEventListener('click', () => { if (learn) markCurrent(false); });
$('#hint-button').addEventListener('click', () => {
  if (!learn) return;
  els.learnHint.textContent = `힌트: ${learn.queue[learn.index].hint}`;
  els.learnHint.hidden = false;
});
els.retryUnknown.addEventListener('click', () => {
  const known = knownIdsFor(learn.pack.id);
  const unknown = learn.pack.cards.filter((c) => !known.has(c.id));
  if (unknown.length === 0) return;
  const rng = createRng((Date.now() % 2147483647) || 1);
  startLearn(learn.pack, shuffle(rng, unknown));
});

$('#quiz-hint-button').addEventListener('click', () => {
  if (!quiz) return;
  els.quizHint.textContent = `힌트: ${quiz.questions[quiz.index].hint}`;
  els.quizHint.hidden = false;
});
$('#quiz-again').addEventListener('click', () => {
  if (!quiz) return;
  startQuiz(quiz.pack, createRng((Date.now() % 2147483647) || 1));
});
$('#match-again').addEventListener('click', () => {
  if (!match) return;
  startMatch(match.pack, createRng((Date.now() % 2147483647) || 1));
});

for (const btn of document.querySelectorAll('.home-button')) {
  btn.addEventListener('click', () => {
    learn = null; match = null; quiz = null;
    refreshRecord();
    showScreen('setup');
  });
}

// ---------- 덱 로드 ----------
async function init() {
  try {
    // 순서 보장: 병렬 로드 후 DECK_FILES 선언 순서대로 option을 붙인다.
    const loaded = await Promise.all(DECK_FILES.map(async ({ file, label }) => {
      const res = await fetch(`content/packs/${file}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${file} HTTP ${res.status}`);
      const pack = await res.json();
      const { ok, errors } = validateCardPack(pack);
      if (!ok) throw new Error(`${file}: ${errors.join(', ')}`);
      return { pack, label };
    }));
    for (const { pack, label } of loaded) {
      packs.set(pack.id, pack);
      const opt = document.createElement('option');
      opt.value = pack.id;
      opt.textContent = `${pack.title} — ${label} ${pack.cards.length}장`;
      els.deckSelect.append(opt);
    }
    els.deckSelect.disabled = false;
  const updateGoalStatus = () => {
    const pack = packs.get(els.deckSelect.value);
    const el = document.querySelector('#deck-goal-status');
    if (!pack || !el) return;
    const goal = Number(loadSaved().deckGoals?.[pack.id] ?? 0);
    const pct = deckGoalProgress(pack.cards, knownIdsFor(pack.id), goal);
    el.textContent = goal > 0
      ? `목표 ${goal}장 중 ${knownIdsFor(pack.id).size}장 달성 (${pct}%)`
      : `이 덱에서 아는 카드 ${knownIdsFor(pack.id).size}장 (목표를 정하면 진행률을 볼 수 있어요)`;
  };
  els.deckSelect.addEventListener('change', updateGoalStatus);
  updateGoalStatus();
    els.startButton.disabled = false;
    refreshRecord();
  } catch (err) {
    console.error(err);
    els.error.hidden = false;
  }
}

init();
initPwa();


// 소리로 듣기 (브라우저 음성합성)
document.querySelector('#speak-button')?.addEventListener('click', () => {
  if (!learn || !('speechSynthesis' in globalThis)) return;
  const card = learn.queue[learn.index];
  const text = learn.flipped ? card.back : card.front;
  globalThis.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = speechLangFor(text);
  utter.rate = 0.9;
  globalThis.speechSynthesis.speak(utter);
});
