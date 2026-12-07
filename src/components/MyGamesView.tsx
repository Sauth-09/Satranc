import React, { useMemo, useState } from 'react';
import { Color } from 'chess.js';
import { EyeOff, Gamepad2, Home, Mail, Swords, Trash2, Trophy } from 'lucide-react';
import { acceptGameInvite, declineGameInvite } from '../services/onlineService';
import { LocalGameSlot } from '../types/localGames';
import { GameInviteDoc, OnlineGameDoc, PublicProfile } from '../types/online';
import { getDifficultyLabel } from '../utils/difficulty';
import { UnifiedGameCardItem } from '../utils/localGamesStorage';
import { MiniBoard } from './MiniBoard';
import { TimeControlOption } from './NewGameModal';

type GamesTab = 'active' | 'finished' | 'invites';

const TIME_LABELS: Record<string, string> = {
  untimed: 'Süresiz',
  '180+2': '3+2',
  '300+0': '5+0',
  '600+0': '10+0',
};

interface MyGamesViewProps {
  activeGames: UnifiedGameCardItem[];
  finishedLocalGames: LocalGameSlot[];
  finishedOnlineGames: OnlineGameDoc[];
  incomingInvites: GameInviteDoc[];
  profile: PublicProfile | null;
  currentUid: string | null;
  isSignedIn: boolean;
  onGoHome: () => void;
  onResumeGame: (item: UnifiedGameCardItem) => void;
  onReviewLocalGame: (slot: LocalGameSlot) => void;
  onReviewOnlineGame: (game: OnlineGameDoc) => void;
  onDeleteLocalGame: (gameId: string) => void;
  onCancelOnlineRoom: (gameId: string) => void;
  onClaimOnlineTimeout: (gameId: string, loserColor: Color) => void;
  onCloseAbandonedOnlineGame: (gameId: string) => void;
  onDismissOnlineGame: (gameId: string, updatedAtMs: number) => void;
  onJoinedOnlineGame: (gameId: string, timeControl: TimeControlOption) => void;
  onSignIn: () => void;
}

