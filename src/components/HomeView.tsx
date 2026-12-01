import React, { useState } from 'react';
import {
  ChevronRight,
  Gamepad2,
  Plus,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  User,
  Users,
} from 'lucide-react';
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
  onOpenSettings: () => void;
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
  onOpenSettings,
  onOpenShare,
}) => {
  const myTurnCount = activeGames.filter((g) => g.isMyTurn).length;
  const [reloadingApp, setReloadingApp] = useState(false);
  const [reloadNotice, setReloadNotice] = useState<string | null>(null);

  const handleReloadApp = async () => {
    if (reloadingApp) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setReloadNotice('Güncelleme için internet bağlantısı gerekir.');
      window.setTimeout(() => setReloadNotice(null), 3000);
      return;
    }

    setReloadingApp(true);
    setReloadNotice(null);

    try {
      // Unregister active/waiting service workers so stale precache cannot block fresh bundles.
      // Auth state lives in IndexedDB / localStorage and remains untouched.
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
        await Promise.all(
          regs.map(async (reg) => {
            try {
              await reg.update();
              if (reg.waiting) {
                reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              }
              await reg.unregister();
            } catch {
              // ignore individual SW cleanup errors
            }
          }),
        );
      }

      if ('caches' in window) {
        const keys = await window.caches.keys().catch(() => []);
        await Promise.all(
          keys
            .filter((key) => !key.startsWith('maia3-model-'))
            .map((key) => window.caches.delete(key).catch(() => false)),
        );
      }

      const targetUrl = new URL(window.location.href);
      targetUrl.searchParams.delete('_r');
      targetUrl.searchParams.delete('oda');
      targetUrl.searchParams.delete('autostart');
      await fetch(targetUrl.toString(), { cache: 'reload' }).catch(() => {});
      targetUrl.searchParams.set('_r', String(Date.now()));
      window.location.replace(targetUrl.toString());
    } catch {
      window.location.reload();
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4 sm:space-y-5 short-landscape:space-y-3">
      {/* Primary Hero Action (Single Yeni Oyun Entry Point, clean & concise) */}
      <section className="rounded-2xl bg-[#1C2129] border border-white/8 p-4 sm:p-6 short-landscape:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-medium text-amber-300/90 truncate">
            Hoş geldin, {displayName}
          </p>
          <h1 className="font-display text-xl sm:text-2xl short-landscape:text-lg font-bold tracking-tight text-gray-100">
            Yeni Bir Satranç Maçı Başlat
          </h1>
        </div>

        <button
          type="button"
          onClick={onNewGame}
          className="min-h-[44px] sm:min-h-[46px] px-5 sm:px-6 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
          <span>Yeni Oyun</span>
        </button>
      </section>

      {/* Uniform 2x2 / Vertical Hub Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenGames}
          className="text-left p-4 short-landscape:p-3.5 rounded-xl bg-[#1C2129] hover:bg-[#232933] border border-white/8 transition-colors flex items-center justify-between gap-3 min-h-[76px] sm:min-h-[84px] short-landscape:min-h-[68px] cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#12151A] border border-white/8 flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-semibold text-gray-100">Oyunlarım</p>
              <p className="text-xs font-mono-tabular text-gray-400 mt-0.5 truncate">
                {activeGames.length > 0
                  ? `${activeGames.length} aktif maç`
                  : 'Aktif maç yok'}
                {myTurnCount > 0 ? ` · ${myTurnCount} sıra sende` : ''}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenFriends}
          className="text-left p-4 short-landscape:p-3.5 rounded-xl bg-[#1C2129] hover:bg-[#232933] border border-white/8 transition-colors flex items-center justify-between gap-3 min-h-[76px] sm:min-h-[84px] short-landscape:min-h-[68px] cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#12151A] border border-white/8 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-semibold text-gray-100">Arkadaşlar</p>
              <p className="text-xs text-gray-400 mt-0.5 truncate">
                {pendingNotificationsCount > 0
                  ? `${pendingNotificationsCount} yeni bildirim`
                  : isSignedIn
                    ? `${friendsCount} arkadaş · ${onlineFriendsCount} çevrimiçi`
                    : 'Kodla ekle ve davet et'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          className="text-left p-4 short-landscape:p-3.5 rounded-xl bg-[#1C2129] hover:bg-[#232933] border border-white/8 transition-colors flex items-center justify-between gap-3 min-h-[76px] sm:min-h-[84px] short-landscape:min-h-[68px] cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#12151A] border border-white/8 flex items-center justify-center shrink-0">
              <User className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-semibold text-gray-100">Profilim</p>
              <p className="text-xs font-mono-tabular text-gray-400 mt-0.5 truncate">
                {totalStats.played} maç · {totalStats.wins} galibiyet
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="text-left p-4 short-landscape:p-3.5 rounded-xl bg-[#1C2129] hover:bg-[#232933] border border-white/8 transition-colors flex items-center justify-between gap-3 min-h-[76px] sm:min-h-[84px] short-landscape:min-h-[68px] cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#12151A] border border-white/8 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-semibold text-gray-100">Ayarlar</p>
              <p className="text-xs text-gray-400 mt-0.5 truncate">
                Tahta, ses, kurallar ve notasyon
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
        </button>
      </section>

      {/* Compact Share & App Update Actions */}
      <div className="pt-1 flex flex-col items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onOpenShare}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1C2129] hover:bg-[#262C36] border border-white/8 text-xs font-medium text-gray-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Paylaş</span>
          </button>

          <button
            type="button"
            onClick={() => void handleReloadApp()}
            disabled={reloadingApp}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1C2129] hover:bg-[#262C36] border border-white/8 text-xs font-medium text-gray-100 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-amber-400 shrink-0 ${reloadingApp ? 'animate-spin' : ''}`}
            />
            <span>{reloadingApp ? 'Yenileniyor...' : 'Uygulamayı Yenile'}</span>
          </button>
        </div>

        {reloadNotice && (
          <p className="text-[11px] text-amber-300/90 text-center">{reloadNotice}</p>
        )}
      </div>
    </div>
  );
};
