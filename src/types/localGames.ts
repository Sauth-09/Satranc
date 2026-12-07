import { Color, PieceSymbol, Square } from 'chess.js';
import { TimeControlOption } from '../components/NewGameModal';

export interface MoveRecord {
  san: string;
  uci: string;
  from: Square;
  to: Square;
  fenAfter: string;
  color: Color;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  playedAt?: number;
}

export interface LocalGameResult {
  winner: Color | 'draw';
  title: string;
  reason: string;
}

export interface LocalGameSlot {
  id: string;
  mode: 'bot' | 'local';
  humanColor: Color;
  maiaElo: number;
  timeControl: TimeControlOption;
  fen: string;
  moves: MoveRecord[];
  whiteTimeMs: number;
  blackTimeMs: number;
  status: 'PLAYING' | 'GAME_OVER';
  result: LocalGameResult | null;
  countedInStats?: boolean;
  countedInGlobalStats?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PlayerStatsSummary {
  played: number;
  wins: number;
  draws: number;
  losses: number;
}
