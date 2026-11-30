import { Chess, Color, PieceSymbol } from 'chess.js';

export type CapturablePiece = Exclude<PieceSymbol, 'k'>;

export interface CapturedGroup {
  type: CapturablePiece;
  count: number;
}

export interface CapturedSummary {
  capturedByWhite: CapturedGroup[];
  capturedByBlack: CapturedGroup[];
  whiteAdvantage: number;
}

const PIECE_WORTH: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const STARTING_COUNTS: Record<CapturablePiece, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const ORDER: CapturablePiece[] = ['q', 'r', 'b', 'n', 'p'];

export function computeCapturedSummary(fen: string): CapturedSummary {
  const chess = new Chess(fen);
  const board = chess.board();
  const onBoard: Record<Color, Record<PieceSymbol, number>> = {
    w: { k: 0, q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { k: 0, q: 0, r: 0, b: 0, n: 0, p: 0 },
  };

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (sq) onBoard[sq.color][sq.type] += 1;
    }
  }

  const capturedByWhite: CapturedGroup[] = [];
  const capturedByBlack: CapturedGroup[] = [];
  let whiteMat = 0;
  let blackMat = 0;

  for (const type of ORDER) {
    whiteMat += onBoard.w[type] * PIECE_WORTH[type];
    blackMat += onBoard.b[type] * PIECE_WORTH[type];

    const missingBlack = Math.max(0, STARTING_COUNTS[type] - onBoard.b[type]);
    if (missingBlack > 0) {
      capturedByWhite.push({ type, count: missingBlack });
    }

    const missingWhite = Math.max(0, STARTING_COUNTS[type] - onBoard.w[type]);
    if (missingWhite > 0) {
      capturedByBlack.push({ type, count: missingWhite });
    }
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whiteMat - blackMat,
  };
}
