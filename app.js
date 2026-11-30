(() => {
  'use strict';

  const COLS = 10;

  const SHAPES = {
    Z: [
      { dr: -1, dc: -1 },
      { dr: 0, dc: -1 },
      { dr: 0, dc: 0 },
      { dr: 0, dc: 1 },
      { dr: 1, dc: 1 },
    ],
    X: [
      { dr: -1, dc: 0 },
      { dr: 0, dc: -1 },
      { dr: 0, dc: 0 },
      { dr: 0, dc: 1 },
      { dr: 1, dc: 0 },
    ],
    T: [
      { dr: -1, dc: -1 },
      { dr: -1, dc: 0 },
      { dr: -1, dc: 1 },
      { dr: 0, dc: 0 },
      { dr: 1, dc: 0 },
    ],
    U: [
      { dr: -1, dc: -1 },
      { dr: -1, dc: 1 },
      { dr: 0, dc: -1 },
      { dr: 0, dc: 0 },
      { dr: 0, dc: 1 },
    ],
    W: [
      { dr: -1, dc: -1 },
      { dr: 0, dc: -1 },
      { dr: 0, dc: 0 },
      { dr: 1, dc: 0 },
      { dr: 1, dc: 1 },
    ],
    V: [
      { dr: -2, dc: 0 },
      { dr: -1, dc: 0 },
      { dr: 0, dc: 0 },
      { dr: 0, dc: 1 },
      { dr: 0, dc: 2 },
    ],
  };

  const state = {
    boardSize: 100,
    shape: 'Z',
    centerRow: 2,
    centerCol: 6, // 27
    inputs: {}, // key: "dr,dc" -> string
    selectedKey: null,
    checkedResults: {}, // key: "dr,dc" -> 'correct' | 'wrong'
    isPeeking: false,
    isDancing: false,
    danceRandomShape: false,
    danceTimerId: null,
    soundEnabled: true,
    solvedTotal: Number(localStorage.getItem('yorisu_solved_total') || '0'),
    timerTotalSec: 300,
    timerRemainingSec: 300,
    timerRunning: false,
    timerIntervalId: null,
    timerRoundCount: 0,
    roundAlreadyScored: false,
  };

  // DOM References
  const el = {
    board: document.getElementById('numberBoard'),
    boardGridWrap: document.getElementById('boardGridWrap'),
    boardTitleMax: document.getElementById('boardTitleMax'),
    pentoCard: document.getElementById('pentominoCard'),
    pentoDragBar: document.getElementById('pentoDragBar'),
    pentoCellsGrid: document.getElementById('pentoCellsGrid'),
    teacherText: document.getElementById('teacherText'),
    solvedCount: document.getElementById('solvedCount'),
    peekBtn: document.getElementById('peekBtn'),
    eraserBtn: document.getElementById('eraserBtn'),
    danceBtn: document.getElementById('danceBtn'),
    randomDanceBtn: document.getElementById('randomDanceBtn'),
    shapeChips: document.getElementById('shapeChips'),
    activeCellBadge: document.getElementById('activeCellBadge'),
    directionHintBox: document.getElementById('directionHintBox'),
    centerNumDisplay: document.getElementById('centerNumDisplay'),
    keypadGrid: document.getElementById('keypadGrid'),
    hintBtn: document.getElementById('hintBtn'),
    checkBtn: document.getElementById('checkBtn'),
    feedbackBanner: document.getElementById('feedbackBanner'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),
    soundIcon: document.getElementById('soundIcon'),
    timerDisplay: document.getElementById('timerDisplay'),
    timerRoundCount: document.getElementById('timerRoundCount'),
    timerStartBtn: document.getElementById('timerStartBtn'),
    timerResetBtn: document.getElementById('timerResetBtn'),
    customTimerChip: document.getElementById('customTimerChip'),
    customTimerRow: document.getElementById('customTimerRow'),
    customMinInput: document.getElementById('customMinInput'),
    customSecInput: document.getElementById('customSecInput'),
    applyCustomTimerBtn: document.getElementById('applyCustomTimerBtn'),
    topSandRect: document.getElementById('topSandRect'),
    bottomSandRect: document.getElementById('bottomSandRect'),
    sandStream: document.getElementById('sandStream'),
    miniPento: document.getElementById('miniPento'),
    ruleTable: document.getElementById('ruleTable'),
  };

  // Simple Web Audio API synthesizer for gentle playful feedback
  let audioCtx = null;
  function playTone(freq, duration = 0.12, type = 'sine', gainVal = 0.08) {
    if (!state.soundEnabled) return;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {
      // Ignore audio restrictions if blocked
    }
  }

  function playSuccessChime() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      setTimeout(() => playTone(f, 0.18, 'triangle', 0.09), idx * 80);
    });
  }

  function getRows() {
    return state.boardSize / COLS;
  }

  function getShapeCells() {
    return SHAPES[state.shape];
  }

  function getShapeBounds() {
    const cells = getShapeCells();
    const drs = cells.map((c) => c.dr);
    const dcs = cells.map((c) => c.dc);
    return {
      minDr: Math.min(...drs),
      maxDr: Math.max(...drs),
      minDc: Math.min(...dcs),
      maxDc: Math.max(...dcs),
    };
  }

  function clampCenter(row, col) {
    const { minDr, maxDr, minDc, maxDc } = getShapeBounds();
    const rows = getRows();
    return {
      row: Math.max(-minDr, Math.min(rows - 1 - maxDr, row)),
      col: Math.max(-minDc, Math.min(COLS - 1 - maxDc, col)),
    };
  }

  function cellNumber(row, col) {
    return row * COLS + col + 1;
  }

  function getBlankOffsets() {
    return getShapeCells().filter((c) => !(c.dr === 0 && c.dc === 0));
  }

  function keyOf(dr, dc) {
    return `${dr},${dc}`;
  }

  function buildBoard() {
    const rows = getRows();
    el.board.innerHTML = '';
    el.boardTitleMax.textContent = String(state.boardSize);
    const frag = document.createDocumentFragment();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const num = cellNumber(r, c);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'board-cell';
        btn.textContent = String(num);
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.setAttribute('aria-label', `${num}번 칸`);
        btn.addEventListener('click', () => {
          if (state.isDancing) stopDanceAt(r, c);
          else moveCardTo(r, c);
        });
        frag.appendChild(btn);
      }
    }
    el.board.appendChild(frag);
  }

  function renderPentominoCard() {
    const rows = getRows();
    const bounds = getShapeBounds();
    const boxRows = bounds.maxDr - bounds.minDr + 1;
    const boxCols = bounds.maxDc - bounds.minDc + 1;

    const clamped = clampCenter(state.centerRow, state.centerCol);
    state.centerRow = clamped.row;
    state.centerCol = clamped.col;

    const topRow = state.centerRow + bounds.minDr;
    const leftCol = state.centerCol + bounds.minDc;

    el.pentoCard.style.left = `${(leftCol / COLS) * 100}%`;
    el.pentoCard.style.top = `${(topRow / rows) * 100}%`;
    el.pentoCard.style.width = `${(boxCols / COLS) * 100}%`;
    el.pentoCard.style.height = `${(boxRows / rows) * 100}%`;

    el.pentoCellsGrid.style.gridTemplateColumns = `repeat(${boxCols}, 1fr)`;
    el.pentoCellsGrid.style.gridTemplateRows = `repeat(${boxRows}, 1fr)`;
    el.pentoCellsGrid.innerHTML = '';

    const shapeSet = new Map();
    getShapeCells().forEach((c) => shapeSet.set(keyOf(c.dr, c.dc), c));

    const blanks = getBlankOffsets();
    if (!state.selectedKey || !shapeSet.has(state.selectedKey) || state.selectedKey === '0,0') {
      state.selectedKey = keyOf(blanks[0].dr, blanks[0].dc);
    }

    for (let dr = bounds.minDr; dr <= bounds.maxDr; dr++) {
      for (let dc = bounds.minDc; dc <= bounds.maxDc; dc++) {
        const k = keyOf(dr, dc);
        const div = document.createElement('div');
        div.className = 'pento-cell';

        if (!shapeSet.has(k)) {
          div.classList.add('mint-fill');
          div.dataset.dragHandle = 'true';
        } else if (dr === 0 && dc === 0) {
          div.classList.add('center-window');
        } else {
          div.classList.add('blank-slot');
          div.tabIndex = 0;
          div.dataset.offsetKey = k;
          const val = state.inputs[k] || '';
          div.textContent = val;
          div.setAttribute('aria-label', `빈 칸 입력 (${val || '비어 있음'})`);

          if (state.selectedKey === k) div.classList.add('selected');
          if (state.checkedResults[k] === 'correct') div.classList.add('correct');
          if (state.checkedResults[k] === 'wrong') div.classList.add('wrong');

          div.addEventListener('click', (e) => {
            e.stopPropagation();
            selectSlot(k);
          });
        }
        el.pentoCellsGrid.appendChild(div);
      }
    }

    const centerNum = cellNumber(state.centerRow, state.centerCol);
    el.centerNumDisplay.textContent = String(centerNum);
    updateActiveSlotBadge();
  }

  function updateActiveSlotBadge() {
    if (!state.selectedKey) {
      el.activeCellBadge.textContent = '빈 칸을 선택하세요';
      return;
    }
    const [dr, dc] = state.selectedKey.split(',').map(Number);
    const val = state.inputs[state.selectedKey];
    const dirParts = [];
    if (dr < 0) dirParts.push(`위 ${Math.abs(dr)}칸`);
    if (dr > 0) dirParts.push(`아래 ${dr}칸`);
    if (dc < 0) dirParts.push(`왼쪽 ${Math.abs(dc)}칸`);
    if (dc > 0) dirParts.push(`오른쪽 ${dc}칸`);
    el.activeCellBadge.textContent = `선택: ${dirParts.join(' · ')} (${val || '?'})`;
  }

  function selectSlot(k) {
    state.selectedKey = k;
    playTone(580, 0.05, 'sine', 0.04);
    renderPentominoCard();
  }

  function resetRoundData() {
    state.inputs = {};
    state.checkedResults = {};
    state.roundAlreadyScored = false;
    state.selectedKey = null;
    clearFeedback();
  }

  function moveCardTo(row, col) {
    const clamped = clampCenter(row, col);
    if (clamped.row === state.centerRow && clamped.col === state.centerCol) return;
    state.centerRow = clamped.row;
    state.centerCol = clamped.col;
    resetRoundData();
    const num = cellNumber(state.centerRow, state.centerCol);
    setTeacherMessage(`기준 수 ${num} 자리에 맞춰졌어요! 빈 칸 4개를 채워 보세요.`);
    playTone(440, 0.08, 'sine', 0.05);
    renderPentominoCard();
  }

  function clearFeedback() {
    el.feedbackBanner.className = 'feedback-banner';
    el.feedbackBanner.textContent = '';
  }

  function setFeedback(type, msg) {
    el.feedbackBanner.className = `feedback-banner ${type}`;
    el.feedbackBanner.textContent = msg;
  }

  function setTeacherMessage(msg) {
    el.teacherText.textContent = msg;
  }

  // Input handling
  function appendDigit(digit) {
    if (state.isDancing) return;
    if (!state.selectedKey) {
      const first = getBlankOffsets()[0];
      state.selectedKey = keyOf(first.dr, first.dc);
    }
    const cur = state.inputs[state.selectedKey] || '';
    if (cur.length >= 3) return;
    state.inputs[state.selectedKey] = cur === '0' ? digit : cur + digit;
    delete state.checkedResults[state.selectedKey];
    clearFeedback();
    playTone(520 + Number(digit) * 28, 0.06, 'sine', 0.05);
    renderPentominoCard();
  }

  function backspaceDigit() {
    if (!state.selectedKey) return;
    const cur = state.inputs[state.selectedKey] || '';
    state.inputs[state.selectedKey] = cur.slice(0, -1);
    delete state.checkedResults[state.selectedKey];
    clearFeedback();
    playTone(320, 0.06, 'sine', 0.05);
    renderPentominoCard();
  }

  function focusNextSlot() {
    const blanks = getBlankOffsets().map((c) => keyOf(c.dr, c.dc));
    const idx = blanks.indexOf(state.selectedKey);
    const nextIdx = idx === -1 ? 0 : (idx + 1) % blanks.length;
    selectSlot(blanks[nextIdx]);
  }

  function moveSelectedSlotByArrow(stepR, stepC) {
    if (state.isDancing) return;
    const blanks = getBlankOffsets();
    if (!blanks.length) return;
    if (!state.selectedKey) {
      selectSlot(keyOf(blanks[0].dr, blanks[0].dc));
      return;
    }
    const [curR, curC] = state.selectedKey.split(',').map(Number);

    let best = null;
    let bestScore = Infinity;
    for (const b of blanks) {
      if (b.dr === curR && b.dc === curC) continue;
      const dR = b.dr - curR;
      const dC = b.dc - curC;
      const fwd = dR * stepR + dC * stepC;
      if (fwd <= 0) continue;
      const perp = Math.abs(dR * stepC - dC * stepR);
      const distSq = dR * dR + dC * dC;
      const score = perp * 100 + fwd * 10 + distSq;
      if (score < bestScore) {
        bestScore = score;
        best = b;
      }
    }

    if (best) {
      selectSlot(keyOf(best.dr, best.dc));
    }
  }

  // Direction Hint
  function showDirectionHint() {
    if (!state.selectedKey) return;
    const [dr, dc] = state.selectedKey.split(',').map(Number);
    const centerNum = cellNumber(state.centerRow, state.centerCol);
    const steps = [];
    if (dr < 0) steps.push(`위로 ${Math.abs(dr)}칸 (−${Math.abs(dr) * 10})`);
    if (dr > 0) steps.push(`아래로 ${dr}칸 (+${dr * 10})`);
    if (dc < 0) steps.push(`왼쪽으로 ${Math.abs(dc)}칸 (−${Math.abs(dc)})`);
    if (dc > 0) steps.push(`오른쪽으로 ${dc}칸 (+${dc})`);
    el.directionHintBox.innerHTML = `💡 기준 수 <strong>${centerNum}</strong>에서 <strong>${steps.join(', ')}</strong> 이동하면 어떤 수일까요?`;
    playTone(660, 0.1, 'triangle', 0.06);
  }

  // Check Answers
  function checkAnswers() {
    const blanks = getBlankOffsets();
    let allFilled = true;
    let allCorrect = true;
    let firstWrongHint = '';

    blanks.forEach(({ dr, dc }) => {
      const k = keyOf(dr, dc);
      const expected = cellNumber(state.centerRow + dr, state.centerCol + dc);
      const raw = (state.inputs[k] || '').trim();
      if (!raw) {
        allFilled = false;
        allCorrect = false;
        state.checkedResults[k] = 'wrong';
      } else if (Number(raw) === expected) {
        state.checkedResults[k] = 'correct';
      } else {
        allCorrect = false;
        state.checkedResults[k] = 'wrong';
        if (!firstWrongHint) {
          const vStep = dr !== 0 ? `${dr > 0 ? `+${dr * 10}` : `${dr * 10}`}` : '';
          const hStep = dc !== 0 ? `${dc > 0 ? `+${dc}` : `${dc}`}` : '';
          const ruleText = [vStep, hStep].filter(Boolean).join(', ');
          firstWrongHint = `기준 수 ${cellNumber(state.centerRow, state.centerCol)}에서 (${ruleText}) 규칙을 다시 확인해 보세요!`;
        }
      }
    });

    renderPentominoCard();

    if (!allFilled) {
      setFeedback('error', '아직 비어 있는 칸이 있어요! 4칸을 모두 채운 뒤 확인해 보세요.');
      playTone(260, 0.15, 'sawtooth', 0.04);
      return;
    }

    if (allCorrect) {
      if (!state.roundAlreadyScored) {
        state.roundAlreadyScored = true;
        state.solvedTotal += 1;
        localStorage.setItem('yorisu_solved_total', String(state.solvedTotal));
        el.solvedCount.textContent = String(state.solvedTotal);
        if (state.timerRunning) {
          state.timerRoundCount += 1;
          el.timerRoundCount.textContent = String(state.timerRoundCount);
        }
      }
      setFeedback('success', '🎉 완벽해요! 수배열판의 ±1, ±10 규칙을 정확히 맞혔습니다!');
      setTeacherMessage('“그치, 수배열을 잘 머릿속에 기억하고 있었어! 오, 네!”');
      playSuccessChime();
    } else {
      setFeedback('error', firstWrongHint || '다시 한 번 수배열 규칙을 떠올려 보세요!');
      setTeacherMessage('틀린 칸은 빨간색으로 표시되었어요. ±1, ±10을 다시 생각해 볼까요?');
      playTone(240, 0.16, 'triangle', 0.06);
    }
  }

  // Heart Sponge Eraser
  function wipeWithSponge() {
    resetRoundData();
    setTeacherMessage('💗 스펀지 지우개로 깨끗이 지웠어요! 새 숫자를 써 보거나 다른 자리로 옮겨 보세요.');
    playTone(380, 0.12, 'sine', 0.06);
    renderPentominoCard();
    el.pentoCellsGrid.querySelectorAll('.blank-slot').forEach((slot) => {
      slot.classList.add('wiping');
    });
  }

  // Peek toggle
  function togglePeek(forceState) {
    state.isPeeking = typeof forceState === 'boolean' ? forceState : !state.isPeeking;
    el.pentoCard.classList.toggle('peeking', state.isPeeking);
    el.peekBtn.setAttribute('aria-pressed', String(state.isPeeking));
    el.peekBtn.textContent = state.isPeeking
      ? '🙈 카드 다시 덮기'
      : '👀 카드 살짝 들어올리기';
    playTone(state.isPeeking ? 620 : 480, 0.09, 'sine', 0.05);
  }

  // Dance & Freeze Game
  const danceNotes = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33];
  let danceStep = 0;

  const SHAPE_LABELS = {
    Z: 'Z형',
    X: '십자(+)형',
    T: 'T형',
    U: 'U형',
    W: 'W형',
    V: 'V형',
  };

  function syncShapeChips() {
    el.shapeChips.querySelectorAll('.chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.shape === state.shape);
    });
  }

  function startDance(randomShape = false) {
    if (state.isDancing) {
      stopDanceRandom();
      return;
    }
    state.isDancing = true;
    state.danceRandomShape = randomShape;
    resetRoundData();
    togglePeek(false);
    el.pentoCard.classList.add('dancing');

    if (randomShape) {
      el.randomDanceBtn.classList.add('is-dancing');
      el.randomDanceBtn.textContent = '✋ 그대로 멈춰라! (멈춤)';
      el.danceBtn.disabled = true;
      setTeacherMessage('🎲 “춤을 추다가 그대로 멈춰라!” 모양과 위치가 바뀌고 있어요. 멈춤을 눌러 보세요!');
    } else {
      el.danceBtn.classList.add('is-dancing');
      el.danceBtn.textContent = '✋ 그대로 멈춰라! (멈춤)';
      el.randomDanceBtn.disabled = true;
      setTeacherMessage('🎵 “즐겁게 춤을 추다가 그대로 멈춰라!” 멈춤 버튼을 눌러 보세요!');
    }

    const shapeKeys = Object.keys(SHAPES);

    state.danceTimerId = setInterval(() => {
      if (state.danceRandomShape) {
        const nextShape = shapeKeys[Math.floor(Math.random() * shapeKeys.length)];
        state.shape = nextShape;
        syncShapeChips();
      }
      const { minDr, maxDr, minDc, maxDc } = getShapeBounds();
      const rows = getRows();
      const r = Math.floor(Math.random() * (rows - (maxDr - minDr))) - minDr;
      const c = Math.floor(Math.random() * (COLS - (maxDc - minDc))) - minDc;
      state.centerRow = r;
      state.centerCol = c;
      renderPentominoCard();
      playTone(danceNotes[danceStep % danceNotes.length], 0.08, 'triangle', 0.05);
      danceStep += 1;
    }, 260);
  }

  function stopDanceAt(r, c) {
    if (state.danceTimerId) {
      clearInterval(state.danceTimerId);
      state.danceTimerId = null;
    }
    const wasRandomShape = state.danceRandomShape;
    state.isDancing = false;
    state.danceRandomShape = false;
    el.pentoCard.classList.remove('dancing');
    el.danceBtn.classList.remove('is-dancing');
    el.randomDanceBtn.classList.remove('is-dancing');
    el.danceBtn.disabled = false;
    el.randomDanceBtn.disabled = false;
    el.danceBtn.textContent = '🎵 춤추기 시작!';
    el.randomDanceBtn.textContent = '🎲 모양+위치 랜덤 춤!';
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }
    const clamped = clampCenter(r, c);
    state.centerRow = clamped.row;
    state.centerCol = clamped.col;
    renderPentominoCard();
    const num = cellNumber(state.centerRow, state.centerCol);
    const shapeLabel = SHAPE_LABELS[state.shape] || state.shape;
    setTeacherMessage(
      wasRandomShape
        ? `✋ “오케이, 멈춤! [${shapeLabel}] 카드 ${num} 자리에서 써보세요.”`
        : `✋ “오케이, 멈춤! 거기 자리(${num})에서 써보세요.”`
    );
    playTone(784, 0.14, 'triangle', 0.08);
    setTimeout(() => playTone(1046.5, 0.18, 'triangle', 0.08), 90);
  }

  function stopDanceRandom() {
    stopDanceAt(state.centerRow, state.centerCol);
  }

  // Preset 27 from video
  function loadPreset27() {
    if (state.isDancing) stopDanceRandom();
    state.shape = 'Z';
    document.querySelectorAll('#shapeChips .chip').forEach((ch) => {
      ch.classList.toggle('active', ch.dataset.shape === 'Z');
    });
    togglePeek(false);
    resetRoundData();
    state.centerRow = 2;
    state.centerCol = 6; // 27
    renderPentominoCard();
    setTeacherMessage('영상 속 기준 수 27 자리예요! (정답: 16, 26, 28, 38)');
    playTone(523.25, 0.1, 'sine', 0.06);
  }

  // Dragging the pentomino card over the grid
  function setupDrag() {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origRow = 0;
    let origCol = 0;

    function onPointerDown(e) {
      if (state.isDancing) return;
      const isHandle = e.target.closest('#pentoDragBar') || e.target.dataset.dragHandle === 'true';
      if (!isHandle) return;
      e.preventDefault();
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      origRow = state.centerRow;
      origCol = state.centerCol;
      el.pentoCard.classList.add('dragging');
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    }

    function onPointerMove(e) {
      if (!dragging) return;
      const rect = el.boardGridWrap.getBoundingClientRect();
      const cellW = rect.width / COLS;
      const cellH = rect.height / getRows();
      const dCol = Math.round((e.clientX - startX) / cellW);
      const dRow = Math.round((e.clientY - startY) / cellH);
      const clamped = clampCenter(origRow + dRow, origCol + dCol);
      if (clamped.row !== state.centerRow || clamped.col !== state.centerCol) {
        state.centerRow = clamped.row;
        state.centerCol = clamped.col;
        resetRoundData();
        renderPentominoCard();
      }
    }

    function onPointerUp() {
      if (!dragging) return;
      dragging = false;
      el.pentoCard.classList.remove('dragging');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      const num = cellNumber(state.centerRow, state.centerCol);
      setTeacherMessage(`기준 수 ${num} 자리에 놓였어요. 빈 칸을 채워 보세요!`);
    }

    el.pentoCard.addEventListener('pointerdown', onPointerDown);
  }

  // Hourglass Timer
  function renderTimer() {
    const m = Math.floor(state.timerRemainingSec / 60);
    const s = state.timerRemainingSec % 60;
    el.timerDisplay.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

    const total = state.timerTotalSec;
    const ratio = total > 0 ? state.timerRemainingSec / total : 0; // 1 -> 0
    const topH = 26 * ratio;
    const botH = 26 * (1 - ratio);
    el.topSandRect.setAttribute('y', String(12 + (26 - topH)));
    el.topSandRect.setAttribute('height', String(topH));
    el.bottomSandRect.setAttribute('y', String(68 - botH));
    el.bottomSandRect.setAttribute('height', String(botH));
    el.sandStream.setAttribute('opacity', state.timerRunning && state.timerRemainingSec > 0 ? '1' : '0');
  }

  function toggleTimer() {
    if (state.timerRunning) {
      clearInterval(state.timerIntervalId);
      state.timerIntervalId = null;
      state.timerRunning = false;
      el.timerStartBtn.textContent = '계속';
      renderTimer();
      return;
    }
    if (state.timerRemainingSec <= 0) {
      state.timerRemainingSec = state.timerTotalSec;
      state.timerRoundCount = 0;
      el.timerRoundCount.textContent = '0';
    }
    state.timerRunning = true;
    el.timerStartBtn.textContent = '일시정지';
    renderTimer();
    state.timerIntervalId = setInterval(() => {
      state.timerRemainingSec -= 1;
      if (state.timerRemainingSec <= 0) {
        state.timerRemainingSec = 0;
        clearInterval(state.timerIntervalId);
        state.timerIntervalId = null;
        state.timerRunning = false;
        el.timerStartBtn.textContent = '시작';
        setTeacherMessage(`⏳ 시간 종료! 이번 타임에 ${state.timerRoundCount}개의 수펜토미노를 완성했어요!`);
        playSuccessChime();
      }
      renderTimer();
    }, 1000);
  }

  function resetTimer(totalSeconds = state.timerTotalSec) {
    if (state.timerIntervalId) {
      clearInterval(state.timerIntervalId);
      state.timerIntervalId = null;
    }
    state.timerRunning = false;
    state.timerTotalSec = totalSeconds;
    state.timerRemainingSec = totalSeconds;
    state.timerRoundCount = 0;
    el.timerRoundCount.textContent = '0';
    el.timerStartBtn.textContent = '시작';
    renderTimer();
  }

  function applyCustomTimer() {
    const mins = Math.max(0, Math.min(99, parseInt(el.customMinInput.value || '0', 10) || 0));
    const secs = Math.max(0, Math.min(59, parseInt(el.customSecInput.value || '0', 10) || 0));
    const total = mins * 60 + secs;
    if (total <= 0) {
      setTeacherMessage('⏳ 1초 이상의 시간을 입력해 주세요!');
      playTone(260, 0.12, 'triangle', 0.05);
      return;
    }
    el.customMinInput.value = String(mins);
    el.customSecInput.value = String(secs);
    const label = secs === 0 ? `${mins}분` : mins === 0 ? `${secs}초` : `${mins}분 ${secs}초`;
    document.querySelectorAll('.time-chip').forEach((x) => x.classList.remove('active'));
    el.customTimerChip.classList.add('active');
    el.customTimerRow.hidden = true;
    el.customTimerChip.setAttribute('aria-expanded', 'false');
    resetTimer(total);
    setTeacherMessage(`⏳ 모래시계 타이머를 ${label}(으)로 설정했어요!`);
    playTone(587.33, 0.1, 'sine', 0.06);
  }

  // Event Bindings
  function bindEvents() {
    // Board size switch (100 / 120)
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = Number(btn.dataset.boardSize);
        if (size === state.boardSize) return;
        state.boardSize = size;
        document.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        resetRoundData();
        buildBoard();
        renderPentominoCard();
        setTeacherMessage(`${size} 수배열판(1~${size})으로 전환했어요!`);
      });
    });

    // Sound toggle
    el.soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      el.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
      el.soundIcon.textContent = state.soundEnabled ? '🔊' : '🔇';
      el.soundToggleBtn.lastElementChild.textContent = state.soundEnabled ? '효과음 ON' : '효과음 OFF';
    });

    // Dance, Random Shape Dance, Peek, Eraser, Hint, Check
    el.danceBtn.addEventListener('click', () => startDance(false));
    el.randomDanceBtn.addEventListener('click', () => startDance(true));
    el.peekBtn.addEventListener('click', () => togglePeek());
    el.eraserBtn.addEventListener('click', wipeWithSponge);
    el.hintBtn.addEventListener('click', showDirectionHint);
    el.checkBtn.addEventListener('click', checkAnswers);

    // Pentomino Shape chips
    el.shapeChips.addEventListener('click', (e) => {
      if (state.isDancing) return;
      const chip = e.target.closest('.chip');
      if (!chip) return;
      state.shape = chip.dataset.shape;
      el.shapeChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      resetRoundData();
      renderPentominoCard();
      setTeacherMessage(`${chip.textContent} 모양 카드로 바꿨어요!`);
    });

    // Keypad
    el.keypadGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.key-btn');
      if (!btn) return;
      const key = btn.dataset.key;
      if (key === 'backspace') backspaceDigit();
      else if (key === 'next') focusNextSlot();
      else appendDigit(key);
    });

    // Keyboard support
    document.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (/^[0-9]$/.test(e.key)) {
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspaceDigit();
      } else if (e.key === 'Tab') {
        if (document.activeElement && document.activeElement.classList.contains('blank-slot')) {
          e.preventDefault();
          focusNextSlot();
        }
      } else if (e.key === 'Enter') {
        if (document.activeElement && document.activeElement.tagName !== 'BUTTON') {
          checkAnswers();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveSelectedSlotByArrow(-1, 0);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveSelectedSlotByArrow(1, 0);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveSelectedSlotByArrow(0, -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveSelectedSlotByArrow(0, 1);
      } else if (e.key === ' ' && state.isDancing) {
        e.preventDefault();
        stopDanceRandom();
      }
    });

    // Timer controls
    el.timerStartBtn.addEventListener('click', toggleTimer);
    el.timerResetBtn.addEventListener('click', () => resetTimer(state.timerTotalSec));
    document.querySelectorAll('.time-chip[data-minutes]').forEach((tc) => {
      tc.addEventListener('click', () => {
        document.querySelectorAll('.time-chip').forEach((x) => x.classList.toggle('active', x === tc));
        el.customTimerRow.hidden = true;
        el.customTimerChip.setAttribute('aria-expanded', 'false');
        resetTimer(Number(tc.dataset.minutes) * 60);
      });
    });
    el.customTimerChip.addEventListener('click', () => {
      const willOpen = el.customTimerRow.hidden;
      el.customTimerRow.hidden = !willOpen;
      el.customTimerChip.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) el.customMinInput.focus();
    });
    el.applyCustomTimerBtn.addEventListener('click', applyCustomTimer);
    [el.customMinInput, el.customSecInput].forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyCustomTimer();
        }
      });
    });

    // Guide interactive diagram
    el.miniPento.addEventListener('click', (e) => {
      const cell = e.target.closest('[data-rule]');
      if (!cell) return;
      const rule = cell.dataset.rule;
      el.miniPento.querySelectorAll('[data-rule]').forEach((c) => c.classList.toggle('active', c.dataset.rule === rule));
      el.ruleTable.querySelectorAll('tbody tr').forEach((tr) => tr.classList.toggle('highlight-row', tr.dataset.rule === rule));
    });

    // Guide "try it" buttons
    document.querySelectorAll('.sg-try-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.try;
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (action === 'dance') startDance(false);
        else if (action === 'preset27') loadPreset27();
        else if (action === 'focusInput') {
          const blanks = getBlankOffsets();
          selectSlot(keyOf(blanks[0].dr, blanks[0].dc));
        } else if (action === 'peek') {
          togglePeek(true);
        }
      });
    });
  }

  function init() {
    el.solvedCount.textContent = String(state.solvedTotal);
    buildBoard();
    renderPentominoCard();
    setupDrag();
    renderTimer();
    bindEvents();
  }

  init();
})();
