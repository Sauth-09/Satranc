import React from 'react';
import { ChevronRight, Gamepad2, Plus, Share2, SlidersHorizontal, User, Users } from 'lucide-react';
import { PlayerStatsSummary } from '../types/localGames';
import { UnifiedGameCardItem } from '../utils/localGamesStorage';
import { MiniBoard } from './MiniBoard';

interface HomeViewProps {
  displayName: string;
  isSignedIn: boolean;
  activeGames: UnifiedGameCardItem[];
  friendsCount: number;
  onlineFriendsCount: number;
  pendingNotificationsCount: number;
  totalStats: PlayerStatsSummary;
  onNewGame: () => void;
  onOpenGames: () => void;
  onOpenFriends: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onOpenShare: () => void;
  onResumeGame: (item: UnifiedGameCardItem) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  displayName,
  isSignedIn,
  activeGames,
  friendsCount,
  onlineFriendsCount,
  pendingNotificationsCount,
  totalStats,
  onNewGame,
  onOpenGames,
  onOpenFriends,
  onOpenProfile,
  onOpenSettings,
  onOpenShare,
  onResumeGame,
}) => {
  const myTurnCount = activeGames.filter((g) => g.isMyTurn).length;
  const previewGames = activeGames.slice(0, 3);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Primary Hero Action */}
      <section className="rounded-2xl bg-[#1C2129] border border-white/10 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-medium text-amber-300/90">
            Hoş geldin, {displayName}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-gray-100">
            Yeni Bir Satranç Maçı Başlat
          </h1>
          <p className="text-sm text-gray-400 leading-relaxed max-w-lg">
            Bilgisayara karşı pratik yap, arkadaşınla online oyna veya aynı ekranda iki kişilik
            maç aç. İstediğin kadar oyunu yarıda bırakıp sonra devam edebilirsin.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewGame}
          className="min-h-[50px] px-6 py-3 inline-flex items-center justify-center gap-2 text-sm sm:text-base font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Yeni Oyun</span>
        </button>
      </section>

      {/* Hub Navigation Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={onOpenGames}
          className="text-left p-4 rounded-xl bg-[#1C2129] hover:bg-[#232933] border border-white/8 transition-colors flex items-center justify-between gap-3 min-h-[84px] cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#12151A] border border-white/8 flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-100">Oyunlarım</p>
              <p className="text-xs font-mono-tabular text-gray-400 mt-0.5 truncate">
                {activeGames.length > 0
                  ? `${activeGames.length} aktif maç`
                  : 'Aktif maç yok'}
              </p>
              {myTurnCount > 0 && (
                <p className="text-xs font-medium text-amber-300 mt-1">
                  {myTurnCount} maçta sıra sende
                </p>
              )}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenFriends}
          className="text-left p-4 rounded-xl bg-[#1C2129] hover:bg-[#232933] border border-white/8 transition-colors flex items-center justify-between gap-3 min-h-[84px] cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#12151A] border border-white/8 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-100">Arkadaşlar</p>
              <p className="text-xs text-gray-400 mt-0.5 truncate">
                {isSignedIn
                  ? `${friendsCount} arkadaş · ${onlineFriendsCount} çevrimiçi`
                  : 'Kodla ekle ve davet et'}
              </p>
              {pendingNotificationsCount > 0 && (
                <p className="text-xs font-medium text-amber-300 mt-1">
                  {pendingNotificationsCount} yeni bildirim
                </p>
              )}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          className="text-left p-4 rounded-xl bg-[#1C2129] hover:bg-[#232933] border border-white/8 transition-colors flex items-center justify-between gap-3 min-h-[84px] cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#12151A] border border-white/8 flex items-center justify-center shrink-0">
              <User className="w-5 h-5 text-sky-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-100">Profilim</p>
              <p className="text-xs font-mono-tabular text-gray-400 mt-0.5 truncate">
                {totalStats.played} maç · {totalStats.wins} galibiyet
              </p>
              <p className="text-xs text-gray-500 mt-1 truncate">
                {isSignedIn ? 'Google hesabı bağlı' : 'Misafir hesabı'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
        </button>
      </section>

      {/* Active Games Preview */}
      {previewGames.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-200">
              Devam Eden Maçların
            </h2>
            <button
              type="button"
              onClick={onOpenGames}
              className="text-xs font-medium text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
            >
              Tümünü Gör ({activeGames.length})
            </button>
          </div>

          <div className="space-y-2.5">
            {previewGames.map((item) => (
              <div
                key={item.key}
                className={`p-3 rounded-xl bg-[#1C2129] border flex items-center gap-3.5 ${
                  item.isMyTurn ? 'border-amber-400/35' : 'border-white/8'
                }`}
              >
                <MiniBoard fen={item.fen} flipped={item.flipped} className="w-18 h-18 sm:w-20 sm:h-20" />

                <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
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
                    <p className="text-sm font-semibold text-gray-100 truncate">{item.title}</p>
                    <p className="text-xs text-gray-400 truncate">{item.subtitle}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onResumeGame(item)}
                    className="self-start sm:self-auto min-h-[40px] sm:min-h-[42px] px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Devam Et
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Subtle Secondary Utilities */}
      <div className="pt-1 flex items-center justify-center gap-3 text-xs">
        <button
          type="button"
          onClick={onOpenSettings}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1C2129] hover:bg-[#262C36] border border-white/8 text-gray-300 transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Ayarlar &amp; Kurallar</span>
        </button>
        <button
          type="button"
          onClick={onOpenShare}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1C2129] hover:bg-[#262C36] border border-white/8 text-amber-300 transition-colors cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Paylaş</span>
        </button>
      </div>
    </div>
  );
};
