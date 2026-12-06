import { BoardTheme } from '../components/ChessBoard';
import { PieceSet } from '../components/ChessPiece';

export interface AppSettings {
  maiaElo: number;
  temperature: number;
  botDelayMs: number;
  boardTheme: BoardTheme;
  pieceSet: PieceSet;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  showLastMove: boolean;
  autoQueen: boolean;
  autoFlipLocal: boolean;
  soundMove: boolean;
  soundAlerts: boolean;
  showWinChanceInHeader: boolean;
  notificationsEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  maiaElo: 1500,
  temperature: 0.15,
  botDelayMs: 350,
  boardTheme: 'walnut',
  pieceSet: 'classic',
  showCoordinates: true,
  showLegalMoves: true,
  showLastMove: true,
  autoQueen: false,
  autoFlipLocal: false,
  soundMove: true,
  soundAlerts: true,
  showWinChanceInHeader: false,
  notificationsEnabled: true,
};

const STORAGE_KEY = 'satranc_settings_v1';

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors in restricted contexts
  }
}
