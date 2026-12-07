import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { sanitizeDisplayName } from '../services/onlineService';
import { PlayerStatsSummary } from '../types/localGames';
import { isAndroidWebViewEnvironment } from '../utils/notifications';
import { AuthPanel } from './AuthPanel';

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
    cachedProfile,
    authReady,
    signingIn,
    authError,
    authProviderType,
    isAnonymousGuest,
    sendVerificationEmail,
    linkGuestWithEmail,
    linkGuestWithGoogle,
    signOutUser,
    updateDisplayName,
    clearAuthError,
  } = useAuth();

  const currentName =
    profile?.displayName ??
    (user?.displayName ? sanitizeDisplayName(user.displayName) : null) ??
    (!authReady ? cachedProfile?.displayName ?? null : null) ??
    guestName;
  const activePhotoUrl = user && profile?.photoUrl ? profile.photoUrl : !authReady ? cachedProfile?.photoUrl : undefined;
  const [nameInput, setNameInput] = useState(currentName);
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [copiedCode, setCopiedCode] = useState(false);

  const [upgradeTab, setUpgradeTab] = useState<'none' | 'email' | 'google'>('none');
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [showLinkPassword, setShowLinkPassword] = useState(false);
  const [upgradeMsg, setUpgradeMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [verifySent, setVerifySent] = useState(false);
  const [confirmGuestLogout, setConfirmGuestLogout] = useState(false);

  useEffect(() => {
    setNameInput(currentName);
  }, [currentName]);

  useEffect(() => {
    if (!isAnonymousGuest) {
      setUpgradeTab('none');
      setConfirmGuestLogout(false);
    }
  }, [isAnonymousGuest]);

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

  const handleLinkEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpgradeMsg(null);
    clearAuthError();
    if (!linkEmail.trim()) {
      setUpgradeMsg({ type: 'err', text: 'Lütfen geçerli bir e-posta adresi girin.' });
      return;
    }
    if (linkPassword.length < 6) {
      setUpgradeMsg({ type: 'err', text: 'Şifreniz en az 6 karakter olmalıdır.' });
      return;
    }
    const ok = await linkGuestWithEmail(linkEmail.trim(), linkPassword);
    if (ok) {
      setLinkEmail('');
      setLinkPassword('');
      setUpgradeTab('none');
      setUpgradeMsg({
        type: 'ok',
        text: 'Hesabınız e-posta ve şifre ile kalıcı hale getirildi. Arkadaş kodunuz ve maçlarınız korundu.',
      });
    }
  };

  const handleLinkGoogle = async () => {
    setUpgradeMsg(null);
    clearAuthError();
    const ok = await linkGuestWithGoogle();
    if (ok) {
      setUpgradeTab('none');
      setUpgradeMsg({
        type: 'ok',
        text: 'Google hesabınız bağlandı. Arkadaş kodunuz ve maçlarınız korundu.',
      });
    }
  };

  const handleSendVerifyEmail = async () => {
    clearAuthError();
    const ok = await sendVerificationEmail();
    if (ok) {
      setVerifySent(true);
      window.setTimeout(() => setVerifySent(false), 5000);
    }
  };

  const accountSubtitle = (() => {
    if (!user) return 'Çevrimdışı yerel oyuncu (yalnızca bu cihaz)';
    if (authProviderType === 'anonymous') return 'Misafir Online Hesap · Bu tarayıcıda aktif';
    if (authProviderType === 'password') {
      return user.email
        ? `E-posta Hesabı · ${user.email}`
        : 'E-posta Hesabı · Çevrimiçi';
    }
    return 'Google Hesabı · Çevrimiçi';
  })();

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
            {activePhotoUrl ? (
              <img
                src={activePhotoUrl}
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
              <p
                className={`text-xs mt-0.5 truncate ${
                  user ? (isAnonymousGuest ? 'text-amber-300/90' : 'text-emerald-400') : 'text-gray-400'
                }`}
              >
                {accountSubtitle}
              </p>
            </div>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => {
                if (isAnonymousGuest) {
                  setConfirmGuestLogout((prev) => !prev);
                } else {
                  void signOutUser();
                }
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-gray-200 bg-[#12151A] hover:bg-[#262C36] border border-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Çıkış Yap</span>
            </button>
          )}
        </div>

        {/* Guest Sign-Out Warning Confirmation */}
        {user && isAnonymousGuest && confirmGuestLogout && (
          <div className="p-3.5 rounded-xl bg-[#12151A] border border-amber-400/35 space-y-3">
            <p className="text-xs text-gray-200 leading-relaxed">
              Misafir oturumundan çıkarsanız bu geçici hesaba ve arkadaş kodunuza (
              <span className="font-mono-tabular font-semibold text-amber-300">
                {profile?.friendCode}
              </span>
              ) bir daha geri dönemezsiniz. İsterseniz önce aşağıdan hesabınızı e-posta veya Google
              ile kalıcı hale getirebilirsiniz.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmGuestLogout(false)}
                className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
              >
                Hesabı Koru
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmGuestLogout(false);
                  void signOutUser();
                }}
                className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-rose-300 hover:text-white bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 rounded-lg transition-colors cursor-pointer"
              >
                Yine de Çıkış Yap
              </button>
            </div>
          </div>
        )}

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

        {upgradeMsg && (
          <div
            className={`p-3 rounded-lg text-xs border ${
              upgradeMsg.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-200'
            }`}
          >
            {upgradeMsg.text}
          </div>
        )}

        {/* Email verification reminder for password users */}
        {user && authProviderType === 'password' && !user.emailVerified && (
          <div className="p-3 rounded-xl bg-[#12151A] border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <p className="text-xs text-gray-300">
              {verifySent
                ? 'Doğrulama bağlantısı e-posta adresinize gönderildi.'
                : 'E-posta adresiniz henüz doğrulanmadı. Şifre kurtarma için doğrulayabilirsiniz.'}
            </p>
            <button
              type="button"
              disabled={signingIn || verifySent}
              onClick={() => void handleSendVerifyEmail()}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 bg-[#262C36] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {verifySent ? 'Gönderildi' : 'Doğrulama Gönder'}
            </button>
          </div>
        )}

        {/* Guest -> Permanent Account Upgrade */}
        {user && profile && isAnonymousGuest && (
          <div className="pt-4 border-t border-white/8 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-gray-100">Hesabını Kalıcı Hale Getir</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  Geçici misafir hesapları 30 gün sonra otomatik temizlenir; arkadaş kodunu ve maç
                  geçmişini korumak için kalıcı hale getir.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setUpgradeMsg(null);
                    clearAuthError();
                    setUpgradeTab((prev) => (prev === 'email' ? 'none' : 'email'));
                  }}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    upgradeTab === 'email'
                      ? 'bg-amber-400 text-[#12151A] border-amber-400'
                      : 'bg-[#12151A] text-gray-200 hover:bg-[#262C36] border-white/10'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>E-posta Bağla</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUpgradeMsg(null);
                    clearAuthError();
                    setUpgradeTab((prev) => (prev === 'google' ? 'none' : 'google'));
                  }}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    upgradeTab === 'google'
                      ? 'bg-amber-400 text-[#12151A] border-amber-400'
                      : 'bg-[#12151A] text-gray-200 hover:bg-[#262C36] border-white/10'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Google Bağla</span>
                </button>
              </div>
            </div>

            {upgradeTab === 'email' && (
              <form
                onSubmit={handleLinkEmailSubmit}
                className="p-3.5 rounded-xl bg-[#12151A] border border-white/8 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="upgrade-email" className="block text-xs text-gray-400">
                      E-posta Adresi
                    </label>
                    <input
                      id="upgrade-email"
                      type="email"
                      value={linkEmail}
                      onChange={(e) => setLinkEmail(e.target.value)}
                      placeholder="ornek@eposta.com"
                      className="w-full min-h-[42px] px-3 rounded-lg bg-[#1C2129] border border-white/10 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="upgrade-password" className="block text-xs text-gray-400">
                      Yeni Şifre (en az 6 karakter)
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="upgrade-password"
                        type={showLinkPassword ? 'text' : 'password'}
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        placeholder="En az 6 karakter"
                        className="w-full min-h-[42px] pl-3 pr-10 rounded-lg bg-[#1C2129] border border-white/10 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLinkPassword((v) => !v)}
                        aria-label={showLinkPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                        className="absolute right-0.5 min-w-[40px] min-h-[40px] flex items-center justify-center text-gray-400 hover:text-gray-200 cursor-pointer"
                      >
                        {showLinkPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setUpgradeTab('none')}
                    className="min-h-[40px] px-3 py-1.5 text-xs text-gray-400 hover:text-white cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={signingIn}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-55 rounded-lg transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{signingIn ? 'Bağlanıyor...' : 'Hesabı Kaydet'}</span>
                  </button>
                </div>
              </form>
            )}

            {upgradeTab === 'google' && (
              <div className="p-3.5 rounded-xl bg-[#12151A] border border-white/8 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-gray-400 leading-relaxed">
                    Google penceresi yalnızca kimlik doğrulama için açılır; uygulama şifrenizi görmez.
                    Mevcut arkadaş kodunuz ve maçlarınız Google hesabınıza aktarılır.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setUpgradeTab('none')}
                      className="min-h-[40px] px-3 py-1.5 text-xs text-gray-400 hover:text-white cursor-pointer"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => void handleLinkGoogle()}
                      className="min-h-[40px] px-4 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-55 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {signingIn ? 'Bağlanıyor...' : 'Google ile Bağla'}
                    </button>
                  </div>
                </div>
                {isAndroidWebViewEnvironment() && (
                  <p className="text-[11px] text-amber-200/90 leading-relaxed bg-amber-500/10 border border-amber-400/25 rounded-lg px-2.5 py-2">
                    Not: Mobil APK içinde Google açılır penceresi desteklenmeyebilir; E-posta Bağla
                    seçeneği doğrudan çalışır.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Unified Sign-In Panel when Signed Out */}
        {authReady && (!user || !profile) && (
          <div className="pt-4 border-t border-white/8">
            <AuthPanel
              title="Online Oturum Başlat"
              subtitle="Online maç oynamak ve 6 haneli arkadaş kodu almak için takma adla misafir olabilir, e-posta açabilir veya Google ile devam edebilirsiniz."
              defaultGuestName={guestName}
            />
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
        {user && profile && (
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

        <div className="pt-2.5 border-t border-white/8 space-y-2 text-[11px] sm:text-xs text-gray-400">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <span className="min-w-0 leading-snug">
              Bilgisayar Maçları <span className="text-gray-500 whitespace-nowrap">(Bu cihaz)</span>
            </span>
            <span className="font-mono-tabular text-gray-200 text-right whitespace-nowrap shrink-0">
              {localBotStats.played} maç · {localBotStats.wins}G · {localBotStats.draws}B ·{' '}
              {localBotStats.losses}M
            </span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <span className="min-w-0 leading-snug">Online Maçlar</span>
            <span className="font-mono-tabular text-gray-200 text-right whitespace-nowrap shrink-0">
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