export const MyGamesView: React.FC<MyGamesViewProps> = ({
  activeGames,
  finishedLocalGames,
  finishedOnlineGames,
  incomingInvites,
  profile,
  currentUid,
  isSignedIn,
  onGoHome,
  onResumeGame,
  onReviewLocalGame,
  onReviewOnlineGame,
  onDeleteLocalGame,
  onCancelOnlineRoom,
  onClaimOnlineTimeout,
  onCloseAbandonedOnlineGame,
  onDismissOnlineGame,
  onJoinedOnlineGame,
  onSignIn,
}) => {
  const [activeTab, setActiveTab] = useState<GamesTab>('active');
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [activeNotice, setActiveNotice] = useState<string | null>(null);

  const myTurnCount = useMemo(
    () => activeGames.filter((g) => g.isMyTurn).length,
    [activeGames],
  );

  const finishedGames = useMemo(() => {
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
    return list;
  }, [currentUid, finishedLocalGames, finishedOnlineGames]);

  const tabs: { id: GamesTab; label: string; count: number; highlight?: boolean }[] = [
    { id: 'active', label: 'Aktif', count: activeGames.length },
    { id: 'finished', label: 'Biten', count: finishedGames.length },
    {
      id: 'invites',
      label: 'Davet',
      count: incomingInvites.length,
      highlight: incomingInvites.length > 0,
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
      {/* Header Row */}
      <div>
        <h1 className="font-display text-xl sm:text-2xl short-landscape:text-lg font-bold tracking-tight text-gray-100">
          Oyunlarım
        </h1>
        <p className="text-xs font-mono-tabular text-gray-400 mt-0.5">
          {activeGames.length} devam eden maç
          {myTurnCount > 0 ? ` · ${myTurnCount} maçta sıra sende` : ''}
          {incomingInvites.length > 0 ? ` · ${incomingInvites.length} davet` : ''}
        </p>
      </div>

      {/* 3 Tabs: Aktif, Biten, Davet */}
      <div
        role="tablist"
        aria-label="Oyun sekmeleri"
        className="grid grid-cols-3 gap-1 sm:gap-1.5 p-1 rounded-xl bg-[#1C2129] border border-white/8"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setActiveTab(tab.id);
                setInviteError(null);
              }}
              className={`min-h-[42px] px-2 sm:px-3 py-1.5 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                selected
                  ? 'bg-[#262C36] text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`text-[11px] font-mono-tabular ${
                    tab.highlight
                      ? 'text-amber-300 font-semibold'
                      : selected
                        ? 'text-gray-300'
                        : 'text-gray-500'
                  }`}
                >
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Aktif */}
      {activeTab === 'active' && (
        <div className="space-y-3">
          {activeNotice && (
            <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/25 flex items-center justify-between gap-2 text-xs text-amber-200">
              <span>{activeNotice}</span>
              <button
                type="button"
                onClick={() => setActiveNotice(null)}
                className="text-amber-300 hover:text-white shrink-0 cursor-pointer"
              >
                Kapat
              </button>
            </div>
          )}

          {activeGames.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#1C2129] border border-white/8 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#12151A] border border-white/8 flex items-center justify-center mx-auto">
                <Gamepad2 className="w-6 h-6 text-gray-400" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-gray-100">
                  Henüz devam eden bir maçınız yok
                </p>
                <p className="text-xs text-gray-400">
                  Ana sayfadan yeni bir oyun başlatarak bilgisayara karşı veya arkadaşlarınızla
                  aynı anda birden fazla maç oynayabilirsiniz.
                </p>
              </div>
              <button
                type="button"
                onClick={onGoHome}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Ana Sayfaya Git</span>
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeGames.map((item) => {
                  const canCancelOnline =
                    item.source === 'online' &&
                    item.onlineGame?.status === 'waiting' &&
                    item.onlineGame.hostUid === currentUid;
                  const canCloseOnline =
                    item.source === 'online' &&
                    item.onlineGame?.status === 'playing' &&
                    Boolean(item.canCloseNeutrally);
                  const canHideOnline =
                    item.source === 'online' &&
                    item.onlineGame?.status === 'playing' &&
                    !item.canCloseNeutrally &&
                    !item.canClaimTimeoutWin;

                  return (
                    <div
                      key={item.key}
                      className={`p-3.5 sm:p-4 rounded-xl bg-[#1C2129] border flex items-center gap-3.5 ${
                        item.isMyTurn || item.canClaimTimeoutWin
                          ? 'border-amber-400/35'
                          : 'border-white/8'
                      }`}
                    >
                      <MiniBoard
                        fen={item.fen}
                        flipped={item.flipped}
                        className="w-18 h-18 sm:w-22 sm:h-22"
                      />

                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
                        <div className="min-w-0 space-y-0.5 sm:space-y-1">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                item.canClaimTimeoutWin
                                  ? 'bg-emerald-400'
                                  : item.isMyTurn
                                    ? 'bg-amber-400'
                                    : item.isWaitingOpponent
                                      ? 'bg-sky-400'
                                      : 'bg-gray-500'
                              }`}
                              aria-hidden="true"
                            />
                            <span
                              className={
                                item.canClaimTimeoutWin
                                  ? 'font-semibold text-emerald-300'
                                  : item.isMyTurn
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
                          {item.canClaimTimeoutWin && item.onlineGame && item.timedOutSide ? (
                            <button
                              type="button"
                              onClick={() =>
                                onClaimOnlineTimeout(item.onlineGame!.id, item.timedOutSide!)
                              }
                              className="min-h-[40px] sm:min-h-[42px] px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[#12151A] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              Sonucu Al
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onResumeGame(item)}
                              className="min-h-[40px] sm:min-h-[42px] px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              Devam Et
                            </button>
                          )}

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
                              title="Bekleyen odayı iptal et"
                              className="min-w-[40px] min-h-[40px] sm:min-w-[42px] sm:min-h-[42px] flex items-center justify-center rounded-lg text-gray-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}

                          {canCloseOnline && item.onlineGame && (
                            <button
                              type="button"
                              onClick={() => {
                                onCloseAbandonedOnlineGame(item.onlineGame!.id);
                                setActiveNotice(
                                  'Yarım kalan maç puan/istatistik kaybı olmadan kapatıldı.',
                                );
                              }}
                              aria-label="Yarım kalan maçı kapat"
                              title="Yarım kalan maçı kapat"
                              className="min-w-[40px] min-h-[40px] sm:min-w-[42px] sm:min-h-[42px] flex items-center justify-center rounded-lg text-gray-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}

                          {canHideOnline && item.onlineGame && (
                            <button
                              type="button"
                              onClick={() => {
                                onDismissOnlineGame(item.onlineGame!.id, item.updatedAtMs);
                                setActiveNotice(
                                  'Maç aktif listeden gizlendi. Rakip hamle yaparsa yeniden görünür.',
                                );
                              }}
                              aria-label="Aktif listeden gizle"
                              title="Aktif listeden gizle"
                              className="min-w-[40px] min-h-[40px] sm:min-w-[42px] sm:min-h-[42px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-200 hover:bg-white/8 transition-colors cursor-pointer"
                            >
                              <EyeOff className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {activeGames.some((g) => g.source === 'online') && (
                <p className="text-[11px] text-gray-400 leading-relaxed px-1">
                  Yarım kalan online maçlar 7 gün hareketsizlikten sonra otomatik kapanır; 24 saat
                  yanıt gelmeyen veya henüz hamle yapılmamış maçları doğrudan kapatabilirsiniz.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab 2: Biten */}
      {activeTab === 'finished' && (
        <>
          {finishedGames.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#1C2129] border border-white/8 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#12151A] border border-white/8 flex items-center justify-center mx-auto">
                <Trophy className="w-6 h-6 text-gray-400" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-gray-100">
                  Henüz tamamlanan bir maçınız yok
                </p>
                <p className="text-xs text-gray-400">
                  Bitirdiğiniz bilgisayar, aynı ekran ve online maçlar burada listelenir.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {finishedGames.map((item) => (
                <div
                  key={item.key}
                  className="p-3 rounded-xl bg-[#1C2129] border border-white/8 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MiniBoard fen={item.fen} flipped={item.flipped} className="w-14 h-14" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-100 truncate">{item.title}</p>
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
          )}
        </>
      )}

      {/* Tab 3: Davet */}
      {activeTab === 'invites' && (
        <div className="space-y-3">
          {inviteError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-2 text-xs text-red-200">
              <span>{inviteError}</span>
              <button
                type="button"
                onClick={() => setInviteError(null)}
                className="text-red-300 hover:text-white shrink-0 cursor-pointer"
              >
                Kapat
              </button>
            </div>
          )}

          {!isSignedIn || !profile ? (
            <div className="p-6 sm:p-8 rounded-2xl bg-[#1C2129] border border-white/8 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#12151A] border border-white/8 flex items-center justify-center mx-auto">
                <Mail className="w-6 h-6 text-gray-400" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-gray-100">
                  Maç davetleri için oturum açın
                </p>
                <p className="text-xs text-gray-400">
                  Arkadaşlarınızdan gelen online maç davetlerini görmek ve kabul etmek için takma
                  adla misafir olabilir veya hesabınıza giriş yapabilirsiniz.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer"
              >
                Giriş Yap / Başla
              </button>
            </div>
          ) : incomingInvites.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#1C2129] border border-white/8 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#12151A] border border-white/8 flex items-center justify-center mx-auto">
                <Swords className="w-6 h-6 text-gray-400" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-gray-100">
                  Bekleyen maç davetiniz yok
                </p>
                <p className="text-xs text-gray-400">
                  Arkadaşlarınız size online maç daveti gönderdiğinde 24 saat boyunca burada
                  listelenir.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {incomingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="p-4 rounded-xl bg-[#1C2129] border border-amber-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-amber-400/15 text-amber-300 flex items-center justify-center shrink-0">
                      <Swords className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-100 truncate">{inv.fromName}</p>
                      <p className="text-xs text-gray-400">
                        Online Maç · {TIME_LABELS[inv.timeControl] ?? inv.timeControl}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyInviteId === inv.id}
                      onClick={async () => {
                        setBusyInviteId(inv.id);
                        setInviteError(null);
                        try {
                          const gameId = await acceptGameInvite(inv, profile);
                          onJoinedOnlineGame(gameId, inv.timeControl);
                        } catch (err) {
                          setInviteError(
                            err instanceof Error ? err.message : 'Maça katılınamadı.',
                          );
                        } finally {
                          setBusyInviteId(null);
                        }
                      }}
                      className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                    >
                      Kabul Et
                    </button>
                    <button
                      type="button"
                      disabled={busyInviteId === inv.id}
                      onClick={async () => {
                        setBusyInviteId(inv.id);
                        setInviteError(null);
                        await declineGameInvite(inv.id).catch(() => {});
                        setBusyInviteId(null);
                      }}
                      className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-gray-300 hover:text-white bg-white/5 hover:bg-white/10 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                    >
                      Reddet
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
