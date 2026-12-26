'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');

function makeSequentialRng(digits) {
  let i = 0;
  return function () {
    const val = digits[i % digits.length];
    i += 1;
    return val;
  };
}

test('generateRow produces exact length of digits 0-9', () => {
  const row = Logic.generateRow();
  assert.equal(row.length, 40);
  for (const ch of row) {
    assert.match(ch, /^[0-9]$/);
  }
});

test('generateGrid produces default 10x40 grid and supports custom dimensions', () => {
  const defaultGrid = Logic.generateGrid();
  assert.equal(defaultGrid.length, 10);
  for (const row of defaultGrid) {
    assert.equal(row.length, 40);
    for (const ch of row) {
      assert.match(ch, /^[0-9]$/);
    }
  }

  const rng = makeSequentialRng(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
  const custom = Logic.generateGrid(3, 40, rng);
  assert.equal(custom.length, 3);
  assert.equal(custom[0].slice(0, 10).join(''), '0123456789');
});

test('toggleMemorizeChunk toggles 4-digit chunks on and off cleanly', () => {
  const empty = new Set();

  // First chunk boundaries (0..3)
  const firstOn = Logic.toggleMemorizeChunk(empty, 0, 2);
  assert.equal(firstOn.chunkIndex, 0);
  assert.equal(firstOn.startCol, 0);
  assert.equal(firstOn.endCol, 3);
  assert.equal(firstOn.isHighlighted, true);
  assert.equal(firstOn.nextSet.has('0:0'), true);
  assert.equal(empty.size, 0);

  // Clicking a different digit in the same 4-digit chunk reverts it
  const firstOff = Logic.toggleMemorizeChunk(firstOn.nextSet, 0, 0);
  assert.equal(firstOff.isHighlighted, false);
  assert.equal(firstOff.nextSet.size, 0);

  // Adjacent chunk (4..7) and last chunk (36..39) on another row are independent
  const secondOn = Logic.toggleMemorizeChunk(firstOn.nextSet, 0, 4);
  assert.equal(secondOn.startCol, 4);
  assert.equal(secondOn.endCol, 7);
  const lastOn = Logic.toggleMemorizeChunk(secondOn.nextSet, 9, 39);
  assert.equal(lastOn.chunkIndex, 9);
  assert.equal(lastOn.startCol, 36);
  assert.equal(lastOn.endCol, 39);
  assert.equal(lastOn.nextSet.size, 3);
  assert.equal(lastOn.nextSet.has(Logic.getMemorizeChunkKey(0, 3)), true);
  assert.equal(lastOn.nextSet.has(Logic.getMemorizeChunkKey(0, 7)), true);
  assert.equal(lastOn.nextSet.has(Logic.getMemorizeChunkKey(9, 36)), true);
});

test('sanitizeDigitInput strips all non-digit characters', () => {
  assert.equal(Logic.sanitizeDigitInput('12a3-4 5\n6'), '123456');
  assert.equal(Logic.sanitizeDigitInput('abc'), '');
  assert.equal(Logic.sanitizeDigitInput(null), '');
});

test('findNextEmptyCell advances left-to-right, wraps rows, skips filled, and returns null at end', () => {
  const grid = Logic.createEmptyAnswerGrid(2, 40);

  // Simple left-to-right advance
  assert.deepEqual(Logic.findNextEmptyCell(grid, 0, 0), { row: 0, col: 1 });

  // Wrap from col 39 to next row col 0
  assert.deepEqual(Logic.findNextEmptyCell(grid, 0, 39), { row: 1, col: 0 });

  // Skip already-filled cells across row boundary
  grid[0][39] = '5';
  grid[1][0] = '6';
  grid[1][1] = '7';
  assert.deepEqual(Logic.findNextEmptyCell(grid, 0, 38), { row: 1, col: 2 });

  // Fill all remaining cells after (1, 2)
  for (let c = 2; c < 40; c++) {
    grid[1][c] = '9';
  }
  assert.equal(Logic.findNextEmptyCell(grid, 1, 2), null);
  assert.equal(Logic.findNextEmptyCell(grid, 1, 39), null);
});

test('evaluateRow scores 40 for perfect, 20 for 1 wrong or 1 empty, 0 for 2+ mistakes', () => {
  const target = Array.from({ length: 40 }, (_, i) => String(i % 10));

  // 40/40 correct
  const perfect = Logic.evaluateRow(target, target.slice());
  assert.equal(perfect.mistakes, 0);
  assert.equal(perfect.score, 40);

  // 39/40 correct, 1 wrong digit
  const oneWrongArr = target.slice();
  oneWrongArr[15] = oneWrongArr[15] === '9' ? '0' : '9';
  const oneWrong = Logic.evaluateRow(target, oneWrongArr);
  assert.equal(oneWrong.mistakes, 1);
  assert.equal(oneWrong.score, 20);
  assert.equal(oneWrong.cells[15].isCorrect, false);

  // 39/40 correct, 1 empty cell
  const oneEmptyArr = target.slice();
  oneEmptyArr[0] = '';
  const oneEmpty = Logic.evaluateRow(target, oneEmptyArr);
  assert.equal(oneEmpty.mistakes, 1);
  assert.equal(oneEmpty.score, 20);
  assert.equal(oneEmpty.cells[0].isCorrect, false);

  // 38/40 correct, 2 mistakes
  const twoWrongArr = target.slice();
  twoWrongArr[2] = '9';
  twoWrongArr[3] = '';
  const twoWrong = Logic.evaluateRow(target, twoWrongArr);
  assert.equal(twoWrong.mistakes, 2);
  assert.equal(twoWrong.score, 0);

  // All empty row
  const allEmpty = Logic.evaluateRow(target, new Array(40).fill(''));
  assert.equal(allEmpty.mistakes, 40);
  assert.equal(allEmpty.score, 0);
});

test('evaluateSession aggregates totals and maxScore across more than 10 rows', () => {
  const targetGrid = Logic.generateGrid(12, 40, makeSequentialRng(['1', '2', '3', '4']));
  const answerGrid = targetGrid.map((row) => row.slice());

  // Row 0: perfect (40)
  // Row 1: 1 wrong (20)
  answerGrid[1][10] = '9';
  // Row 2: 2 wrong (0)
  answerGrid[2][0] = '9';
  answerGrid[2][1] = '9';
  // Row 3: 1 empty (20)
  answerGrid[3][39] = '';
  // Rows 4..11 (8 rows): perfect (8 * 40 = 320)

  const summary = Logic.evaluateSession(targetGrid, answerGrid);
  assert.equal(summary.rows.length, 12);
  assert.equal(summary.maxScore, 480);
  assert.equal(summary.totalScore, 400);
  assert.equal(summary.perfectRows, 9);
  assert.equal(summary.oneMistakeRows, 2);
  assert.equal(summary.totalDigits, 480);
  assert.equal(summary.correctDigits, 476);

  // Incomplete single row with 3 correct digits still counts correctDigits when totalScore is 0
  const partialTarget = [Logic.generateRow(40, makeSequentialRng(['1', '2', '3', '4']))];
  const partialAnswer = [new Array(40).fill('')];
  partialAnswer[0][0] = partialTarget[0][0];
  partialAnswer[0][1] = partialTarget[0][1];
  partialAnswer[0][2] = partialTarget[0][2];
  partialAnswer[0][3] = partialTarget[0][3] === '9' ? '0' : '9';
  const partialSummary = Logic.evaluateSession(partialTarget, partialAnswer);
  assert.equal(partialSummary.totalScore, 0);
  assert.equal(partialSummary.correctDigits, 3);
});

test('computeRemainingProgress starts at 1, halves at midpoint, and clamps to [0, 1]', () => {
  const duration = 60000;
  const end = 160000;

  assert.equal(Logic.computeRemainingProgress(100000, end, duration), 1);
  assert.equal(Logic.computeRemainingProgress(130000, end, duration), 0.5);
  assert.equal(Logic.computeRemainingProgress(160000, end, duration), 0);
  assert.equal(Logic.computeRemainingProgress(180000, end, duration), 0);
  assert.equal(Logic.computeRemainingProgress(90000, end, duration), 1);
});

test('generateSeededGrid is deterministic per seed and independent of other seeds', () => {
  const gridA1 = Logic.generateSeededGrid('demo42', 10, 40);
  const gridA2 = Logic.generateSeededGrid('demo42', 10, 40);
  const gridB = Logic.generateSeededGrid('demo43', 10, 40);
  const unicodeGrid1 = Logic.generateSeededGrid('тренировка-1', 2, 40);
  const unicodeGrid2 = Logic.generateSeededGrid('тренировка-1', 2, 40);

  assert.deepEqual(gridA1, gridA2);
  assert.notDeepEqual(gridA1, gridB);
  assert.deepEqual(unicodeGrid1, unicodeGrid2);

  for (const row of gridA1) {
    assert.equal(row.length, 40);
    for (const ch of row) {
      assert.match(ch, /^[0-9]$/);
    }
  }
});

test('generateSeededRow matches corresponding row inside generateSeededGrid', () => {
  const seed = 'scroll-check';
  const grid12 = Logic.generateSeededGrid(seed, 12, 40);

  assert.deepEqual(Logic.generateSeededRow(seed, 0, 40), grid12[0]);
  assert.deepEqual(Logic.generateSeededRow(seed, 10, 40), grid12[10]);
  assert.deepEqual(Logic.generateSeededRow(seed, 11, 40), grid12[11]);
});

test('generateRandomSeed returns valid URL-safe seeds of requested length', () => {
  const s1 = Logic.generateRandomSeed();
  const s2 = Logic.generateRandomSeed();
  assert.match(s1, /^[a-hjkmnpqrstuvwxyz2-9]{8}$/);
  assert.match(s2, /^[a-hjkmnpqrstuvwxyz2-9]{8}$/);
  assert.notEqual(s1, s2);

  const custom = Logic.generateRandomSeed(5, () => 0);
  assert.equal(custom, 'aaaaa');
});

test('parseSeedFromSearch parses, trims, and rejects empty values', () => {
  assert.equal(Logic.parseSeedFromSearch('?seed=abc123'), 'abc123');
  assert.equal(Logic.parseSeedFromSearch('?foo=bar&seed=%20my-seed%20'), 'my-seed');
  assert.equal(Logic.parseSeedFromSearch('?seed='), null);
  assert.equal(Logic.parseSeedFromSearch('?seed=%20%20'), null);
  assert.equal(Logic.parseSeedFromSearch('?other=1'), null);
  assert.equal(Logic.parseSeedFromSearch(''), null);
  assert.equal(Logic.parseSeedFromSearch(null), null);
});

test('buildSeededUrl preserves pathname, other query params, and hash', () => {
  assert.equal(
    Logic.buildSeededUrl('https://example.com/', 'abc123'),
    '/?seed=abc123'
  );
  assert.equal(
    Logic.buildSeededUrl('https://azizbekphd.github.io/mnemonics/?mode=fast#top', 'seed9'),
    '/mnemonics/?mode=fast&seed=seed9#top'
  );
  assert.equal(
    Logic.buildSeededUrl('https://azizbekphd.github.io/mnemonics/?seed=old&foo=1#h', null),
    '/mnemonics/?foo=1#h'
  );
});

test('resolveLocale picks first supported browser language and falls back to en', () => {
  assert.equal(Logic.resolveLocale(['ru-RU', 'en-US']), 'ru');
  assert.equal(Logic.resolveLocale(['uz-Latn-UZ']), 'uz');
  assert.equal(Logic.resolveLocale(['en-US', 'ru-RU']), 'en');
  assert.equal(Logic.resolveLocale(['de-DE', 'ru']), 'ru');
  assert.equal(Logic.resolveLocale(['fr-FR']), 'en');
  assert.equal(Logic.resolveLocale('uz'), 'uz');
  assert.equal(Logic.resolveLocale(null), 'en');
  assert.equal(Logic.resolveLocale([]), 'en');
});

test('TRANSLATIONS share identical key sets and format approved strings', () => {
  const enKeys = Object.keys(Logic.TRANSLATIONS.en).sort();
  for (const locale of Logic.SUPPORTED_LOCALES) {
    assert.deepEqual(Object.keys(Logic.TRANSLATIONS[locale]).sort(), enKeys);
    for (const key of enKeys) {
      assert.equal(typeof Logic.TRANSLATIONS[locale][key], 'string');
      assert.ok(Logic.TRANSLATIONS[locale][key].length > 0);
    }
  }

  assert.equal(
    Logic.translate('uz', 'ariaRecallGrid'),
    'Eslab qolingan raqamlarni kiriting'
  );
  assert.equal(Logic.translate('ru', 'rowLabel', { row: 7 }), 'Строка 7');
  assert.equal(Logic.translate('uz', 'rowLabel', { row: 7 }), 'Qator 7');
  assert.equal(Logic.translate('ru', 'minutesOption', { minutes: 5 }), '5 мин');
  assert.equal(Logic.translate('uz', 'minutesOption', { minutes: 10 }), '10 daq');
  assert.equal(Logic.translate('en', 'scoreLabel'), 'Score');
  assert.equal(Logic.translate('en', 'correctDigitsLabel'), 'Correct digits');
  assert.equal(Logic.translate('ru', 'scoreLabel'), 'Счёт');
  assert.equal(Logic.translate('ru', 'correctDigitsLabel'), 'Верных цифр');
  assert.equal(Logic.translate('uz', 'scoreLabel'), 'Ball');
  assert.equal(Logic.translate('uz', 'correctDigitsLabel'), "To'g'ri raqamlar");
  assert.equal(Logic.translate('en', 'memorizeTimeLabel'), 'Memorization');
  assert.equal(Logic.translate('en', 'recallTimeLabel'), 'Recall');
  assert.equal(Logic.translate('ru', 'memorizeTimeLabel'), 'Запоминание');
  assert.equal(Logic.translate('ru', 'recallTimeLabel'), 'Воспроизведение');
  assert.equal(Logic.translate('uz', 'memorizeTimeLabel'), 'Eslab qolish');
  assert.equal(Logic.translate('uz', 'recallTimeLabel'), 'Javob berish');
  assert.equal(Logic.translate('fr', 'start'), 'Start');
});

test('RECALL_DURATION_MINUTES defaults to 15', () => {
  assert.equal(Logic.RECALL_DURATION_MINUTES, 15);
});

test('computeElapsedMs clamps negative, over-duration, and invalid inputs', () => {
  assert.equal(Logic.computeElapsedMs(1000, 5500, 300000), 4500);
  assert.equal(Logic.computeElapsedMs(1000, 500, 300000), 0);
  assert.equal(Logic.computeElapsedMs(1000, 400000, 300000), 300000);
  assert.equal(Logic.computeElapsedMs(1000, 901000, 900000), 900000);
  assert.equal(Logic.computeElapsedMs(NaN, 5000, 300000), 0);
  assert.equal(Logic.computeElapsedMs(1000, Infinity, 300000), 0);
});

test('formatDuration formats elapsed milliseconds as M:SS', () => {
  assert.equal(Logic.formatDuration(0), '0:00');
  assert.equal(Logic.formatDuration(-1000), '0:00');
  assert.equal(Logic.formatDuration(NaN), '0:00');
  assert.equal(Logic.formatDuration(999), '0:00');
  assert.equal(Logic.formatDuration(5000), '0:05');
  assert.equal(Logic.formatDuration(65000), '1:05');
  assert.equal(Logic.formatDuration(300000), '5:00');
  assert.equal(Logic.formatDuration(900000), '15:00');
});

test('formatRemainingDuration rounds up partial seconds as M:SS', () => {
  assert.equal(Logic.formatRemainingDuration(0), '0:00');
  assert.equal(Logic.formatRemainingDuration(-500), '0:00');
  assert.equal(Logic.formatRemainingDuration(NaN), '0:00');
  assert.equal(Logic.formatRemainingDuration(1), '0:01');
  assert.equal(Logic.formatRemainingDuration(1000), '0:01');
  assert.equal(Logic.formatRemainingDuration(1001), '0:02');
  assert.equal(Logic.formatRemainingDuration(299000), '4:59');
  assert.equal(Logic.formatRemainingDuration(299001), '5:00');
  assert.equal(Logic.formatRemainingDuration(300000), '5:00');
  assert.equal(Logic.formatRemainingDuration(900000), '15:00');
});
