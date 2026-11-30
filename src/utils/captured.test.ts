import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCapturedSummary } from './captured';

test('starting position has zero captured pieces and zero advantage', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const res = computeCapturedSummary(startFen);
  assert.deepEqual(res.capturedByWhite, []);
  assert.deepEqual(res.capturedByBlack, []);
  assert.equal(res.whiteAdvantage, 0);
});

test('counts multiple captured pawns and pieces accurately in value order', () => {
  // White is missing 1 knight; Black is missing 1 queen and 3 pawns
  const fen = 'rnb1kbnr/pp3ppp/8/8/8/8/PPPPPPPP/R1BQKBNR w KQkq - 0 1';
  const res = computeCapturedSummary(fen);
  assert.deepEqual(res.capturedByWhite, [
    { type: 'q', count: 1 },
    { type: 'p', count: 3 },
  ]);
  assert.deepEqual(res.capturedByBlack, [{ type: 'n', count: 1 }]);
  assert.equal(res.whiteAdvantage, 9); // +12 for white minus +3 for black = +9
});
