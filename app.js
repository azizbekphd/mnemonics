(function () {
  'use strict';

  const Logic = window.NumberMemoryLogic;

  const APPEND_COOLDOWN_MS = 220;
  const WHEEL_THRESHOLD = 90;
  const TOUCH_SWIPE_THRESHOLD = 45;
  const BOTTOM_EPSILON_PX = 8;

  const state = {
    phase: 'setup',
    locale: 'en',
    selectedMinutes: null,
    seed: null,
    seedPinned: false,
    targetGrid: [],
    highlightedChunks: new Set(),
    answerGrid: [],
    memorizeRowEls: [],
    recallInputEls: [],
  };

  const els = {
    timerBar: document.getElementById('timer-bar'),
    timerBarFill: document.getElementById('timer-bar-fill'),
    viewSetup: document.getElementById('view-setup'),
    viewCountdown: document.getElementById('view-countdown'),
    viewMemorize: document.getElementById('view-memorize'),
    viewRecall: document.getElementById('view-recall'),
    viewResults: document.getElementById('view-results'),
    durationOptions: document.querySelector('.duration-options'),
    durationBtns: Array.from(document.querySelectorAll('.duration-btn')),
    btnStart: document.getElementById('btn-start'),
    seedBanner: document.getElementById('seed-banner'),
    seedLabel: document.getElementById('seed-label'),
    btnSeedClear: document.getElementById('btn-seed-clear'),
    countdownNumber: document.getElementById('countdown-number'),
    memorizeGrid: document.getElementById('memorize-grid'),
    btnMemorizeDone: document.getElementById('btn-memorize-done'),
    btnMemorizeDoneLabel: document.getElementById('btn-memorize-done-label'),
    memorizeTimer: document.getElementById('memorize-timer'),
    recallGrid: document.getElementById('recall-grid'),
    resultsScore: document.getElementById('results-score'),
    resultsScoreLabel: document.getElementById('results-score-label'),
    resultsCorrectDigits: document.getElementById('results-correct-digits'),
    resultsCorrectDigitsLabel: document.getElementById('results-correct-digits-label'),
    resultsMemorizeTime: document.getElementById('results-memorize-time'),
    resultsMemorizeTimeLabel: document.getElementById('results-memorize-time-label'),
    resultsRecallTime: document.getElementById('results-recall-time'),
    resultsRecallTimeLabel: document.getElementById('results-recall-time-label'),
    resultsGrid: document.getElementById('results-grid'),
    btnDone: document.getElementById('btn-done'),
    btnDoneLabel: document.getElementById('btn-done-label'),
    recallTimer: document.getElementById('recall-timer'),
    btnRetry: document.getElementById('btn-retry'),
    btnRetrySame: document.getElementById('btn-retry-same'),
  };

  let countdownTimers = [];
  let timerRafId = null;
  let timerIntervalId = null;
  let activeTimerPhase = null;
  let activeTimerEndTimeMs = 0;
  let activeTimerDurationMs = 0;
  let lastTimerText = '';
  let memorizeStartTimeMs = 0;
  let memorizeDurationMs = 0;
  let memorizeElapsedMs = 0;
  let recallStartTimeMs = 0;
  let recallDurationMs = 0;
  let recallElapsedMs = 0;

  let wheelAccumulator = 0;
  let lastAppendTime = 0;
  let touchStartY = null;
  let hoveredChunkCells = [];
  let scrollListenersActive = false;

  function t(key, params) {
    return Logic.translate(state.locale, key, params);
  }

  function detectBrowserLocale() {
    const langs =
      typeof navigator !== 'undefined' &&
      Array.isArray(navigator.languages) &&
      navigator.languages.length > 0
        ? navigator.languages
        : typeof navigator !== 'undefined' && navigator.language
          ? [navigator.language]
          : [];
    return Logic.resolveLocale(langs);
  }

  function updateRenderedRowLabels() {
    const grids = [els.memorizeGrid, els.recallGrid, els.resultsGrid];
    for (let g = 0; g < grids.length; g++) {
      const rows = grids[g].children;
      for (let r = 0; r < rows.length; r++) {
        rows[r].dataset.rowLabel = t('rowLabel', { row: r + 1 });
      }
    }
    for (let r = 0; r < state.recallInputEls.length; r++) {
      const rowInputs = state.recallInputEls[r];
      for (let c = 0; c < rowInputs.length; c++) {
        rowInputs[c].setAttribute(
          'aria-label',
          t('ariaRecallCell', { row: r + 1, col: c + 1 })
        );
      }
    }
  }

  function updateTimerAriaLabel() {
    els.timerBar.setAttribute(
      'aria-label',
      state.phase === 'recall' ? t('ariaRecallTimer') : t('ariaTimer')
    );
  }

  function applyLocalization() {
    document.documentElement.lang = state.locale;
    document.title = t('title');

    updateTimerAriaLabel();
    if (els.durationOptions) {
      els.durationOptions.setAttribute('aria-label', t('ariaDuration'));
    }
    for (let i = 0; i < els.durationBtns.length; i++) {
      const btn = els.durationBtns[i];
      btn.textContent = t('minutesOption', { minutes: btn.dataset.minutes });
    }
    els.btnStart.textContent = t('start');
    els.btnSeedClear.textContent = t('seedClear');
    els.memorizeGrid.setAttribute('aria-label', t('ariaMemorizeGrid'));
    els.btnMemorizeDoneLabel.textContent = t('done');
    els.recallGrid.setAttribute('aria-label', t('ariaRecallGrid'));
    els.btnDoneLabel.textContent = t('done');
    els.resultsGrid.setAttribute('aria-label', t('ariaResultsGrid'));
    els.resultsScoreLabel.textContent = t('scoreLabel');
    els.resultsCorrectDigitsLabel.textContent = t('correctDigitsLabel');
    els.resultsMemorizeTimeLabel.textContent = t('memorizeTimeLabel');
    els.resultsRecallTimeLabel.textContent = t('recallTimeLabel');
    els.btnRetry.textContent = t('retry');
    els.btnRetrySame.textContent = t('retryThisTable');

    renderSeedBanner();
    updateRenderedRowLabels();
  }

  function syncUrlSeed(seed) {
    try {
      const nextUrl = Logic.buildSeededUrl(window.location.href, seed);
      window.history.replaceState(null, '', nextUrl);
    } catch (_err) {
      // Ignore history API errors in restricted environments (e.g. file://)
    }
  }

  function renderSeedBanner() {
    if (state.seedPinned && state.seed) {
      els.seedLabel.textContent = t('seedLabel', { seed: state.seed });
      els.seedBanner.hidden = false;
    } else {
      els.seedLabel.textContent = '';
      els.seedBanner.hidden = true;
    }
  }

  function loadSeedFromUrl() {
    const parsed = Logic.parseSeedFromSearch(window.location.search);
    if (parsed !== null) {
      state.seed = parsed;
      state.seedPinned = true;
    } else {
      state.seed = null;
      state.seedPinned = false;
    }
    renderSeedBanner();
  }

  function showPhase(nextPhase) {
    state.phase = nextPhase;
    els.viewSetup.hidden = nextPhase !== 'setup';
    els.viewCountdown.hidden = nextPhase !== 'countdown';
    els.viewMemorize.hidden = nextPhase !== 'memorize';
    els.viewRecall.hidden = nextPhase !== 'recall';
    els.viewResults.hidden = nextPhase !== 'results';
    els.timerBar.hidden = nextPhase !== 'memorize' && nextPhase !== 'recall';
    updateTimerAriaLabel();
  }

  function clearCountdownTimers() {
    for (let i = 0; i < countdownTimers.length; i++) {
      clearTimeout(countdownTimers[i]);
    }
    countdownTimers = [];
  }

  function stopPhaseTimer() {
    if (timerRafId !== null) {
      cancelAnimationFrame(timerRafId);
      timerRafId = null;
    }
    if (timerIntervalId !== null) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
    activeTimerPhase = null;
  }

  function updateProgressBar(progress) {
    const pct = Math.round(progress * 100);
    els.timerBarFill.style.transform = 'scaleX(' + progress + ')';
    els.timerBar.setAttribute('aria-valuenow', String(pct));
  }

  function updateTimerText(phase, remainingMs) {
    const text = '(' + Logic.formatRemainingDuration(remainingMs) + ')';
    if (text === lastTimerText) {
      return;
    }
    lastTimerText = text;
    if (phase === 'memorize') {
      els.memorizeTimer.textContent = text;
    } else if (phase === 'recall') {
      els.recallTimer.textContent = text;
    }
  }

  function selectDuration(minutes) {
    state.selectedMinutes = minutes;
    for (let i = 0; i < els.durationBtns.length; i++) {
      const btn = els.durationBtns[i];
      const isSelected = Number(btn.dataset.minutes) === minutes;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    }
    els.btnStart.disabled = false;
    els.btnStart.setAttribute('aria-hidden', 'false');
    els.btnStart.classList.add('is-visible');
  }

  function startCountdown() {
    if (state.selectedMinutes === null) {
      return;
    }
    clearCountdownTimers();
    stopPhaseTimer();
    detachMemorizeScrollListeners();
    clearHoveredChunk();

    showPhase('countdown');
    window.scrollTo({ top: 0, behavior: 'auto' });

    const steps = ['3', '2', '1'];
    els.countdownNumber.textContent = steps[0];

    countdownTimers.push(
      setTimeout(function () {
        els.countdownNumber.textContent = steps[1];
      }, 1000)
    );
    countdownTimers.push(
      setTimeout(function () {
        els.countdownNumber.textContent = steps[2];
      }, 2000)
    );
    countdownTimers.push(
      setTimeout(function () {
        startMemorizePhase();
      }, 3000)
    );
  }

  function getChunkCells(rowIndex, chunkIndex) {
    const rowEl = state.memorizeRowEls[rowIndex];
    if (!rowEl) {
      return [];
    }
    const startCol = chunkIndex * Logic.MEMORIZE_CHUNK_SIZE;
    const endCol = startCol + Logic.MEMORIZE_CHUNK_SIZE - 1;
    const cells = [];
    for (let c = startCol; c <= endCol && c < rowEl.children.length; c++) {
      cells.push(rowEl.children[c]);
    }
    return cells;
  }

  function clearHoveredChunk() {
    for (let i = 0; i < hoveredChunkCells.length; i++) {
      hoveredChunkCells[i].classList.remove('is-chunk-hover');
    }
    hoveredChunkCells = [];
  }

  function createMemorizeRowElement(rowDigits, rowIndex, animate) {
    const rowEl = document.createElement('div');
    rowEl.className = animate ? 'digit-row digit-row--entering' : 'digit-row';
    rowEl.dataset.row = String(rowIndex);
    rowEl.dataset.rowLabel = t('rowLabel', { row: rowIndex + 1 });

    for (let c = 0; c < rowDigits.length; c++) {
      const cellEl = document.createElement('span');
      cellEl.className = 'memorize-cell';
      cellEl.textContent = rowDigits[c];
      cellEl.dataset.row = String(rowIndex);
      cellEl.dataset.col = String(c);

      const posInChunk = c % Logic.MEMORIZE_CHUNK_SIZE;
      if (posInChunk === 0) {
        cellEl.dataset.chunkPos = 'start';
      } else if (posInChunk === Logic.MEMORIZE_CHUNK_SIZE - 1) {
        cellEl.dataset.chunkPos = 'end';
      } else {
        cellEl.dataset.chunkPos = 'mid';
      }

      rowEl.appendChild(cellEl);
    }

    return rowEl;
  }

  function renderInitialMemorizeGrid() {
    els.memorizeGrid.textContent = '';
    state.memorizeRowEls = [];
    const fragment = document.createDocumentFragment();
    for (let r = 0; r < state.targetGrid.length; r++) {
      const rowEl = createMemorizeRowElement(state.targetGrid[r], r, false);
      state.memorizeRowEls.push(rowEl);
      fragment.appendChild(rowEl);
    }
    els.memorizeGrid.appendChild(fragment);
  }

  function isAtBottom() {
    return (
      window.scrollY + window.innerHeight >=
      document.documentElement.scrollHeight - BOTTOM_EPSILON_PX
    );
  }

  function appendOneMemorizeRow() {
    if (state.phase !== 'memorize') {
      return;
    }
    const now = performance.now();
    if (now - lastAppendTime < APPEND_COOLDOWN_MS) {
      return;
    }
    lastAppendTime = now;

    const newRowIndex = state.targetGrid.length;
    const newRowDigits = Logic.generateSeededRow(
      state.seed,
      newRowIndex,
      Logic.DIGITS_PER_ROW
    );
    state.targetGrid.push(newRowDigits);

    const rowEl = createMemorizeRowElement(newRowDigits, newRowIndex, true);
    state.memorizeRowEls.push(rowEl);
    els.memorizeGrid.appendChild(rowEl);
    rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function handleMemorizeWheel(event) {
    if (state.phase !== 'memorize') {
      return;
    }
    if (performance.now() - lastAppendTime < APPEND_COOLDOWN_MS) {
      wheelAccumulator = 0;
      return;
    }
    if (event.deltaY <= 0 || !isAtBottom()) {
      wheelAccumulator = 0;
      return;
    }
    wheelAccumulator += event.deltaY;
    if (wheelAccumulator >= WHEEL_THRESHOLD) {
      wheelAccumulator = 0;
      appendOneMemorizeRow();
    }
  }

  function handleMemorizeTouchStart(event) {
    if (event.touches.length === 1) {
      touchStartY = event.touches[0].clientY;
    }
  }

  function handleMemorizeTouchMove(event) {
    if (state.phase !== 'memorize' || touchStartY === null || event.touches.length !== 1) {
      return;
    }
    const currentY = event.touches[0].clientY;
    const swipeDistance = touchStartY - currentY;
    if (swipeDistance >= TOUCH_SWIPE_THRESHOLD && isAtBottom()) {
      touchStartY = currentY;
      appendOneMemorizeRow();
    }
  }

  function handleMemorizeTouchEnd() {
    touchStartY = null;
  }

  function handleMemorizeKeyDown(event) {
    if (state.phase !== 'memorize') {
      return;
    }
    if ((event.key === 'ArrowDown' || event.key === 'PageDown') && isAtBottom()) {
      appendOneMemorizeRow();
    }
  }

  function attachMemorizeScrollListeners() {
    if (scrollListenersActive) {
      return;
    }
    scrollListenersActive = true;
    wheelAccumulator = 0;
    lastAppendTime = 0;
    touchStartY = null;

    window.addEventListener('wheel', handleMemorizeWheel, { passive: true });
    window.addEventListener('touchstart', handleMemorizeTouchStart, { passive: true });
    window.addEventListener('touchmove', handleMemorizeTouchMove, { passive: true });
    window.addEventListener('touchend', handleMemorizeTouchEnd, { passive: true });
    window.addEventListener('keydown', handleMemorizeKeyDown);
  }

  function detachMemorizeScrollListeners() {
    if (!scrollListenersActive) {
      return;
    }
    scrollListenersActive = false;
    window.removeEventListener('wheel', handleMemorizeWheel);
    window.removeEventListener('touchstart', handleMemorizeTouchStart);
    window.removeEventListener('touchmove', handleMemorizeTouchMove);
    window.removeEventListener('touchend', handleMemorizeTouchEnd);
    window.removeEventListener('keydown', handleMemorizeKeyDown);
  }

  function handleTimerComplete(phase) {
    if (phase === 'memorize') {
      startRecallPhase();
    } else if (phase === 'recall') {
      showResultsPhase();
    }
  }

  function tickPhaseTimer() {
    if (!activeTimerPhase || state.phase !== activeTimerPhase) {
      stopPhaseTimer();
      return;
    }
    const phase = activeTimerPhase;
    const now = Date.now();
    const remainingMs = Math.max(0, activeTimerEndTimeMs - now);
    const remaining = Logic.computeRemainingProgress(
      now,
      activeTimerEndTimeMs,
      activeTimerDurationMs
    );
    updateProgressBar(remaining);
    updateTimerText(phase, remainingMs);

    if (remaining <= 0) {
      handleTimerComplete(phase);
      return;
    }
    timerRafId = requestAnimationFrame(tickPhaseTimer);
  }

  function startPhaseTimer(phase, durationMs, startTimeMs) {
    stopPhaseTimer();
    activeTimerPhase = phase;
    activeTimerDurationMs = durationMs;
    activeTimerEndTimeMs = startTimeMs + durationMs;
    lastTimerText = '';
    updateProgressBar(1);
    updateTimerText(phase, durationMs);

    timerRafId = requestAnimationFrame(tickPhaseTimer);
    timerIntervalId = setInterval(function () {
      if (!activeTimerPhase || state.phase !== activeTimerPhase) {
        stopPhaseTimer();
        return;
      }
      const currentPhase = activeTimerPhase;
      const now = Date.now();
      const remainingMs = Math.max(0, activeTimerEndTimeMs - now);
      const remaining = Logic.computeRemainingProgress(
        now,
        activeTimerEndTimeMs,
        activeTimerDurationMs
      );
      updateProgressBar(remaining);
      updateTimerText(currentPhase, remainingMs);
      if (remaining <= 0) {
        handleTimerComplete(currentPhase);
      }
    }, 250);
  }

  function startMemorizePhase() {
    if (!state.seed) {
      state.seed = Logic.generateRandomSeed();
      syncUrlSeed(state.seed);
    }
    state.targetGrid = Logic.generateSeededGrid(
      state.seed,
      Logic.INITIAL_ROWS,
      Logic.DIGITS_PER_ROW
    );
    state.highlightedChunks = new Set();
    renderInitialMemorizeGrid();
    showPhase('memorize');
    window.scrollTo({ top: 0, behavior: 'auto' });

    memorizeDurationMs = state.selectedMinutes * 60 * 1000;
    memorizeStartTimeMs = Date.now();
    memorizeElapsedMs = 0;
    recallStartTimeMs = 0;
    recallDurationMs = 0;
    recallElapsedMs = 0;

    attachMemorizeScrollListeners();
    startPhaseTimer('memorize', memorizeDurationMs, memorizeStartTimeMs);
  }

  function handleMemorizeClick(event) {
    if (state.phase !== 'memorize') {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.classList.contains('memorize-cell')) {
      return;
    }
    const rowIndex = Number(target.dataset.row);
    const colIndex = Number(target.dataset.col);
    const result = Logic.toggleMemorizeChunk(state.highlightedChunks, rowIndex, colIndex);
    state.highlightedChunks = result.nextSet;

    const rowEl = state.memorizeRowEls[rowIndex];
    if (!rowEl) {
      return;
    }
    for (let c = result.startCol; c <= result.endCol && c < rowEl.children.length; c++) {
      rowEl.children[c].classList.toggle('is-highlighted', result.isHighlighted);
    }
  }

  function handleMemorizePointerOver(event) {
    if (state.phase !== 'memorize' || event.pointerType !== 'mouse') {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.classList.contains('memorize-cell')) {
      return;
    }
    const rowIndex = Number(target.dataset.row);
    const colIndex = Number(target.dataset.col);
    const chunkIndex = Math.floor(colIndex / Logic.MEMORIZE_CHUNK_SIZE);
    clearHoveredChunk();
    const cells = getChunkCells(rowIndex, chunkIndex);
    for (let i = 0; i < cells.length; i++) {
      cells[i].classList.add('is-chunk-hover');
    }
    hoveredChunkCells = cells;
  }

  function handleMemorizePointerLeave(event) {
    if (event.pointerType === 'mouse') {
      clearHoveredChunk();
    }
  }

  function focusRecallCell(row, col) {
    const rowEls = state.recallInputEls[row];
    if (!rowEls) {
      return;
    }
    const input = rowEls[col];
    if (!input) {
      return;
    }
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  }

  function setRecallCellValue(row, col, digit) {
    state.answerGrid[row][col] = digit;
    const input = state.recallInputEls[row][col];
    if (input && input.value !== digit) {
      input.value = digit;
    }
  }

  function advanceToNextEmpty(row, col) {
    const next = Logic.findNextEmptyCell(state.answerGrid, row, col);
    if (next) {
      focusRecallCell(next.row, next.col);
    }
  }

  function handleRecallKeyDown(event) {
    if (state.phase !== 'recall') {
      return;
    }
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.classList.contains('recall-cell')) {
      return;
    }

    const row = Number(input.dataset.row);
    const col = Number(input.dataset.col);
    const rowCount = state.answerGrid.length;
    const cols = Logic.DIGITS_PER_ROW;
    const idx = row * cols + col;
    const key = event.key;

    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (/^[0-9]$/.test(key)) {
      event.preventDefault();
      setRecallCellValue(row, col, key);
      advanceToNextEmpty(row, col);
      return;
    }

    if (key === 'Backspace') {
      event.preventDefault();
      if (state.answerGrid[row][col] !== '') {
        setRecallCellValue(row, col, '');
      } else if (idx > 0) {
        const prevIdx = idx - 1;
        const prevRow = Math.floor(prevIdx / cols);
        const prevCol = prevIdx % cols;
        setRecallCellValue(prevRow, prevCol, '');
        focusRecallCell(prevRow, prevCol);
      }
      return;
    }

    if (key === 'Delete') {
      event.preventDefault();
      setRecallCellValue(row, col, '');
      return;
    }

    if (key === 'ArrowLeft') {
      event.preventDefault();
      if (idx > 0) {
        const prevIdx = idx - 1;
        focusRecallCell(Math.floor(prevIdx / cols), prevIdx % cols);
      }
      return;
    }

    if (key === 'ArrowRight') {
      event.preventDefault();
      if (idx < rowCount * cols - 1) {
        const nextIdx = idx + 1;
        focusRecallCell(Math.floor(nextIdx / cols), nextIdx % cols);
      }
      return;
    }

    if (key === 'ArrowUp') {
      event.preventDefault();
      if (row > 0) {
        focusRecallCell(row - 1, col);
      }
      return;
    }

    if (key === 'ArrowDown') {
      event.preventDefault();
      if (row < rowCount - 1) {
        focusRecallCell(row + 1, col);
      }
      return;
    }

    if (key.length === 1) {
      event.preventDefault();
    }
  }

  function handleRecallInput(event) {
    if (state.phase !== 'recall') {
      return;
    }
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.classList.contains('recall-cell')) {
      return;
    }
    const row = Number(input.dataset.row);
    const col = Number(input.dataset.col);
    const digits = Logic.sanitizeDigitInput(input.value);

    if (digits.length === 0) {
      setRecallCellValue(row, col, '');
      return;
    }

    const lastDigit = digits[digits.length - 1];
    setRecallCellValue(row, col, lastDigit);
    advanceToNextEmpty(row, col);
  }

  function handleRecallPaste(event) {
    if (state.phase !== 'recall') {
      return;
    }
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.classList.contains('recall-cell')) {
      return;
    }
    const text = event.clipboardData ? event.clipboardData.getData('text') : '';
    const digits = Logic.sanitizeDigitInput(text);
    event.preventDefault();
    if (digits.length === 0) {
      return;
    }

    let row = Number(input.dataset.row);
    let col = Number(input.dataset.col);
    let lastPos = { row, col };

    for (let i = 0; i < digits.length; i++) {
      setRecallCellValue(row, col, digits[i]);
      lastPos = { row, col };
      const next = Logic.findNextEmptyCell(state.answerGrid, row, col);
      if (!next) {
        return;
      }
      row = next.row;
      col = next.col;
    }

    focusRecallCell(row, col);
  }

  function renderRecallGrid() {
    els.recallGrid.textContent = '';
    state.recallInputEls = [];
    const fragment = document.createDocumentFragment();
    const rowCount = state.answerGrid.length;
    const cols = Logic.DIGITS_PER_ROW;

    for (let r = 0; r < rowCount; r++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'digit-row';
      rowEl.dataset.rowLabel = t('rowLabel', { row: r + 1 });
      const rowInputs = new Array(cols);

      for (let c = 0; c < cols; c++) {
        const input = document.createElement('input');
        input.type = 'text';
        input.inputMode = 'numeric';
        input.autocomplete = 'off';
        input.autocapitalize = 'off';
        input.spellcheck = false;
        input.className = 'recall-cell';
        input.dataset.row = String(r);
        input.dataset.col = String(c);
        input.setAttribute(
          'aria-label',
          t('ariaRecallCell', { row: r + 1, col: c + 1 })
        );
        rowInputs[c] = input;
        rowEl.appendChild(input);
      }

      state.recallInputEls.push(rowInputs);
      fragment.appendChild(rowEl);
    }

    els.recallGrid.appendChild(fragment);
  }

  function startRecallPhase() {
    if (state.phase !== 'memorize') {
      return;
    }
    const now = Date.now();
    memorizeElapsedMs = Logic.computeElapsedMs(
      memorizeStartTimeMs,
      now,
      memorizeDurationMs
    );

    stopPhaseTimer();
    detachMemorizeScrollListeners();
    clearHoveredChunk();

    state.answerGrid = Logic.createEmptyAnswerGrid(
      state.targetGrid.length,
      Logic.DIGITS_PER_ROW
    );
    renderRecallGrid();
    showPhase('recall');
    window.scrollTo({ top: 0, behavior: 'auto' });

    recallDurationMs = Logic.RECALL_DURATION_MINUTES * 60 * 1000;
    recallStartTimeMs = now;
    recallElapsedMs = 0;
    startPhaseTimer('recall', recallDurationMs, recallStartTimeMs);

    if (state.recallInputEls.length > 0 && state.recallInputEls[0].length > 0) {
      focusRecallCell(0, 0);
    }
  }

  function showResultsPhase() {
    if (state.phase !== 'recall') {
      return;
    }
    recallElapsedMs = Logic.computeElapsedMs(
      recallStartTimeMs,
      Date.now(),
      recallDurationMs
    );

    stopPhaseTimer();
    detachMemorizeScrollListeners();

    const evaluation = Logic.evaluateSession(state.targetGrid, state.answerGrid);

    els.resultsScore.textContent = String(evaluation.totalScore);
    els.resultsCorrectDigits.textContent = String(evaluation.correctDigits);
    els.resultsMemorizeTime.textContent = Logic.formatDuration(memorizeElapsedMs);
    els.resultsRecallTime.textContent = Logic.formatDuration(recallElapsedMs);

    els.resultsGrid.textContent = '';
    const fragment = document.createDocumentFragment();

    for (let r = 0; r < evaluation.rows.length; r++) {
      const rowData = evaluation.rows[r];
      const rowEl = document.createElement('div');
      rowEl.className = 'digit-row';
      rowEl.dataset.rowLabel = t('rowLabel', { row: r + 1 });

      for (let c = 0; c < rowData.cells.length; c++) {
        const cellData = rowData.cells[c];
        const cellEl = document.createElement('span');
        if (cellData.isCorrect) {
          cellEl.className = 'result-cell result-cell--correct';
          cellEl.textContent = cellData.entered;
        } else if (cellData.entered === '') {
          cellEl.className = 'result-cell result-cell--wrong result-cell--missed';
          cellEl.textContent = '·';
          cellEl.dataset.expected = cellData.expected;
          cellEl.setAttribute(
            'aria-label',
            t('ariaMissedCell', { expected: cellData.expected })
          );
        } else {
          cellEl.className = 'result-cell result-cell--wrong';
          cellEl.textContent = cellData.entered;
          cellEl.dataset.expected = cellData.expected;
          cellEl.setAttribute(
            'aria-label',
            t('ariaWrongCell', {
              entered: cellData.entered,
              expected: cellData.expected,
            })
          );
        }
        rowEl.appendChild(cellEl);
      }

      fragment.appendChild(rowEl);
    }

    els.resultsGrid.appendChild(fragment);
    showPhase('results');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetToSetup(options) {
    const keepSeed = Boolean(options && options.keepSeed);

    clearCountdownTimers();
    stopPhaseTimer();
    detachMemorizeScrollListeners();
    clearHoveredChunk();

    memorizeStartTimeMs = 0;
    memorizeDurationMs = 0;
    memorizeElapsedMs = 0;
    recallStartTimeMs = 0;
    recallDurationMs = 0;
    recallElapsedMs = 0;

    state.targetGrid = [];
    state.highlightedChunks = new Set();
    state.answerGrid = [];
    state.memorizeRowEls = [];
    state.recallInputEls = [];

    els.memorizeGrid.textContent = '';
    els.recallGrid.textContent = '';
    els.resultsGrid.textContent = '';
    els.resultsScore.textContent = '';
    els.resultsCorrectDigits.textContent = '';
    els.resultsMemorizeTime.textContent = '';
    els.resultsRecallTime.textContent = '';
    els.memorizeTimer.textContent = '';
    els.recallTimer.textContent = '';
    lastTimerText = '';

    if (keepSeed && state.seed) {
      state.seedPinned = true;
      syncUrlSeed(state.seed);
    } else {
      state.seed = null;
      state.seedPinned = false;
      syncUrlSeed(null);
    }
    renderSeedBanner();

    showPhase('setup');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  els.btnSeedClear.addEventListener('click', function () {
    state.seed = null;
    state.seedPinned = false;
    syncUrlSeed(null);
    renderSeedBanner();
  });

  window.addEventListener('popstate', function () {
    if (state.phase === 'setup') {
      loadSeedFromUrl();
    }
  });

  for (let i = 0; i < els.durationBtns.length; i++) {
    els.durationBtns[i].addEventListener('click', function (event) {
      const minutes = Number(event.currentTarget.dataset.minutes);
      selectDuration(minutes);
    });
  }

  els.btnStart.addEventListener('click', startCountdown);

  document.addEventListener('keydown', function (event) {
    if (
      state.phase === 'setup' &&
      event.key === 'Enter' &&
      state.selectedMinutes !== null
    ) {
      const active = document.activeElement;
      if (active instanceof HTMLButtonElement && active !== els.btnStart) {
        return;
      }
      event.preventDefault();
      startCountdown();
    }
  });

  els.memorizeGrid.addEventListener('click', handleMemorizeClick);
  els.memorizeGrid.addEventListener('pointerover', handleMemorizePointerOver);
  els.memorizeGrid.addEventListener('pointerleave', handleMemorizePointerLeave);

  els.recallGrid.addEventListener('keydown', handleRecallKeyDown);
  els.recallGrid.addEventListener('input', handleRecallInput);
  els.recallGrid.addEventListener('paste', handleRecallPaste);

  els.btnMemorizeDone.addEventListener('click', startRecallPhase);
  els.btnDone.addEventListener('click', showResultsPhase);
  els.btnRetry.addEventListener('click', function () {
    resetToSetup({ keepSeed: false });
  });
  els.btnRetrySame.addEventListener('click', function () {
    resetToSetup({ keepSeed: true });
  });

  window.addEventListener('languagechange', function () {
    state.locale = detectBrowserLocale();
    applyLocalization();
  });

  state.locale = detectBrowserLocale();
  applyLocalization();
  loadSeedFromUrl();
  showPhase('setup');

  if (
    'serviceWorker' in navigator &&
    (window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1')
  ) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {
        // Ignore service worker registration errors in restricted contexts
      });
    });
  }
})();
