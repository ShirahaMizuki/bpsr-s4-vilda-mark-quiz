import {
  ALL_PAIRINGS,
  WHITE,
  canPairSolve,
  classifyValidPair,
  generateQuestion,
  getPartnerIndex,
  isSolved,
  normalizePairing,
  swap,
  targetColor,
} from './logic.js';

const LABELS_PICK = ['自分', '味方 A', '味方 B', '味方 C'];
const LABELS_FOUR = ['プレイヤー A', 'プレイヤー B', 'プレイヤー C', 'プレイヤー D'];
const SHORT_FOUR = ['A', 'B', 'C', 'D'];

const state = {
  format: 'pick-partner',
  timeLimitSec: 0,
  question: null,
  answered: false,
  selectedFirstCard: null,
  questionStartTime: 0,
  rafId: null,
  stats: {
    total: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    totalTimeMs: 0,
  },
};

const els = {
  formatToggle: document.getElementById('format-toggle'),
  timeToggle: document.getElementById('time-toggle'),
  statStreak: document.getElementById('stat-streak'),
  statBest: document.getElementById('stat-best'),
  statAccuracy: document.getElementById('stat-accuracy'),
  statAvgTime: document.getElementById('stat-avg-time'),
  btnResetStats: document.getElementById('btn-reset-stats'),
  timerWrap: document.getElementById('timer-wrap'),
  timerFill: document.getElementById('timer-fill'),
  timerText: document.getElementById('timer-text'),
  promptText: document.getElementById('prompt-text'),
  boardContainer: document.getElementById('board-container'),
  actionButtons: document.getElementById('action-buttons'),
  explanationPanel: document.getElementById('explanation-panel'),
  resultBanner: document.getElementById('result-banner'),
  explanationBody: document.getElementById('explanation-body'),
  btnNext: document.getElementById('btn-next'),
};

function colorName(c) {
  return c === WHITE ? '白' : '黒';
}

function pairTypeLabel(type) {
  return type === 'typeA' ? 'タイプA（異色・同位置）' : 'タイプB（同色・異位置）';
}

function renderMarks(player, options = {}) {
  const { compact = false, highlightMismatch = false } = options;
  const row = document.createElement('div');
  row.className = compact ? 'marks-row is-compact' : 'marks-row';
  const target = targetColor(player);

  player.marks.forEach((mark, idx) => {
    const dot = document.createElement('span');
    const classes = ['mark-dot', mark === WHITE ? 'is-white' : 'is-black'];
    if (idx === player.redIndex) {
      classes.push('is-red');
    } else if (highlightMismatch && mark !== target) {
      classes.push('is-mismatch');
    }
    dot.className = classes.join(' ');
    dot.setAttribute(
      'aria-label',
      `${colorName(mark)}${idx === player.redIndex ? '（固定・赤丸）' : ''}`
    );
    row.appendChild(dot);
  });

  return row;
}

function createPlayerCard(player, label, options = {}) {
  const { isSelf = false, clickable = false, onClick = null, cardIndex = null } = options;
  const card = document.createElement(clickable ? 'button' : 'div');
  if (clickable) {
    card.type = 'button';
  }
  card.className = [
    'player-card',
    isSelf ? 'is-self' : '',
    clickable ? 'is-clickable' : '',
  ]
    .filter(Boolean)
    .join(' ');
  if (cardIndex !== null) {
    card.dataset.index = String(cardIndex);
  }
  if (clickable && onClick) {
    card.addEventListener('click', onClick);
  }

  const nameEl = document.createElement('div');
  nameEl.className = 'player-name';
  nameEl.textContent = label;

  card.appendChild(nameEl);
  card.appendChild(renderMarks(player));
  return card;
}

function updateStatsUI() {
  const { total, correct, streak, bestStreak, totalTimeMs } = state.stats;
  els.statStreak.textContent = String(streak);
  els.statBest.textContent = String(bestStreak);
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
  els.statAccuracy.textContent = `${correct} / ${total} (${pct}%)`;
  els.statAvgTime.textContent =
    total > 0 ? `${(totalTimeMs / total / 1000).toFixed(2)}秒` : '-';
}

function stopTimer() {
  if (state.rafId !== null) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
}

