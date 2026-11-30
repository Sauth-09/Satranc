import React, { useMemo, useState } from 'react';
import { Gamepad2, Plus, Trash2 } from 'lucide-react';
import { LocalGameSlot } from '../types/localGames';
import { OnlineGameDoc } from '../types/online';
import { getDifficultyLabel } from '../utils/difficulty';
import { UnifiedGameCardItem } from '../utils/localGamesStorage';
import { MiniBoard } from './MiniBoard';

type GamesFilter = 'all' | 'myturn' | 'bot' | 'online';

interface MyGamesViewProps {
  activeGames: UnifiedGameCardItem[];
  finishedLocalGames: LocalGameSlot[];
  finishedOnlineGames: OnlineGameDoc[];
  currentUid: string | null;
  isSignedIn: boolean;
  onNewGame: () => void;
  onResumeGame: (item: UnifiedGameCardItem) => void;
  onReviewLocalGame: (slot: LocalGameSlot) => void;
  onReviewOnlineGame: (game: OnlineGameDoc) => void;
  onDeleteLocalGame: (gameId: string) => void;
  onCancelOnlineRoom: (gameId: string) => void;
  onSignIn: () => void;
}

const FILTER_OPTIONS: { id: GamesFilter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'myturn', label: 'Sıra Sende' },
  { id: 'bot', label: 'Bilgisayar' },
  { id: 'online', label: 'Online' },
];

