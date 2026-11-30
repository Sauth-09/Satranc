import React from 'react';
import { ChevronRight, Gamepad2, Plus, Share2, User, Users } from 'lucide-react';
import { PlayerStatsSummary } from '../types/localGames';
import { UnifiedGameCardItem } from '../utils/localGamesStorage';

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
  onOpenShare: () => void;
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
  onOpenShare,
}) => {
  const myTurnCount = activeGames.filter((g) => g.isMyTurn).length;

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

      {/* Subtle Secondary Utilities */}
      <div className="pt-1 flex items-center justify-center gap-3 text-xs">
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
