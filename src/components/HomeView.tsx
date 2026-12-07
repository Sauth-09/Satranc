import React, { useCallback, useState } from 'react';
import {
  Anchor,
  BarChart3,
  ChevronRight,
  ExternalLink,
  Gamepad2,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  User,
  Users,
  X,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { saveAdminGlobalStats } from '../services/onlineService';
import { AppStatsDoc } from '../types/online';
import { PlayerStatsSummary } from '../types/localGames';
import { UnifiedGameCardItem } from '../utils/localGamesStorage';
import { isCapacitorNativeApp } from '../utils/notifications';

interface HomeViewProps {
  displayName: string | null;
  isSignedIn: boolean;
  canEditGlobalStats?: boolean;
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
  canEditGlobalStats = false,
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
  const [otherGamesOpen, setOtherGamesOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [editingStats, setEditingStats] = useState(false);
  const [savingStats, setSavingStats] = useState(false);
  const [statsDraft, setStatsDraft] = useState({
    registeredUsers: '0',
    guestUsers: '0',
    onlineUsers: '0',
    totalGames: '0',
  });
  const [globalStats, setGlobalStats] = useState<{
    registeredUsers: number;
    guestUsers: number;
    onlineUsers: number;
    totalGames: number;
  } | null>(null);

  const fetchGlobalStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const snap = await getDoc(doc(db, 'appStats', 'global'));
      if (!snap.exists()) {
        setGlobalStats({
          registeredUsers: 0,
          guestUsers: 0,
          onlineUsers: 0,
          totalGames: 0,
        });
        return;
      }
      const data = snap.data() as Partial<AppStatsDoc>;
      setGlobalStats({
        registeredUsers: Math.max(0, Number(data.registeredUsers ?? 0)),
        guestUsers: Math.max(0, Number(data.guestUsers ?? 0)),
        onlineUsers: Math.max(0, Number(data.onlineUsers ?? 0)),
        totalGames: Math.max(0, Number(data.totalGames ?? 0)),
      });
    } catch {
      setStatsError('İstatistikler şu anda yüklenemedi.');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const handleOpenStats = () => {
    setStatsOpen(true);
    setEditingStats(false);
    void fetchGlobalStats();
  };

  const handleStartEditStats = () => {
    const base = globalStats ?? {
      registeredUsers: 0,
      guestUsers: 0,
      onlineUsers: 0,
      totalGames: 0,
    };
    setStatsDraft({
      registeredUsers: String(base.registeredUsers),
      guestUsers: String(base.guestUsers),
      onlineUsers: String(base.onlineUsers),
      totalGames: String(base.totalGames),
    });
    setEditingStats(true);
    setStatsError(null);
  };

  const handleSaveAdminStats = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditGlobalStats || savingStats) return;
    const nextValues = {
      registeredUsers: Math.max(0, Math.trunc(Number(statsDraft.registeredUsers) || 0)),
      guestUsers: Math.max(0, Math.trunc(Number(statsDraft.guestUsers) || 0)),
      onlineUsers: Math.max(0, Math.trunc(Number(statsDraft.onlineUsers) || 0)),
      totalGames: Math.max(0, Math.trunc(Number(statsDraft.totalGames) || 0)),
    };
    setSavingStats(true);
    setStatsError(null);
    try {
      await saveAdminGlobalStats(nextValues);
      setGlobalStats(nextValues);
      setEditingStats(false);
    } catch {
      setStatsError('Sayılar kaydedilemedi.');
    } finally {
      setSavingStats(false);
    }
  };

  const formatCount = (value: number | undefined): string => {
    if (globalStats === null || value === undefined) return '—';
    return new Intl.NumberFormat('tr-TR').format(value);
  };

  const totalPlayersCount = globalStats
    ? globalStats.registeredUsers + globalStats.guestUsers
    : undefined;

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
            {displayName ? `Hoş geldin, ${displayName}` : 'Hoş geldin'}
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

      {/* Compact Bottom Utility Actions */}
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

          {!isCapacitorNativeApp() && (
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
          )}

          <button
            type="button"
            onClick={() => setOtherGamesOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1C2129] hover:bg-[#262C36] border border-white/8 text-xs font-medium text-gray-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Diğer Oyunlar</span>
          </button>

          <button
            type="button"
            onClick={handleOpenStats}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1C2129] hover:bg-[#262C36] border border-white/8 text-xs font-medium text-gray-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <BarChart3 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>İstatistikler</span>
          </button>
        </div>

        {reloadNotice && (
          <p className="text-[11px] text-amber-300/90 text-center">{reloadNotice}</p>
        )}
      </div>

      {/* On-Demand Statistics Modal */}
      {statsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setStatsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="stats-modal-title"
            className="w-full max-w-md bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <BarChart3 className="w-4 h-4 text-amber-400 shrink-0" />
                <h2
                  id="stats-modal-title"
                  className="font-display text-lg font-semibold text-gray-100 truncate"
                >
                  İstatistikler
                </h2>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {canEditGlobalStats && !editingStats && (
                  <button
                    type="button"
                    onClick={handleStartEditStats}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-amber-300 hover:bg-white/5 transition-colors cursor-pointer"
                    aria-label="Sayıları düzenle"
                    title="Sayıları düzenle"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void fetchGlobalStats()}
                  disabled={statsLoading || savingStats}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-amber-300 hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
                  aria-label="Yenile"
                  title="Yenile"
                >
                  <RefreshCw className={`w-4 h-4 ${statsLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setStatsOpen(false)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-100 hover:bg-white/5 transition-colors cursor-pointer"
                  aria-label="Kapat"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-3 overflow-y-auto">
              {statsError ? (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3">
                  <p className="text-xs text-red-200">{statsError}</p>
                  <button
                    type="button"
                    onClick={() => void fetchGlobalStats()}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-gray-100 whitespace-nowrap cursor-pointer"
                  >
                    Tekrar Dene
                  </button>
                </div>
              ) : editingStats && canEditGlobalStats ? (
                <form onSubmit={(e) => void handleSaveAdminStats(e)} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-xs text-gray-400">Kayıtlı Üye</span>
                      <input
                        type="number"
                        min={0}
                        value={statsDraft.registeredUsers}
                        onChange={(e) =>
                          setStatsDraft((prev) => ({ ...prev, registeredUsers: e.target.value }))
                        }
                        className="w-full min-h-[40px] px-3 rounded-lg bg-[#12151A] border border-white/12 text-sm font-mono-tabular text-gray-100 focus:outline-none focus:border-amber-400"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs text-gray-400">Misafir</span>
                      <input
                        type="number"
                        min={0}
                        value={statsDraft.guestUsers}
                        onChange={(e) =>
                          setStatsDraft((prev) => ({ ...prev, guestUsers: e.target.value }))
                        }
                        className="w-full min-h-[40px] px-3 rounded-lg bg-[#12151A] border border-white/12 text-sm font-mono-tabular text-gray-100 focus:outline-none focus:border-amber-400"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs text-gray-400">Çevrim İçi</span>
                      <input
                        type="number"
                        min={0}
                        value={statsDraft.onlineUsers}
                        onChange={(e) =>
                          setStatsDraft((prev) => ({ ...prev, onlineUsers: e.target.value }))
                        }
                        className="w-full min-h-[40px] px-3 rounded-lg bg-[#12151A] border border-white/12 text-sm font-mono-tabular text-gray-100 focus:outline-none focus:border-amber-400"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs text-gray-400">Yapılan Maç</span>
                      <input
                        type="number"
                        min={0}
                        value={statsDraft.totalGames}
                        onChange={(e) =>
                          setStatsDraft((prev) => ({ ...prev, totalGames: e.target.value }))
                        }
                        className="w-full min-h-[40px] px-3 rounded-lg bg-[#12151A] border border-white/12 text-sm font-mono-tabular text-gray-100 focus:outline-none focus:border-amber-400"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingStats(false)}
                      className="min-h-[40px] px-3.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-gray-300 cursor-pointer"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="submit"
                      disabled={savingStats}
                      className="min-h-[40px] px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-semibold text-[#12151A] disabled:opacity-60 cursor-pointer"
                    >
                      {savingStats ? 'Kaydediliyor...' : 'Kaydet'}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span>Genel Durum</span>
                    <span className="font-mono-tabular">
                      Toplam {formatCount(totalPlayersCount)} oyuncu
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[#12151A] border border-white/8 px-3.5 py-3">
                      <p className="text-xs text-gray-400 truncate">Kayıtlı Üye</p>
                      <p className="text-xl font-mono-tabular font-semibold text-gray-100 mt-1">
                        {statsLoading && globalStats === null
                          ? '...'
                          : formatCount(globalStats?.registeredUsers)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#12151A] border border-white/8 px-3.5 py-3">
                      <p className="text-xs text-gray-400 truncate">Misafir</p>
                      <p className="text-xl font-mono-tabular font-semibold text-gray-100 mt-1">
                        {statsLoading && globalStats === null
                          ? '...'
                          : formatCount(globalStats?.guestUsers)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#12151A] border border-white/8 px-3.5 py-3">
                      <p className="text-xs text-gray-400 truncate">Çevrim İçi</p>
                      <p className="text-xl font-mono-tabular font-semibold text-emerald-300 mt-1">
                        {statsLoading && globalStats === null
                          ? '...'
                          : formatCount(globalStats?.onlineUsers)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#12151A] border border-white/8 px-3.5 py-3">
                      <p className="text-xs text-gray-400 truncate">Yapılan Maç</p>
                      <p className="text-xl font-mono-tabular font-semibold text-amber-300 mt-1">
                        {statsLoading && globalStats === null
                          ? '...'
                          : formatCount(globalStats?.totalGames)}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Other Games Modal */}
      {otherGamesOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setOtherGamesOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="other-games-modal-title"
            className="w-full max-w-md bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 shrink-0">
              <h2
                id="other-games-modal-title"
                className="font-display text-lg font-semibold text-gray-100"
              >
                Diğer Oyunlar
              </h2>
              <button
                type="button"
                onClick={() => setOtherGamesOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-100 hover:bg-white/5 transition-colors cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-3.5 overflow-y-auto">
              <div className="p-4 rounded-xl bg-[#12151A] border border-white/8 space-y-3.5">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-lg bg-[#1C2129] border border-white/8 flex items-center justify-center shrink-0">
                    <Layers className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base font-semibold text-gray-100">UNO</h3>
                    <p className="text-xs text-gray-400 leading-relaxed">
                      Online çok oyunculu kart oyunu. Satranç&apos;ta kullandığınız aynı hesap
                      bilgilerinizi burada da kullanabilirsiniz.
                    </p>
                  </div>
                </div>

                <a
                  href="https://sauth-09.github.io/UNO/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] w-full px-4 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors"
                >
                  <span>UNO&apos;yu Aç</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              <div className="p-4 rounded-xl bg-[#12151A] border border-white/8 space-y-3.5">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-lg bg-[#1C2129] border border-white/8 flex items-center justify-center shrink-0">
                    <Anchor className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base font-semibold text-gray-100">Amiral Battı</h3>
                    <p className="text-xs text-gray-400 leading-relaxed">
                      Klasik deniz savaşı oyunu. Filolarını yerleştir, rakibinin gemilerini tahmin
                      edip batır.
                    </p>
                  </div>
                </div>

                <a
                  href="https://sauth-09.github.io/Amiral-Batti/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] w-full px-4 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors"
                >
                  <span>Amiral Battı&apos;yı Aç</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
