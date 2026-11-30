import React, { useState } from 'react';
import { X } from 'lucide-react';
import { MaiaElo } from '../engine/maiaEngine';
import { BoardTheme } from './ChessBoard';

export type GameMode = 'bot' | 'local';
export type ColorPreference = 'w' | 'b' | 'random';
export type TimeControlOption = 'untimed' | '180+2' | '300+0' | '600+0';

export interface GameConfig {
  mode: GameMode;
  maiaElo: MaiaElo;
  playerColor: ColorPreference;
  timeControl: TimeControlOption;
  boardTheme: BoardTheme;
}

interface NewGameModalProps {
  open: boolean;
  currentConfig: GameConfig;
  onClose: () => void;
  onStart: (config: GameConfig) => void;
}

const MAIA_ELO_OPTIONS: { value: MaiaElo; label: string; hint: string }[] = [
  { value: 1100, label: '1100', hint: 'Başlangıç' },
  { value: 1500, label: '1500', hint: 'Orta' },
  { value: 1900, label: '1900', hint: 'İleri' },
  { value: 2200, label: '2200', hint: 'Usta' },
];

export const NewGameModal: React.FC<NewGameModalProps> = ({
  open,
  currentConfig,
  onClose,
  onStart,
}) => {
  const [mode, setMode] = useState<GameMode>(currentConfig.mode);
  const [maiaElo, setMaiaElo] = useState<MaiaElo>(currentConfig.maiaElo);
  const [playerColor, setPlayerColor] = useState<ColorPreference>(currentConfig.playerColor);
  const [timeControl, setTimeControl] = useState<TimeControlOption>(currentConfig.timeControl);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>(currentConfig.boardTheme);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart({ mode, maiaElo, playerColor, timeControl, boardTheme });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-game-title"
        className="w-full max-w-md bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 id="new-game-title" className="font-display text-xl font-semibold text-gray-100">
            Yeni Maç
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-100 hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-2">Oyun Modu</label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/5">
              <button
                type="button"
                onClick={() => setMode('bot')}
                className={`min-h-[44px] py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'bot'
                    ? 'bg-[#262C36] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Maia-3 Yapay Zekâ
              </button>
              <button
                type="button"
                onClick={() => setMode('local')}
                className={`min-h-[44px] py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'local'
                    ? 'bg-[#262C36] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                2 Kişi (Aynı Ekran)
              </button>
            </div>
          </div>

          {mode === 'bot' && (
            <>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-gray-400">Maia Seviyesi (Elo)</label>
                  <span className="text-xs text-gray-500">İnsan benzeri hamleler</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/5">
                  {MAIA_ELO_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMaiaElo(opt.value)}
                      className={`min-h-[48px] py-1.5 px-2 rounded-md transition-colors flex flex-col items-center justify-center cursor-pointer ${
                        maiaElo === opt.value
                          ? 'bg-[#262C36] text-white shadow-sm'
                          : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      <span className="text-sm font-mono-tabular font-semibold">{opt.label}</span>
                      <span className="text-[11px] text-gray-400">{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-2">Tarafın</label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/5">
                  {(
                    [
                      { value: 'w', label: 'Beyaz' },
                      { value: 'random', label: 'Rastgele' },
                      { value: 'b', label: 'Siyah' },
                    ] as { value: ColorPreference; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setPlayerColor(item.value)}
                      className={`min-h-[44px] py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        playerColor === item.value
                          ? 'bg-[#262C36] text-white shadow-sm'
                          : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-2">Süre Kontrolü</label>
            <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/5">
              {(
                [
                  { value: 'untimed', label: 'Süresiz' },
                  { value: '180+2', label: '3+2' },
                  { value: '300+0', label: '5+0' },
                  { value: '600+0', label: '10+0' },
                ] as { value: TimeControlOption; label: string }[]
              ).map((tc) => (
                <button
                  key={tc.value}
                  type="button"
                  onClick={() => setTimeControl(tc.value)}
                  className={`min-h-[44px] py-2 px-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    timeControl === tc.value
                      ? 'bg-[#262C36] text-white shadow-sm'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {tc.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-2">Tahta Görünümü</label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/5">
              {(
                [
                  { value: 'walnut', label: 'Ceviz' },
                  { value: 'green', label: 'Turnuva' },
                  { value: 'slate', label: 'Kayrak' },
                ] as { value: BoardTheme; label: string }[]
              ).map((th) => (
                <button
                  key={th.value}
                  type="button"
                  onClick={() => setBoardTheme(th.value)}
                  className={`min-h-[44px] py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    boardTheme === th.value
                      ? 'bg-[#262C36] text-white shadow-sm'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-gray-300 hover:text-white rounded-lg hover:bg-white/5 transition-colors whitespace-nowrap cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Oyunu Başlat
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
