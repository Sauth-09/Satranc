import React, { createContext, useContext, useState, useMemo } from 'react';
import { Chess, Color, Move, PieceSymbol, Square } from 'chess.js';
import { ChessPiece } from './ChessPiece';

export type BoardTheme =
  | 'walnut'
  | 'green'
  | 'slate'
  | 'ebony'
  | 'marble'
  | 'ocean'
  | 'mahogany'
  | 'plum';

export interface BoardThemePalette {
  label: string;
  light: string;
  dark: string;
  coordLight: string;
  coordDark: string;
  frame: string;
  border: string;
}

export const BOARD_THEMES: Record<BoardTheme, BoardThemePalette> = {
  walnut: {
    label: 'Ceviz',
    light: '#F0D9B5',
    dark: '#B58863',
    coordLight: '#7C5A3B',
    coordDark: '#F5E7CE',
    frame: '#2B2118',
    border: '#4A3728',
  },
  green: {
    label: 'Turnuva',
    light: '#EEEED2',
    dark: '#769656',
    coordLight: '#4F6936',
    coordDark: '#F4F4DF',
    frame: '#1D271B',
    border: '#32442E',
  },
  slate: {
    label: 'Kayrak',
    light: '#DCE1E8',
    dark: '#6F8095',
    coordLight: '#3E4C5E',
    coordDark: '#EEF2F6',
    frame: '#1B212A',
    border: '#303B4B',
  },
  ebony: {
    label: 'Abanoz',
    light: '#C5CAD2',
    dark: '#4F5764',
    coordLight: '#353B45',
    coordDark: '#E6E9EE',
    frame: '#171A20',
    border: '#2D323D',
  },
  marble: {
    label: 'Mermer',
    light: '#F4F1EA',
    dark: '#938C82',
    coordLight: '#5C564E',
    coordDark: '#F7F5EF',
    frame: '#23211E',
    border: '#423E38',
  },
  ocean: {
    label: 'Okyanus',
    light: '#DEEBF4',
    dark: '#4F7A9E',
    coordLight: '#2E5270',
    coordDark: '#F0F6FA',
    frame: '#142230',
    border: '#274059',
  },
  mahogany: {
    label: 'Maun',
    light: '#F3DFC8',
    dark: '#8C3F35',
    coordLight: '#61251E',
    coordDark: '#F9ECE0',
    frame: '#291412',
    border: '#4D2723',
  },
  plum: {
    label: 'Mürdüm',
    light: '#EAE4F0',
    dark: '#75608A',
    coordLight: '#4B3B5C',
    coordDark: '#F4F0F8',
    frame: '#201929',
    border: '#3C2E4C',
  },
};

export const BOARD_THEME_OPTIONS: { value: BoardTheme; label: string; palette: BoardThemePalette }[] =
  (
    [
      'walnut',
      'green',
      'slate',
      'ebony',
      'marble',
      'ocean',
      'mahogany',
      'plum',
    ] as BoardTheme[]
  ).map((value) => ({
    value,
    label: BOARD_THEMES[value].label,
    palette: BOARD_THEMES[value],
  })).map((item) => item);

const BoardThemeContext = createContext<BoardTheme>('walnut');

export const BoardThemeProvider: React.FC<{ value: BoardTheme; children: React.ReactNode }> = ({
  value,
  children,
}) => <BoardThemeContext.Provider value={value}>{children}</BoardThemeContext.Provider>;

