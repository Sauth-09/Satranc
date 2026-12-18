import { Chess, Move, PieceSymbol } from 'chess.js';

export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'master';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 25, 25, 10, 5, 5],
  [0, 0, 0, 20, 20, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, 10, 10, 10, 10, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 5, 5, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

const PST_MAP: Record<PieceSymbol, number[][]> = {
  p: PAWN_PST,
  n: KNIGHT_PST,
  b: BISHOP_PST,
  r: ROOK_PST,
  q: QUEEN_PST,
  k: KING_PST,
};

function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = board[row][col];
      if (!piece) continue;

      const base = PIECE_VALUES[piece.type];
      const pstRow = piece.color === 'w' ? row : 7 - row;
      const positional = PST_MAP[piece.type][pstRow][col];

      if (piece.color === 'w') {
        score += base + positional;
      } else {
        score -= base + positional;
      }
    }
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const aScore =
      (a.captured ? PIECE_VALUES[a.captured] * 10 - PIECE_VALUES[a.piece] : 0) +
      (a.promotion ? 800 : 0) +
      (a.san.includes('+') ? 40 : 0);
    const bScore =
      (b.captured ? PIECE_VALUES[b.captured] * 10 - PIECE_VALUES[b.piece] : 0) +
      (b.promotion ? 800 : 0) +
      (b.san.includes('+') ? 40 : 0);
    return bScore - aScore;
  });
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  isMaximizingWhite: boolean,
): number {
  if (depth === 0 || chess.isGameOver()) {
    const evalScore = evaluateBoard(chess);
    // Prefer faster checkmates
    if (evalScore > 90000) return evalScore + depth;
    if (evalScore < -90000) return evalScore - depth;
    return evalScore;
  }

  const moves = orderMoves(chess.moves({ verbose: true }));

  if (isMaximizingWhite) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = minimax(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = minimax(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function selectBotMove(fen: string, difficulty: BotDifficulty): Move | null {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const isMaximizingWhite = chess.turn() === 'w';

  if (difficulty === 'easy') {
    // Beginner-friendly: 1-ply eval with wide noise and broader candidate pool
    const scored = moves.map((move) => {
      chess.move(move);
      const score = evaluateBoard(chess) + (Math.random() * 520 - 260);
      chess.undo();
      return { move, score };
    });
    scored.sort((a, b) => (isMaximizingWhite ? b.score - a.score : a.score - b.score));
    const widePool = Math.min(10, scored.length);
    const narrowPool = Math.min(5, scored.length);
    const pool = Math.random() < 0.35 ? widePool : narrowPool;
    return scored[Math.floor(Math.random() * pool)].move;
  }

  if (difficulty === 'medium') {
    // Intermediate: 1-ply eval with moderate noise and occasional suboptimal choice
    const scored = moves.map((move) => {
      chess.move(move);
      const score = evaluateBoard(chess) + (Math.random() * 220 - 110);
      chess.undo();
      return { move, score };
    });
    scored.sort((a, b) => (isMaximizingWhite ? b.score - a.score : a.score - b.score));
    const pool = Math.min(4, scored.length);
    const idx = Math.random() < 0.7 ? Math.floor(Math.random() * pool) : 0;
    return scored[idx].move;
  }

  const depth = difficulty === 'hard' ? 2 : 3;
  const noiseRange = difficulty === 'hard' ? 40 : 0;

  let bestMove = moves[0];
  let bestScore = isMaximizingWhite ? -Infinity : Infinity;

  for (const move of moves) {
    chess.move(move);
    const rawScore = minimax(chess, depth - 1, -Infinity, Infinity, !isMaximizingWhite);
    chess.undo();
    const score =
      noiseRange > 0 && Math.abs(rawScore) < 50000
        ? rawScore + (Math.random() * noiseRange - noiseRange / 2)
        : rawScore;

    if (isMaximizingWhite) {
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    } else {
      if (score < bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }
  }

  return bestMove;
}

interface FallbackCandidate {
  uci: string;
  san: string;
  probability: number;
  wdl: { win: number; draw: number; loss: number };
  winProbability: number;
}

interface FallbackAnalysisResult {
  bestMove: Move;
  wdl: { win: number; draw: number; loss: number };
  winProbability: number;
  candidates: FallbackCandidate[];
}

function cpToWdl(cpFromSideToMove: number): { win: number; draw: number; loss: number } {
  const clamped = Math.max(-1500, Math.min(1500, cpFromSideToMove));
  const rawWin = 1 / (1 + Math.exp(-clamped / 180));
  const rawLoss = 1 - rawWin;
  const draw = 0.28 * Math.exp(-(clamped * clamped) / (320 * 320));
  const remain = 1 - draw;
  const win = Math.max(0, Math.min(1, rawWin * remain));
  const loss = Math.max(0, Math.min(1, rawLoss * remain));
  return { win, draw, loss };
}

export function analyzePositionFallback(fen: string, topK = 5): FallbackAnalysisResult | null {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const isWhiteTurn = chess.turn() === 'w';
  const depth = moves.length > 35 ? 1 : 2;

  const evaluated = moves.map((move) => {
    chess.move(move);
    const whiteEval = minimax(chess, depth, -Infinity, Infinity, !isWhiteTurn);
    chess.undo();
    const cpForMover = isWhiteTurn ? whiteEval : -whiteEval;
    const wdl = cpToWdl(cpForMover);
    return {
      move,
      cpForMover,
      wdl,
      winProbability: wdl.win + wdl.draw * 0.5,
    };
  });

  evaluated.sort((a, b) => b.cpForMover - a.cpForMover);
  const top = evaluated.slice(0, Math.max(1, topK));

  const bestCp = top[0].cpForMover;
  const expWeights = top.map((item) => Math.exp(Math.max(-10, (item.cpForMover - bestCp) / 90)));
  const weightSum = expWeights.reduce((acc, w) => acc + w, 0) || 1;

  const candidates: FallbackCandidate[] = top.map((item, idx) => ({
    uci: `${item.move.from}${item.move.to}${item.move.promotion ?? ''}`,
    san: item.move.san,
    probability: expWeights[idx] / weightSum,
    wdl: item.wdl,
    winProbability: item.winProbability,
  }));

  return {
    bestMove: top[0].move,
    wdl: top[0].wdl,
    winProbability: top[0].winProbability,
    candidates,
  };
}
