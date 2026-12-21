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