function startTimer() {
  stopTimer();
  if (state.timeLimitSec <= 0) {
    els.timerWrap.classList.add('is-hidden');
    return;
  }

  els.timerWrap.classList.remove('is-hidden');
  const limitMs = state.timeLimitSec * 1000;

  const tick = () => {
    if (state.answered) return;
    const elapsed = performance.now() - state.questionStartTime;
    const remaining = Math.max(0, limitMs - elapsed);
    const ratio = remaining / limitMs;

    els.timerFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    els.timerFill.classList.toggle('is-warning', ratio <= 0.5 && ratio > 0.25);
    els.timerFill.classList.toggle('is-danger', ratio <= 0.25);
    els.timerText.textContent = `${(remaining / 1000).toFixed(1)}s`;

    if (remaining <= 0) {
      handleTimeout();
      return;
    }
    state.rafId = requestAnimationFrame(tick);
  };

  state.rafId = requestAnimationFrame(tick);
}

function renderBoard() {
  els.boardContainer.innerHTML = '';
  els.actionButtons.innerHTML = '';
  const { players } = state.question;

  if (state.format === 'pick-partner') {
    els.promptText.textContent = '「自分」が沼に入ってマークを交換すべき相手を1人選んでください。';

    const selfZone = document.createElement('div');
    selfZone.className = 'self-zone';
    selfZone.appendChild(createPlayerCard(players[0], LABELS_PICK[0], { isSelf: true }));

    const alliesGrid = document.createElement('div');
    alliesGrid.className = 'allies-grid';
    [1, 2, 3].forEach((idx) => {
      alliesGrid.appendChild(
        createPlayerCard(players[idx], LABELS_PICK[idx], {
          clickable: true,
          cardIndex: idx,
          onClick: () => submitPickPartner(idx),
        })
      );
    });

    els.boardContainer.appendChild(selfZone);
    els.boardContainer.appendChild(alliesGrid);

    [1, 2, 3].forEach((idx, btnPos) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-choice';
      btn.dataset.choice = String(idx);
      btn.innerHTML = `<kbd>${btnPos + 1}</kbd> ${LABELS_PICK[idx]}`;
      btn.addEventListener('click', () => submitPickPartner(idx));
      els.actionButtons.appendChild(btn);
    });
  } else {
    els.promptText.textContent = '1回の交換で全員が揃う「2組のペア」を選択してください（カードを2枚タップ、またはボタンで選択）。';

    const fourGrid = document.createElement('div');
    fourGrid.className = 'four-grid';
    [0, 1, 2, 3].forEach((idx) => {
      fourGrid.appendChild(
        createPlayerCard(players[idx], LABELS_FOUR[idx], {
          clickable: true,
          cardIndex: idx,
          onClick: () => handleCardTapInMakePairs(idx),
        })
      );
    });
    els.boardContainer.appendChild(fourGrid);

    ALL_PAIRINGS.forEach((pairing, idx) => {
      const [[a, b], [c, d]] = pairing;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-choice';
      btn.dataset.pairingIdx = String(idx);
      btn.innerHTML = `<kbd>${idx + 1}</kbd> ${SHORT_FOUR[a]}×${SHORT_FOUR[b]} ／ ${SHORT_FOUR[c]}×${SHORT_FOUR[d]}`;
      btn.addEventListener('click', () => submitMakePairs(pairing));
      els.actionButtons.appendChild(btn);
    });
  }
}

function handleCardTapInMakePairs(idx) {
  if (state.answered) return;

  if (state.selectedFirstCard === null) {
    state.selectedFirstCard = idx;
    updateSelectedCardHighlight();
    return;
  }

  if (state.selectedFirstCard === idx) {
    state.selectedFirstCard = null;
    updateSelectedCardHighlight();
    return;
  }

  const first = state.selectedFirstCard;
  const second = idx;
  state.selectedFirstCard = null;
  updateSelectedCardHighlight();

  const remaining = [0, 1, 2, 3].filter((i) => i !== first && i !== second);
  submitMakePairs([
    [first, second],
    [remaining[0], remaining[1]],
  ]);
}