export function useBoardTheme(): BoardTheme {
  return useContext(BoardThemeContext);
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const PIECE_NAMES_TR: Record<PieceSymbol, string> = {
  p: 'Piyon',
  n: 'At',
  b: 'Fil',
  r: 'Kale',
  q: 'Vezir',
  k: 'Şah',
};

interface PromotionPending {
  from: Square;
  to: Square;
  color: Color;
}

interface ChessBoardProps {
  fen: string;
  flipped: boolean;
  interactive: boolean;
  playerColorLimit: Color | null;
  lastMove: { from: Square; to: Square } | null;
  hintMove: { from: Square; to: Square } | null;
  theme: BoardTheme;
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
  showLastMove?: boolean;
  autoQueen?: boolean;
  attached?: boolean;
  onMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
}

export const ChessBoard = React.memo<ChessBoardProps>(({
  fen,
  flipped,
  interactive,
  playerColorLimit,
  lastMove,
  hintMove,
  theme,
  showCoordinates = true,
  showLegalMoves = true,
  showLastMove = true,
  autoQueen = false,
  attached = false,
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [draggedFrom, setDraggedFrom] = useState<Square | null>(null);
  const [promotionPending, setPromotionPending] = useState<PromotionPending | null>(null);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const board = useMemo(() => chess.board(), [chess]);
  const turn = chess.turn();
  const inCheck = chess.inCheck();

  const kingInCheckSquare = useMemo<Square | null>(() => {
    if (!inCheck) return null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = board[r][c];
        if (sq && sq.type === 'k' && sq.color === turn) {
          return sq.square;
        }
      }
    }
    return null;
  }, [board, inCheck, turn]);

  const legalMovesForSelected = useMemo<Move[]>(() => {
    const activeFrom = draggedFrom ?? selectedSquare;
    if (!activeFrom || !interactive) return [];
    return chess.moves({ square: activeFrom, verbose: true });
  }, [chess, draggedFrom, interactive, selectedSquare]);

  const legalTargets = useMemo(() => {
    const map = new Map<Square, Move[]>();
    for (const move of legalMovesForSelected) {
      const existing = map.get(move.to) ?? [];
      existing.push(move);
      map.set(move.to, existing);
    }
    return map;
  }, [legalMovesForSelected]);

  const canControlSquare = (square: Square): boolean => {
    if (!interactive) return false;
    const piece = chess.get(square);
    if (!piece) return false;
    if (piece.color !== turn) return false;
    if (playerColorLimit && piece.color !== playerColorLimit) return false;
    return true;
  };

  const attemptMove = (from: Square, to: Square) => {
    const moves = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (moves.length === 0) return false;

    const isPromo = moves.some((m) => Boolean(m.promotion));
    if (isPromo) {
      if (autoQueen) {
        const moved = onMove(from, to, 'q');
        if (moved) {
          setSelectedSquare(null);
          setDraggedFrom(null);
        }
        return moved;
      }
      const piece = chess.get(from);
      if (piece) {
        setPromotionPending({ from, to, color: piece.color });
        setSelectedSquare(null);
        setDraggedFrom(null);
        return true;
      }
    }

    const moved = onMove(from, to);
    if (moved) {
      setSelectedSquare(null);
      setDraggedFrom(null);
    }
    return moved;
  };

  const handleSquareClick = (square: Square) => {
    if (!interactive || promotionPending) return;

    if (selectedSquare && selectedSquare !== square) {
      if (legalTargets.has(square)) {
        attemptMove(selectedSquare, square);
        return;
      }
    }

    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    if (canControlSquare(square)) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleDragStart = (e: React.DragEvent, square: Square) => {
    if (!canControlSquare(square) || promotionPending) {
      e.preventDefault();
      return;
    }
    setDraggedFrom(square);
    setSelectedSquare(square);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', square);
  };

  const handleDrop = (e: React.DragEvent, targetSquare: Square) => {
    e.preventDefault();
    const fromSquare = (draggedFrom || e.dataTransfer.getData('text/plain')) as Square;
    setDraggedFrom(null);
    if (!fromSquare || fromSquare === targetSquare || !interactive) return;
    attemptMove(fromSquare, targetSquare);
  };

  const handlePromotionChoice = (piece: PieceSymbol) => {
    if (!promotionPending) return;
    onMove(promotionPending.from, promotionPending.to, piece);
    setPromotionPending(null);
  };

  const palette = BOARD_THEMES[theme] ?? BOARD_THEMES.walnut;
  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;

  return (
    <div
      style={{ backgroundColor: palette.frame, borderColor: palette.border }}
      className={`relative w-full aspect-square p-1.5 sm:p-2.5 border select-none touch-manipulation ${
        attached
          ? 'rounded-none short-landscape:rounded-xl short-landscape:max-w-[600px] short-landscape:shadow-2xl'
          : 'max-w-[600px] rounded-xl shadow-2xl'
      }`}
    >
      <div
        className="grid grid-cols-8 grid-rows-8 w-full h-full rounded-md overflow-hidden ring-1 ring-black/40"
        role="grid"
        aria-label="Satranç Tahtası"
      >
        {displayRanks.map((rank, rowVisualIdx) =>
          displayFiles.map((file, colVisualIdx) => {
            const square = `${file}${rank}` as Square;
            const boardRow = 8 - Number(rank);
            const boardCol = FILES.indexOf(file);
            const piece = board[boardRow][boardCol];
            const isLight = (boardRow + boardCol) % 2 === 0;

            const isSelected = selectedSquare === square;
            const isLastMove = showLastMove && (lastMove?.from === square || lastMove?.to === square);
            const isHint = hintMove?.from === square || hintMove?.to === square;
            const isKingCheck = kingInCheckSquare === square;
            const isLegalTarget = showLegalMoves && legalTargets.has(square);
            const isCaptureTarget =
              isLegalTarget && Boolean(piece || legalTargets.get(square)?.some((m) => m.isCapture()));

            const showRankLabel = showCoordinates && colVisualIdx === 0;
            const showFileLabel = showCoordinates && rowVisualIdx === 7;
            const labelColor = isLight ? palette.coordLight : palette.coordDark;

            return (
              <button
                key={square}
                type="button"
                onClick={() => handleSquareClick(square)}
                onDragOver={(e) => {
                  if (interactive) e.preventDefault();
                }}
                onDrop={(e) => handleDrop(e, square)}
                style={{ backgroundColor: isLight ? palette.light : palette.dark }}
                aria-label={`${square}${
                  piece
                    ? ` ${piece.color === 'w' ? 'Beyaz' : 'Siyah'} ${PIECE_NAMES_TR[piece.type]}`
                    : ''
                }`}
                className="relative flex items-center justify-center w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:z-10 cursor-pointer"
              >
                {isLastMove && (
                  <span className="absolute inset-0 bg-amber-400/35 pointer-events-none" />
                )}

                {isSelected && (
                  <span className="absolute inset-0 bg-amber-500/45 pointer-events-none" />
                )}

                {isHint && (
                  <span className="absolute inset-0 ring-3 ring-inset ring-sky-400 bg-sky-400/20 pointer-events-none z-10" />
                )}

                {isKingCheck && (
                  <span
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(239,68,68,0.85) 0%, rgba(220,38,38,0.45) 55%, rgba(185,28,28,0) 80%)',
                    }}
                  />
                )}

                {showRankLabel && (
                  <span
                    style={{ color: labelColor }}
                    className="absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-mono-tabular font-semibold leading-none pointer-events-none"
                  >
                    {rank}
                  </span>
                )}
                {showFileLabel && (
                  <span
                    style={{ color: labelColor }}
                    className="absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-mono-tabular font-semibold leading-none pointer-events-none"
                  >
                    {file}
                  </span>
                )}

                {isLegalTarget && !isCaptureTarget && (
                  <span className="w-[28%] h-[28%] rounded-full bg-black/25 pointer-events-none z-10 transition-transform duration-150" />
                )}

                {isLegalTarget && isCaptureTarget && (
                  <span className="absolute inset-[6%] rounded-full border-[5px] border-black/25 pointer-events-none z-10" />
                )}

                {piece && (
                  <div
                    draggable={canControlSquare(square)}
                    onDragStart={(e) => handleDragStart(e, square)}
                    className={`w-[86%] h-[86%] z-20 transition-transform duration-150 ${
                      isSelected ? 'scale-105' : ''
                    } ${canControlSquare(square) ? 'cursor-grab active:cursor-grabbing' : ''}`}
                  >
                    <ChessPiece type={piece.type} color={piece.color} />
                  </div>
                )}
              </button>
            );
          }),
        )}
      </div>

      {promotionPending && (
        <div
          className={`absolute inset-0 z-30 bg-black/65 backdrop-blur-[2px] flex items-center justify-center ${
            attached ? 'rounded-none short-landscape:rounded-xl' : 'rounded-xl'
          }`}
        >
          <div className="bg-[#1C2129] border border-white/15 rounded-xl p-5 shadow-2xl text-center">
            <p className="text-sm font-semibold text-gray-100 mb-3">Terfi Taşı Seçin</p>
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((promoPiece) => (
                <button
                  key={promoPiece}
                  type="button"
                  onClick={() => handlePromotionChoice(promoPiece)}
                  className="w-14 h-14 p-2 rounded-lg bg-[#262C36] hover:bg-amber-500/20 border border-white/10 hover:border-amber-400 transition-colors cursor-pointer"
                  aria-label={`${PIECE_NAMES_TR[promoPiece]} olarak terfi et`}
                  title={PIECE_NAMES_TR[promoPiece]}
                >
                  <ChessPiece type={promoPiece} color={promotionPending.color} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPromotionPending(null)}
              className="mt-3 text-xs text-gray-400 hover:text-gray-200 underline cursor-pointer"
            >
              İptal
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

ChessBoard.displayName = 'ChessBoard';
