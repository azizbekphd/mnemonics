(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.NumberMemoryLogic = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DIGITS_PER_ROW = 40;
  const INITIAL_ROWS = 10;
  const DURATION_OPTIONS_MINUTES = [5, 10, 15];
  const RECALL_DURATION_MINUTES = 15;
  const MEMORIZE_CHUNK_SIZE = 4;
  const SEED_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
  const DEFAULT_SEED_LENGTH = 8;
  const SUPPORTED_LOCALES = ['en', 'ru', 'uz'];

  const TRANSLATIONS = {
    en: {
      title: 'Number Memory',
      minutesOption: '{minutes} min',
      start: 'Start',
      done: 'Done',
      retry: 'Retry',
      retryThisTable: 'Retry this table',
      rowLabel: 'Row {row}',
      seedLabel: 'seed: {seed}',
      seedClear: 'new',
      scoreLabel: 'Score',
      correctDigitsLabel: 'Correct digits',
      memorizeTimeLabel: 'Memorization',
      recallTimeLabel: 'Recall',
      ariaTimer: 'Remaining memorization time',
      ariaRecallTimer: 'Remaining recall time',
      ariaDuration: 'Memorization duration',
      ariaMemorizeGrid: 'Numbers to memorize',
      ariaRecallGrid: 'Enter memorized numbers',
      ariaResultsGrid: 'Results',
      ariaRecallCell: 'Row {row}, Digit {col}',
      ariaMissedCell: 'Missed, expected {expected}',
      ariaWrongCell: 'Entered {entered}, expected {expected}',
    },
    ru: {
      title: 'Запоминание чисел',
      minutesOption: '{minutes} мин',
      start: 'Начать',
      done: 'Готово',
      retry: 'Ещё раз',
      retryThisTable: 'Повторить эту таблицу',
      rowLabel: 'Строка {row}',
      seedLabel: 'сид: {seed}',
      seedClear: 'новый',
      scoreLabel: 'Счёт',
      correctDigitsLabel: 'Верных цифр',
      memorizeTimeLabel: 'Запоминание',
      recallTimeLabel: 'Воспроизведение',
      ariaTimer: 'Оставшееся время запоминания',
      ariaRecallTimer: 'Оставшееся время воспроизведения',
      ariaDuration: 'Время запоминания',
      ariaMemorizeGrid: 'Числа для запоминания',
      ariaRecallGrid: 'Введите запомненные числа',
      ariaResultsGrid: 'Результаты',
      ariaRecallCell: 'Строка {row}, цифра {col}',
      ariaMissedCell: 'Пропущено, ожидалось {expected}',
      ariaWrongCell: 'Введено {entered}, ожидалось {expected}',
    },
    uz: {
      title: 'Raqamlarni eslab qolish',
      minutesOption: '{minutes} daq',
      start: 'Boshlash',
      done: 'Tayyor',
      retry: 'Qayta urinish',
      retryThisTable: 'Shu jadvalni takrorlash',
      rowLabel: 'Qator {row}',
      seedLabel: 'seed: {seed}',
      seedClear: 'yangi',
      scoreLabel: 'Ball',
      correctDigitsLabel: "To'g'ri raqamlar",
      memorizeTimeLabel: 'Eslab qolish',
      recallTimeLabel: 'Javob berish',
      ariaTimer: 'Eslab qolish uchun qolgan vaqt',
      ariaRecallTimer: 'Javob berish uchun qolgan vaqt',
      ariaDuration: 'Eslab qolish vaqti',
      ariaMemorizeGrid: 'Eslab qolish uchun raqamlar',
      ariaRecallGrid: 'Eslab qolingan raqamlarni kiriting',
      ariaResultsGrid: 'Natijalar',
      ariaRecallCell: '{row}-qator, {col}-raqam',
      ariaMissedCell: "O'tkazib yuborilgan, to'g'ri javob: {expected}",
      ariaWrongCell: "Kiritilgan: {entered}, to'g'ri javob: {expected}",
    },
  };

  function resolveLocale(languages) {
    const candidates = Array.isArray(languages)
      ? languages
      : typeof languages === 'string'
        ? [languages]
        : [];
    for (let i = 0; i < candidates.length; i++) {
      const raw = candidates[i];
      if (typeof raw !== 'string') {
        continue;
      }
      const primary = raw.trim().toLowerCase().split(/[-_]/)[0];
      if (SUPPORTED_LOCALES.indexOf(primary) !== -1) {
        return primary;
      }
    }
    return 'en';
  }

  function formatMessage(template, params) {
    if (!params) {
      return template;
    }
    return String(template).replace(/\{(\w+)\}/g, function (match, key) {
      return Object.prototype.hasOwnProperty.call(params, key)
        ? String(params[key])
        : match;
    });
  }

  function translate(locale, key, params) {
    const dict = Object.prototype.hasOwnProperty.call(TRANSLATIONS, locale)
      ? TRANSLATIONS[locale]
      : TRANSLATIONS.en;
    const template = Object.prototype.hasOwnProperty.call(dict, key)
      ? dict[key]
      : TRANSLATIONS.en[key];
    return template === undefined ? key : formatMessage(template, params);
  }

  function cyrb128(str) {
    let h1 = 1779033703;
    let h2 = 3144134277;
    let h3 = 1013904242;
    let h4 = 2773480762;
    for (let i = 0; i < str.length; i++) {
      const k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return [
      (h1 ^ h2 ^ h3 ^ h4) >>> 0,
      (h2 ^ h1) >>> 0,
      (h3 ^ h1) >>> 0,
      (h4 ^ h1) >>> 0,
    ];
  }

  function sfc32(a, b, c, d) {
    return function () {
      a >>>= 0;
      b >>>= 0;
      c >>>= 0;
      d >>>= 0;
      let t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      return t >>> 0;
    };
  }

  function createSeededDigitRng(seed) {
    const state = cyrb128(String(seed));
    const nextUint32 = sfc32(state[0], state[1], state[2], state[3]);
    return function () {
      while (true) {
        const u32 = nextUint32();
        if (u32 < 4294967290) {
          return String(u32 % 10);
        }
      }
    };
  }

  function generateSeededRow(seed, rowIndex, length = DIGITS_PER_ROW) {
    const rng = createSeededDigitRng(String(seed) + '\0' + rowIndex);
    return generateRow(length, rng);
  }

  function generateSeededGrid(seed, rowCount = INITIAL_ROWS, cols = DIGITS_PER_ROW) {
    const grid = new Array(rowCount);
    for (let r = 0; r < rowCount; r++) {
      grid[r] = generateSeededRow(seed, r, cols);
    }
    return grid;
  }

  function generateRandomSeed(length = DEFAULT_SEED_LENGTH, rng) {
    const alphabetLen = SEED_ALPHABET.length;
    const limit = Math.floor(256 / alphabetLen) * alphabetLen;
    let out = '';

    if (typeof rng === 'function') {
      for (let i = 0; i < length; i++) {
        const val = Number(rng());
        const idx =
          val >= 0 && val < 1
            ? Math.floor(val * alphabetLen)
            : Math.abs(Math.floor(val)) % alphabetLen;
        out += SEED_ALPHABET[idx];
      }
      return out;
    }

    if (
      typeof globalThis !== 'undefined' &&
      globalThis.crypto &&
      typeof globalThis.crypto.getRandomValues === 'function'
    ) {
      const buf = new Uint8Array(1);
      while (out.length < length) {
        globalThis.crypto.getRandomValues(buf);
        if (buf[0] < limit) {
          out += SEED_ALPHABET[buf[0] % alphabetLen];
        }
      }
      return out;
    }

    for (let i = 0; i < length; i++) {
      out += SEED_ALPHABET[Math.floor(Math.random() * alphabetLen)];
    }
    return out;
  }

  function parseSeedFromSearch(search) {
    if (!search || typeof search !== 'string') {
      return null;
    }
    const params = new URLSearchParams(search);
    const raw = params.get('seed');
    if (raw === null) {
      return null;
    }
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  function buildSeededUrl(currentHref, seed) {
    const url = new URL(currentHref);
    if (seed === null || seed === undefined || String(seed).trim() === '') {
      url.searchParams.delete('seed');
    } else {
      url.searchParams.set('seed', String(seed).trim());
    }
    return url.pathname + url.search + url.hash;
  }

  function defaultRandomDigit() {
    if (
      typeof globalThis !== 'undefined' &&
      globalThis.crypto &&
      typeof globalThis.crypto.getRandomValues === 'function'
    ) {
      const buf = new Uint8Array(1);
      while (true) {
        globalThis.crypto.getRandomValues(buf);
        if (buf[0] < 250) {
          return String(buf[0] % 10);
        }
      }
    }
    return String(Math.floor(Math.random() * 10));
  }

  function generateRow(length = DIGITS_PER_ROW, rng) {
    const pick = typeof rng === 'function' ? rng : defaultRandomDigit;
    const row = new Array(length);
    for (let i = 0; i < length; i++) {
      const value = pick();
      if (typeof value === 'string') {
        const sanitized = sanitizeDigitInput(value);
        row[i] = sanitized.length > 0 ? sanitized[0] : '0';
      } else {
        const num = Number(value);
        if (!Number.isFinite(num)) {
          row[i] = '0';
        } else if (num >= 0 && num < 1) {
          row[i] = String(Math.floor(num * 10));
        } else {
          row[i] = String(Math.abs(Math.floor(num)) % 10);
        }
      }
    }
    return row;
  }

  function generateGrid(rowCount = INITIAL_ROWS, cols = DIGITS_PER_ROW, rng) {
    const grid = new Array(rowCount);
    for (let r = 0; r < rowCount; r++) {
      grid[r] = generateRow(cols, rng);
    }
    return grid;
  }

  function getMemorizeChunkKey(rowIndex, colIndex) {
    const chunkIndex = Math.floor(colIndex / MEMORIZE_CHUNK_SIZE);
    return rowIndex + ':' + chunkIndex;
  }

  function toggleMemorizeChunk(highlightedSet, rowIndex, colIndex) {
    const chunkIndex = Math.floor(colIndex / MEMORIZE_CHUNK_SIZE);
    const key = rowIndex + ':' + chunkIndex;
    const startCol = chunkIndex * MEMORIZE_CHUNK_SIZE;
    const endCol = startCol + MEMORIZE_CHUNK_SIZE - 1;
    const nextSet = new Set(highlightedSet);
    let isHighlighted;

    if (nextSet.has(key)) {
      nextSet.delete(key);
      isHighlighted = false;
    } else {
      nextSet.add(key);
      isHighlighted = true;
    }

    return {
      nextSet,
      chunkIndex,
      startCol,
      endCol,
      isHighlighted,
    };
  }

  function createEmptyAnswerGrid(rowCount, cols = DIGITS_PER_ROW) {
    const grid = new Array(rowCount);
    for (let r = 0; r < rowCount; r++) {
      grid[r] = new Array(cols).fill('');
    }
    return grid;
  }

  function sanitizeDigitInput(rawValue) {
    if (rawValue === null || rawValue === undefined) {
      return '';
    }
    return String(rawValue).replace(/\D/g, '');
  }

  function findNextEmptyCell(answerGrid, fromRow, fromCol) {
    const rowCount = answerGrid.length;
    if (rowCount === 0) {
      return null;
    }
    const cols = answerGrid[0].length;
    if (cols === 0) {
      return null;
    }
    const totalCells = rowCount * cols;
    const startIndex = fromRow * cols + fromCol + 1;

    for (let idx = startIndex; idx < totalCells; idx++) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      if (answerGrid[r][c] === '') {
        return { row: r, col: c };
      }
    }
    return null;
  }

  function evaluateRow(targetRow, answerRow) {
    const cols = targetRow.length;
    const cells = new Array(cols);
    let mistakes = 0;

    for (let c = 0; c < cols; c++) {
      const expected = targetRow[c];
      const entered =
        answerRow && c < answerRow.length && answerRow[c] !== undefined
          ? answerRow[c]
          : '';
      const isCorrect = entered !== '' && entered === expected;
      if (!isCorrect) {
        mistakes += 1;
      }
      cells[c] = {
        expected,
        entered,
        isCorrect,
      };
    }

    let score = 0;
    if (mistakes === 0) {
      score = 40;
    } else if (mistakes === 1) {
      score = 20;
    }

    return {
      cells,
      mistakes,
      score,
    };
  }

  function evaluateSession(targetGrid, answerGrid) {
    const rows = new Array(targetGrid.length);
    let totalScore = 0;
    let perfectRows = 0;
    let oneMistakeRows = 0;
    let correctDigits = 0;
    let totalDigits = 0;

    for (let r = 0; r < targetGrid.length; r++) {
      const rowResult = evaluateRow(
        targetGrid[r],
        answerGrid && r < answerGrid.length ? answerGrid[r] : []
      );
      rows[r] = rowResult;
      totalScore += rowResult.score;
      if (rowResult.mistakes === 0) {
        perfectRows += 1;
      } else if (rowResult.mistakes === 1) {
        oneMistakeRows += 1;
      }
      totalDigits += targetGrid[r].length;
      for (let c = 0; c < rowResult.cells.length; c++) {
        if (rowResult.cells[c].isCorrect) {
          correctDigits += 1;
        }
      }
    }

    return {
      rows,
      totalScore,
      maxScore: targetGrid.length * 40,
      perfectRows,
      oneMistakeRows,
      correctDigits,
      totalDigits,
    };
  }

  function computeRemainingProgress(nowMs, endTimeMs, totalDurationMs) {
    if (!Number.isFinite(totalDurationMs) || totalDurationMs <= 0) {
      return 0;
    }
    const raw = (endTimeMs - nowMs) / totalDurationMs;
    if (raw <= 0) {
      return 0;
    }
    if (raw >= 1) {
      return 1;
    }
    return raw;
  }

  function computeElapsedMs(startTimeMs, nowMs, maxDurationMs) {
    if (!Number.isFinite(startTimeMs) || !Number.isFinite(nowMs)) {
      return 0;
    }
    const raw = nowMs - startTimeMs;
    if (raw <= 0) {
      return 0;
    }
    if (Number.isFinite(maxDurationMs) && maxDurationMs >= 0 && raw > maxDurationMs) {
      return maxDurationMs;
    }
    return raw;
  }

  function formatDuration(elapsedMs) {
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
      return '0:00';
    }
    const totalSeconds = Math.floor(elapsedMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return minutes + ':' + String(seconds).padStart(2, '0');
  }

  function formatRemainingDuration(remainingMs) {
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      return '0:00';
    }
    const totalSeconds = Math.ceil(remainingMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return minutes + ':' + String(seconds).padStart(2, '0');
  }

  return {
    DIGITS_PER_ROW,
    INITIAL_ROWS,
    DURATION_OPTIONS_MINUTES,
    RECALL_DURATION_MINUTES,
    MEMORIZE_CHUNK_SIZE,
    SEED_ALPHABET,
    DEFAULT_SEED_LENGTH,
    SUPPORTED_LOCALES,
    TRANSLATIONS,
    resolveLocale,
    formatMessage,
    translate,
    createSeededDigitRng,
    generateSeededRow,
    generateSeededGrid,
    generateRandomSeed,
    parseSeedFromSearch,
    buildSeededUrl,
    generateRow,
    generateGrid,
    getMemorizeChunkKey,
    toggleMemorizeChunk,
    createEmptyAnswerGrid,
    sanitizeDigitInput,
    findNextEmptyCell,
    evaluateRow,
    evaluateSession,
    computeRemainingProgress,
    computeElapsedMs,
    formatDuration,
    formatRemainingDuration,
  };
});