function updateSelectedCardHighlight() {
  const cards = els.boardContainer.querySelectorAll('.player-card[data-index]');
  cards.forEach((card) => {
    const idx = Number(card.dataset.index);
    card.classList.toggle('is-selected', idx === state.selectedFirstCard);
  });
}

function buildSwapSection(title, badgeText, badgeClass, pairList, players, labels) {
  const section = document.createElement('div');
  section.className = 'explain-section';

  const heading = document.createElement('h3');
  heading.className = 'explain-title';
  heading.textContent = title;
  if (badgeText) {
    const badge = document.createElement('span');
    badge.className = `pattern-badge ${badgeClass}`;
    badge.textContent = badgeText;
    heading.appendChild(badge);
  }
  section.appendChild(heading);

  const list = document.createElement('div');
  list.className = 'swap-pair-list';

  pairList.forEach(([i, j]) => {
    const pA = players[i];
    const pB = players[j];
    const [afterA, afterB] = swap(pA, pB);
    const type = classifyValidPair(pA, pB);

    [
      { label: labels[i], before: pA, after: afterA },
      { label: labels[j], before: pB, after: afterB },
    ].forEach(({ label, before, after }) => {
      const row = document.createElement('div');
      row.className = 'swap-row';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'swap-player-label';
      nameSpan.textContent = label;

      const arrowSpan = document.createElement('span');
      arrowSpan.className = 'swap-arrow';
      arrowSpan.textContent = '→';

      const solved = isSolved(after);
      const statusSpan = document.createElement('span');
      statusSpan.className = `swap-status ${solved ? 'ok' : 'ng'}`;
      statusSpan.textContent = solved
        ? `揃う（${colorName(targetColor(after))}×3）`
        : `揃わない（目標:${colorName(targetColor(after))}）`;

      row.appendChild(nameSpan);
      row.appendChild(renderMarks(before, { compact: true }));
      row.appendChild(arrowSpan);
      row.appendChild(renderMarks(after, { compact: true, highlightMismatch: !solved }));
      row.appendChild(statusSpan);
      list.appendChild(row);
    });

    if (type) {
      const note = document.createElement('div');
      note.style.fontSize = '0.8rem';
      note.style.color = '#93a4bf';
      note.textContent = `${labels[i]} × ${labels[j]}：${pairTypeLabel(type)}`;
      list.appendChild(note);
    }
  });

  section.appendChild(list);
  return section;
}

