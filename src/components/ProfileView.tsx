import React, { useEffect, useState } from 'react';
import { Check, Copy, LogIn, LogOut, Save } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PlayerStatsSummary } from '../types/localGames';

interface ProfileViewProps {
  guestName: string;
  onSaveGuestName: (nextName: string) => string;
  localBotStats: PlayerStatsSummary;
  onlineStats: PlayerStatsSummary;
  totalStats: PlayerStatsSummary;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  guestName,
  onSaveGuestName,
  localBotStats,
  onlineStats,
  totalStats,
}) => {
  const {
    user,
    profile,
    signingIn,
    authError,
    signInWithGoogle,
    signOutUser,
    updateDisplayName,
    clearAuthError,
  } = useAuth();

  const currentName = user && profile ? profile.displayName : guestName;
  const [nameInput, setNameInput] = useState(currentName);
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    setNameInput(currentName);
  }, [currentName]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (trimmed.length < 1) {
      setNameFeedback({ type: 'err', text: 'Lütfen en az 1 karakterlik bir görünen ad girin.' });
      return;
    }
    if (trimmed.length > 60) {
      setNameFeedback({ type: 'err', text: 'Görünen ad en fazla 60 karakter olabilir.' });
      return;
    }

    setNameFeedback(null);
    if (user && profile) {
      setSavingName(true);
      try {
        const saved = await updateDisplayName(trimmed);
        setNameInput(saved);
        setNameFeedback({ type: 'ok', text: 'Görünen adınız güncellendi.' });
      } catch (err) {
        setNameFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Görünen ad güncellenemedi.',
        });
      } finally {
        setSavingName(false);
      }
    } else {
      const saved = onSaveGuestName(trimmed);
      setNameInput(saved);
      setNameFeedback({ type: 'ok', text: 'Yerel görünen adınız kaydedildi.' });
    }
  };

  const handleCopyCode = () => {
    if (!profile?.friendCode || !navigator.clipboard) return;
    navigator.clipboard.writeText(profile.friendCode).then(() => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
      <div>
        <h1 className="font-display text-xl sm:text-2xl short-landscape:text-lg font-bold tracking-tight text-gray-100">
          Profilim
        </h1>
        <p className="text-xs text-gray-400 mt-0.5">
          Görünen adın, arkadaş kodun, hesap bağlantın ve maç istatistiklerin.
        </p>
      </div>

      {/* Account Header Card */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[#1C2129] border border-white/10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {user && profile?.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={currentName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[#262C36] border border-white/10 flex items-center justify-center text-lg font-bold text-amber-300 shrink-0">
                {currentName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-base font-semibold text-gray-100 truncate">{currentName}</p>
              <p className={`text-xs mt-0.5 ${user ? 'text-emerald-400' : 'text-gray-400'}`}>
                {user ? 'Google hesabı bağlı · Çevrimiçi' : 'Misafir modu (yalnızca bu cihaz)'}
              </p>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-gray-200 bg-[#12151A] hover:bg-[#262C36] border border-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Çıkış Yap</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{signingIn ? 'Giriş Yapılıyor...' : 'Google ile Giriş Yap'}</span>
            </button>
          )}
        </div>

        {authError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex items-center justify-between gap-2">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-red-300 hover:text-white shrink-0 cursor-pointer"
            >
              Kapat
            </button>
          </div>
        )}

        {/* Editable Display Name */}
        <form onSubmit={handleSaveName} className="pt-4 border-t border-white/8 space-y-2.5">
          <label htmlFor="profile-display-name" className="block text-xs font-medium text-gray-400">
            Görünen Ad
          </label>
          <div className="flex flex-col min-[380px]:flex-row gap-2">
            <input
              id="profile-display-name"
              type="text"
              maxLength={60}
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                setNameFeedback(null);
              }}
              placeholder="Adınızı yazın"
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-lg bg-[#12151A] border border-white/10 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
            />
            <button
              type="submit"
              disabled={savingName || nameInput.trim().length < 1}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingName ? 'Kaydediliyor...' : 'Kaydet'}</span>
            </button>
          </div>
          {nameFeedback && (
            <p
              className={`text-xs ${
                nameFeedback.type === 'ok' ? 'text-emerald-400' : 'text-red-300'
              }`}
            >
              {nameFeedback.text}
            </p>
          )}
        </form>

        {/* Friend Code Card */}
        {user && profile ? (
          <div className="pt-4 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-gray-400">Arkadaş Kodun</p>
              <p className="font-mono-tabular text-lg sm:text-xl font-bold tracking-widest text-amber-300 mt-0.5">
                {profile.friendCode}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-gray-200 bg-[#12151A] hover:bg-[#262C36] border border-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedCode ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copiedCode ? 'Kopyalandı' : 'Kodu Kopyala'}</span>
            </button>
          </div>
        ) : (
          <p className="pt-3 border-t border-white/8 text-xs text-gray-400">
            Arkadaş kodu edinmek ve online maç istatistiklerini hesabında saklamak için Google ile
            giriş yapabilirsin.
          </p>
        )}
      </section>

      {/* Statistics Card */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[#1C2129] border border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-semibold text-gray-100">Maç İstatistikleri</h2>
          <span className="text-xs text-gray-400">Bilgisayar + Online</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3.5 rounded-xl bg-[#12151A] border border-white/8">
            <p className="text-xs text-gray-400">Toplam Maç</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-gray-100">
              {totalStats.played}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#12151A] border border-white/8">
            <p className="text-xs text-emerald-300/90">Galibiyet</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-400">
              {totalStats.wins}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#12151A] border border-white/8">
            <p className="text-xs text-gray-300">Beraberlik</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-gray-200">
              {totalStats.draws}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#12151A] border border-white/8">
            <p className="text-xs text-rose-300/90">Mağlubiyet</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-rose-300">
              {totalStats.losses}
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-white/8 space-y-1.5 text-xs font-mono-tabular text-gray-400">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span>Bilgisayar Maçları (Bu cihaz)</span>
            <span className="text-gray-200">
              {localBotStats.played} maç · {localBotStats.wins}G · {localBotStats.draws}B ·{' '}
              {localBotStats.losses}M
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span>Online Maçlar</span>
            <span className="text-gray-200">
              {user
                ? `${onlineStats.played} maç · ${onlineStats.wins}G · ${onlineStats.draws}B · ${onlineStats.losses}M`
                : 'Giriş yapınca görünür'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
