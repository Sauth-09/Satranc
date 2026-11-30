import React, { useMemo } from 'react';
import { Chess, Color, PieceSymbol } from 'chess.js';
import { ChessPiece } from './ChessPiece';

interface MiniBoardProps {
  fen: string;
  flipped?: boolean;
  className?: string;
}

interface MiniSquarePiece {
  type: PieceSymbol;
  color: Color;
}

const RANKS = [0, 1, 2, 3, 4, 5, 6, 7];
const FILES = [0, 1, 2, 3, 4, 5, 6, 7];

export const MiniBoard: React.FC<MiniBoardProps> = ({
  fen,
  flipped = false,
  className = 'w-20 h-20',
}) => {
  const board = useMemo(() => {
    try {
      return new Chess(fen).board();
    } catch {
      return new Chess().board();
    }
  }, [fen]);

  const rowIndices = flipped ? [...RANKS].reverse() : RANKS;
  const colIndices = flipped ? [...FILES].reverse() : FILES;

  return (
    <div
      aria-hidden="true"
      className={`grid grid-cols-8 grid-rows-8 aspect-square rounded-lg overflow-hidden border border-[#4A3728] bg-[#2B2118] select-none pointer-events-none shrink-0 ${className}`}
    >
      {rowIndices.map((r) =>
        colIndices.map((c) => {
          const isLight = (r + c) % 2 === 0;
          const piece = board[r]?.[c] as MiniSquarePiece | null;
          return (
            <div
              key={`${r}-${c}`}
              className="flex items-center justify-center"
              style={{ backgroundColor: isLight ? '#F0D9B5' : '#B58863' }}
            >
              {piece && (
                <ChessPiece
                  type={piece.type}
                  color={piece.color}
                  className="w-[88%] h-[88%]"
                />
              )}
            </div>
          );
        }),
      )}
    </div>
  );
};