function finalizeAnswer({ isCorrect, isTimeout = false, chosenPartner = null, chosenPairing = null }) {
  state.answered = true;
  stopTimer();

  const elapsedMs = performance.now() - state.questionStartTime;
  const recordedMs = isTimeout ? state.timeLimitSec * 1000 : elapsedMs;

  state.stats.total += 1;
  state.stats.totalTimeMs += recordedMs;
  if (isCorrect) {
    state.stats.correct += 1;
    state.stats.streak += 1;
    state.stats.bestStreak = Math.max(state.stats.bestStreak, state.stats.streak);
  } else {
    state.stats.streak = 0;
  }
  updateStatsUI();

  // Disable interactive inputs and highlight cards/buttons
  els.boardContainer.querySelectorAll('button.player-card').forEach((btn) => {
    btn.disabled = true;
  });
  els.actionButtons.querySelectorAll('button.btn-choice').forEach((btn) => {
    btn.disabled = true;
  });

  const { players, solutionPairing } = state.question;

  if (state.format === 'pick-partner') {
    const correctPartner = getPartnerIndex(solutionPairing, 0);
    els.boardContainer.querySelectorAll('.player-card[data-index]').forEach((card) => {
      const idx = Number(card.dataset.index);
      if (idx === correctPartner) card.classList.add('is-correct-card');
      else if (idx === chosenPartner && !isCorrect) card.classList.add('is-wrong-card');
    });
    els.actionButtons.querySelectorAll('.btn-choice').forEach((btn) => {
      const idx = Number(btn.dataset.choice);
      if (idx === correctPartner) btn.classList.add('is-correct-choice');
      else if (idx === chosenPartner && !isCorrect) btn.classList.add('is-wrong-choice');
    });
  } else {
    const solNorm = normalizePairing(solutionPairing);
    const chosenNorm = chosenPairing ? normalizePairing(chosenPairing) : null;
    els.actionButtons.querySelectorAll('.btn-choice').forEach((btn) => {
      const pIdx = Number(btn.dataset.pairingIdx);
      const norm = normalizePairing(ALL_PAIRINGS[pIdx]);
      if (norm === solNorm) btn.classList.add('is-correct-choice');
      else if (chosenNorm && norm === chosenNorm && !isCorrect) btn.classList.add('is-wrong-choice');
    });
  }

  // Render explanation panel
  els.explanationPanel.classList.remove('is-hidden');
  els.resultBanner.className = `result-banner ${isCorrect ? 'is-correct' : 'is-wrong'}`;
  if (isTimeout) {
    els.resultBanner.textContent = '時間切れ！';
  } else if (isCorrect) {
    els.resultBanner.textContent = `正解！（${(elapsedMs / 1000).toFixed(2)}秒）`;
  } else {
    els.resultBanner.textContent = '不正解…';
  }

  els.explanationBody.innerHTML = '';
  const labels = state.format === 'pick-partner' ? LABELS_PICK : LABELS_FOUR;

  if (!isCorrect && !isTimeout) {
    if (state.format === 'pick-partner' && chosenPartner !== null) {
      els.explanationBody.appendChild(
        buildSwapSection(
          `あなたの選択（${labels[0]} × ${labels[chosenPartner]}：失敗）`,
          null,
          '',
          [[0, chosenPartner]],
          players,
          labels
        )
      );
    } else if (state.format === 'make-pairs' && chosenPairing) {
      els.explanationBody.appendChild(
        buildSwapSection(
          'あなたの選択（失敗）',
          null,
          '',
          chosenPairing,
          players,
          labels
        )
      );
    }
  }

  const solPairsToShow =
    state.format === 'pick-partner'
      ? [
          [0, getPartnerIndex(solutionPairing, 0)],
          solutionPairing.find(([a, b]) => a !== 0 && b !== 0),
        ]
      : solutionPairing;

  els.explanationBody.appendChild(
    buildSwapSection(
      '正解のペア（交換前 → 交換後）',
      '一意解',
      'type-a',
      solPairsToShow,
      players,
      labels
    )
  );
}

function submitPickPartner(partnerIdx) {
  if (state.answered) return;
  const correctPartner = getPartnerIndex(state.question.solutionPairing, 0);
  finalizeAnswer({
    isCorrect: partnerIdx === correctPartner,
    chosenPartner: partnerIdx,
  });
}

function submitMakePairs(pairing) {
  if (state.answered) return;
  const isCorrect =
    normalizePairing(pairing) === normalizePairing(state.question.solutionPairing);
  finalizeAnswer({
    isCorrect,
    chosenPairing: pairing,
  });
}

function handleTimeout() {
  if (state.answered) return;
  finalizeAnswer({ isCorrect: false, isTimeout: true });
}

function nextQuestion() {
  state.answered = false;
  state.selectedFirstCard = null;
  state.question = generateQuestion();
  state.questionStartTime = performance.now();
  els.explanationPanel.classList.add('is-hidden');
  renderBoard();
  startTimer();
}

function bindEvents() {
  els.formatToggle.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-format]');
    if (!btn) return;
    const nextFormat = btn.dataset.format;
    if (nextFormat === state.format) return;
    state.format = nextFormat;
    els.formatToggle.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    nextQuestion();
  });

  els.timeToggle.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-time]');
    if (!btn) return;
    const nextTime = Number(btn.dataset.time);
    if (nextTime === state.timeLimitSec) return;
    state.timeLimitSec = nextTime;
    els.timeToggle.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    nextQuestion();
  });

  els.btnResetStats.addEventListener('click', () => {
    state.stats = {
      total: 0,
      correct: 0,
      streak: 0,
      bestStreak: 0,
      totalTimeMs: 0,
    };
    updateStatsUI();
  });

  els.btnNext.addEventListener('click', nextQuestion);

  document.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }

    if (!state.answered) {
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        if (state.format === 'pick-partner') {
          submitPickPartner(idx + 1);
        } else {
          submitMakePairs(ALL_PAIRINGS[idx]);
        }
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      nextQuestion();
    }
  });
}

bindEvents();
updateStatsUI();
nextQuestion();
