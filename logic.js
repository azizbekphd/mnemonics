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
  const MEMORIZE_CHUNK_SIZE = 4;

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

  return {
    DIGITS_PER_ROW,
    INITIAL_ROWS,
    DURATION_OPTIONS_MINUTES,
    MEMORIZE_CHUNK_SIZE,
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
  };
});