export const MyGamesView: React.FC<MyGamesViewProps> = ({
  activeGames,
  finishedLocalGames,
  finishedOnlineGames,
  currentUid,
  isSignedIn,
  onNewGame,
  onResumeGame,
  onReviewLocalGame,
  onReviewOnlineGame,
  onDeleteLocalGame,
  onCancelOnlineRoom,
  onSignIn,
}) => {
  const [filter, setFilter] = useState<GamesFilter>('all');

  const filteredActive = useMemo(() => {
    if (filter === 'all') return activeGames;
    if (filter === 'myturn') return activeGames.filter((g) => g.isMyTurn);
    if (filter === 'bot') return activeGames.filter((g) => g.mode !== 'online');
    return activeGames.filter((g) => g.mode === 'online');
  }, [activeGames, filter]);

  const myTurnCount = useMemo(
    () => activeGames.filter((g) => g.isMyTurn).length,
    [activeGames],
  );

  const recentFinished = useMemo(() => {
    type FinishedSummary = {
      key: string;
      title: string;
      subtitle: string;
      fen: string;
      flipped: boolean;
      updatedAtMs: number;
      localSlot?: LocalGameSlot;
      onlineGame?: OnlineGameDoc;
    };

    const list: FinishedSummary[] = [];

    for (const slot of finishedLocalGames) {
      const diff = getDifficultyLabel(slot.maiaElo);
      const outcome = slot.result ? `${slot.result.title} · ${slot.result.reason}` : 'Tamamlandı';
      list.push({
        key: `loc:${slot.id}`,
        title: slot.mode === 'bot' ? `Bilgisayar · ${diff}` : 'Aynı Ekran',
        subtitle: `${outcome} · ${slot.moves.length} hamle`,
        fen: slot.fen,
        flipped: slot.mode === 'bot' && slot.humanColor === 'b',
        updatedAtMs: slot.updatedAt || slot.createdAt || 0,
        localSlot: slot,
      });
    }

    for (const game of finishedOnlineGames) {
      if (!game.winner) continue;
      const amWhite = Boolean(currentUid && game.whiteUid === currentUid);
      const opponentName = amWhite
        ? game.blackName || 'Rakip'
        : game.whiteName || 'Rakip';
      const didWin =
        (amWhite && game.winner === 'w') || (!amWhite && game.winner === 'b');
      const outcomeText =
        game.winner === 'draw' ? 'Berabere' : didWin ? 'Kazandın' : 'Kaybettin';

      list.push({
        key: `onl:${game.id}`,
        title: opponentName,
        subtitle: `${outcomeText}${game.endReason ? ` · ${game.endReason}` : ''}`,
        fen: game.fen,
        flipped: !amWhite,
        updatedAtMs: game.updatedAt?.toMillis() ?? game.createdAt?.toMillis() ?? 0,
        onlineGame: game,
      });
    }

    list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return list.slice(0, 6);
  }, [currentUid, finishedLocalGames, finishedOnlineGames]);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-gray-100">Oyunlarım</h1>
          <p className="text-xs font-mono-tabular text-gray-400 mt-0.5">
            {activeGames.length} devam eden maç
            {myTurnCount > 0 ? ` · ${myTurnCount} maçta sıra sende` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onNewGame}
          className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Oyun</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#1C2129] border border-white/8">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id)}
            className={`min-h-[40px] px-2 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              filter === opt.id
                ? 'bg-[#262C36] text-white shadow-sm'
                : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Online Sign-In Prompt inside Online Filter if Signed Out */}
      {filter === 'online' && !isSignedIn && (
        <div className="p-4 rounded-xl bg-[#1C2129] border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-gray-300">
            Online maçlarınızı görmek için Google hesabınızla giriş yapın.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Google ile Giriş Yap
          </button>
        </div>
      )}

      {/* Active Games List */}
      {filteredActive.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#1C2129] border border-white/8 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-[#12151A] border border-white/8 flex items-center justify-center mx-auto">
            <Gamepad2 className="w-6 h-6 text-gray-400" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-gray-100">
              {filter === 'all'
                ? 'Henüz devam eden bir maçınız yok'
                : 'Bu filtrede aktif maç bulunamadı'}
            </p>
            <p className="text-xs text-gray-400">
              Yeni bir oyun başlatarak bilgisayara karşı veya arkadaşlarınızla aynı anda birden fazla
              maç oynayabilirsiniz.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewGame}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Oyun Başlat</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredActive.map((item) => {
            const canCancelOnline =
              item.source === 'online' &&
              item.onlineGame?.status === 'waiting' &&
              item.onlineGame.hostUid === currentUid;

            return (
              <div
                key={item.key}
                className={`p-3.5 sm:p-4 rounded-xl bg-[#1C2129] border flex items-center gap-3.5 ${
                  item.isMyTurn ? 'border-amber-400/35' : 'border-white/8'
                }`}
              >
                <MiniBoard
                  fen={item.fen}
                  flipped={item.flipped}
                  className="w-20 h-20 sm:w-24 sm:h-24"
                />

                <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="min-w-0 space-y-0.5 sm:space-y-1">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          item.isMyTurn
                            ? 'bg-amber-400'
                            : item.isWaitingOpponent
                              ? 'bg-sky-400'
                              : 'bg-gray-500'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={
                          item.isMyTurn
                            ? 'font-semibold text-amber-300'
                            : 'font-medium text-gray-300'
                        }
                      >
                        {item.statusLabel}
                      </span>
                    </div>

                    <p className="text-sm sm:text-base font-semibold text-gray-100 truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-gray-400 truncate">{item.subtitle}</p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onResumeGame(item)}
                      className="min-h-[40px] sm:min-h-[42px] px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Devam Et
                    </button>

                    {item.source === 'local' && item.localSlot && (
                      <button
                        type="button"
                        onClick={() => onDeleteLocalGame(item.localSlot!.id)}
                        aria-label={`${item.title} oyununu sil`}
                        className="min-w-[40px] min-h-[40px] sm:min-w-[42px] sm:min-h-[42px] flex items-center justify-center rounded-lg text-gray-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}

                    {canCancelOnline && item.onlineGame && (
                      <button
                        type="button"
                        onClick={() => onCancelOnlineRoom(item.onlineGame!.id)}
                        aria-label="Bekleyen odayı iptal et"
                        className="min-w-[40px] min-h-[40px] sm:min-w-[42px] sm:min-h-[42px] flex items-center justify-center rounded-lg text-gray-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Finished Games */}
      {recentFinished.length > 0 && (
        <section className="space-y-3 pt-2">
          <h2 className="text-xs font-semibold text-gray-400">Son Tamamlanan Maçlar</h2>
          <div className="space-y-2">
            {recentFinished.map((item) => (
              <div
                key={item.key}
                className="p-3 rounded-xl bg-[#171B22] border border-white/6 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MiniBoard fen={item.fen} flipped={item.flipped} className="w-14 h-14" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-200 truncate">{item.title}</p>
                    <p className="text-xs text-gray-400 truncate">{item.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (item.localSlot) onReviewLocalGame(item.localSlot);
                      else if (item.onlineGame) onReviewOnlineGame(item.onlineGame);
                    }}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-gray-200 bg-[#262C36] hover:bg-[#303845] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    İncele
                  </button>
                  {item.localSlot && (
                    <button
                      type="button"
                      onClick={() => onDeleteLocalGame(item.localSlot!.id)}
                      aria-label="Tamamlanan oyunu listeden sil"
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-gray-500 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
