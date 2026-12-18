import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Mail, ShieldCheck, UserRound, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isAndroidWebViewEnvironment, isCapacitorNativeApp } from '../utils/notifications';

type AuthTab = 'guest' | 'email' | 'google';
type EmailMode = 'login' | 'register' | 'reset';

interface AuthPanelProps {
  title?: string;
  subtitle?: string;
  defaultGuestName?: string;
  compact?: boolean;
  onSuccess?: () => void;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({
  title = 'Online Giriş Seçenekleri',
  subtitle = 'Bilgi paylaşmadan takma adla, e-posta ve şifreyle ya da Google ile katılabilirsiniz.',
  defaultGuestName = 'Misafir Oyuncu',
  compact = false,
  onSuccess,
}) => {
  const {
    signingIn,
    authError,
    signInAsGuest,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    signInWithGoogle,
    clearAuthError,
  } = useAuth();

  const hideGoogleTab = isCapacitorNativeApp();
  const [tab, setTab] = useState<AuthTab>('guest');
  const [emailMode, setEmailMode] = useState<EmailMode>('login');
  const normalizeInitialGuestInput = (name?: string): string => {
    const clean = name?.trim() ?? '';
    return clean && clean !== 'Misafir Oyuncu' ? clean : '';
  };

  const [guestNickname, setGuestNickname] = useState(() =>
    normalizeInitialGuestInput(defaultGuestName),
  );
  const [registerName, setRegisterName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    const normalized = normalizeInitialGuestInput(defaultGuestName);
    if (normalized) {
      setGuestNickname(normalized);
    }
  }, [defaultGuestName]);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setLocalError(null);
    setResetSent(false);
    clearAuthError();
  };

  const switchEmailMode = (next: EmailMode) => {
    setEmailMode(next);
    setLocalError(null);
    setResetSent(false);
    clearAuthError();
  };

  const handleGuestStart = async () => {
    setLocalError(null);
    clearAuthError();
    const clean = guestNickname.trim();
    if (!clean) {
      setLocalError('Lütfen devam etmek için bir oyuncu adı yazın.');
      return;
    }
    const ok = await signInAsGuest(clean);
    if (ok) onSuccess?.();
  };

  const handleEmailSubmit = async () => {
    setLocalError(null);
    setResetSent(false);
    clearAuthError();
    const cleanEmail = email.trim();

    if (emailMode === 'reset') {
      if (!cleanEmail) {
        setLocalError('Lütfen e-posta adresinizi yazın.');
        return;
      }
      const ok = await sendPasswordReset(cleanEmail);
      if (ok) setResetSent(true);
      return;
    }

    if (emailMode === 'register') {
      const cleanName = registerName.trim();
      if (!cleanName) {
        setLocalError('Lütfen oyuncu adınızı yazın.');
        return;
      }
      if (!cleanEmail) {
        setLocalError('Lütfen geçerli bir e-posta adresi girin.');
        return;
      }
      if (password.length < 6) {
        setLocalError('Şifreniz en az 6 karakter olmalıdır.');
        return;
      }
      const ok = await registerWithEmail(cleanName, cleanEmail, password);
      if (ok) onSuccess?.();
      return;
    }

    if (!cleanEmail || !password) {
      setLocalError('Lütfen e-posta adresinizi ve şifrenizi girin.');
      return;
    }
    const ok = await signInWithEmail(cleanEmail, password);
    if (ok) onSuccess?.();
  };

  const handleGoogleStart = async () => {
    setLocalError(null);
    clearAuthError();
    const ok = await signInWithGoogle();
    if (ok) onSuccess?.();
  };

  const activeError = localError || authError;

  return (
    <div className={compact ? 'space-y-3.5' : 'space-y-4'}>
      {(title || subtitle) && (
        <div className="space-y-1">
          {title && (
            <h3 className="text-sm sm:text-base font-semibold text-gray-100">{title}</h3>
          )}
          {subtitle && <p className="text-xs text-gray-400 leading-relaxed">{subtitle}</p>}
        </div>
      )}

      {/* Auth Method Switcher (Google tab hidden inside native Capacitor APK where WebView popups are blocked) */}
      <div
        role="tablist"
        aria-label="Giriş yöntemleri"
        className={`grid ${hideGoogleTab ? 'grid-cols-2' : 'grid-cols-3'} gap-1 p-1 rounded-xl bg-[#12151A] border border-white/8`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'guest'}
          onClick={() => switchTab('guest')}
          className={`min-h-[42px] px-2 py-1.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'guest'
              ? 'bg-[#262C36] text-amber-300 shadow-sm'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <UserRound className="w-3.5 h-3.5 shrink-0" />
          <span>Hızlı Giriş</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'email'}
          onClick={() => switchTab('email')}
          className={`min-h-[42px] px-2 py-1.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'email'
              ? 'bg-[#262C36] text-amber-300 shadow-sm'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          <Mail className="w-3.5 h-3.5 shrink-0" />
          <span>E-posta</span>
        </button>

        {!hideGoogleTab && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'google'}
            onClick={() => switchTab('google')}
            className={`min-h-[42px] px-2 py-1.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'google'
                ? 'bg-[#262C36] text-amber-300 shadow-sm'
                : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Google</span>
          </button>
        )}
      </div>

      {activeError && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex items-center justify-between gap-2">
          <span>{activeError}</span>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              clearAuthError();
            }}
            className="text-red-300 hover:text-white shrink-0 cursor-pointer"
          >
            Kapat
          </button>
        </div>
      )}

      {/* Tab 1: Anonymous Quick Entry */}
      {tab === 'guest' && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-[#12151A] border border-white/8 space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="guest-nickname-input" className="block text-xs font-medium text-gray-300">
              Oyuncu Adı
            </label>
            <input
              id="guest-nickname-input"
              type="text"
              maxLength={60}
              value={guestNickname}
              onChange={(e) => {
                setGuestNickname(e.target.value);
                setLocalError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleGuestStart();
                }
              }}
              placeholder="Örn. Büyükusta09"
              className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#1C2129] border border-white/10 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
            />
          </div>

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGuestStart()}
            className="min-h-[46px] w-full px-4 py-2.5 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-55 rounded-lg transition-colors cursor-pointer"
          >
            {signingIn ? 'Oturum Açılıyor...' : 'Hızlı Başla'}
          </button>

          <p className="text-[11px] sm:text-xs text-gray-400 leading-relaxed">
            30 günlük misafir kullanıcı hesabı oluşturulur. E-posta ve şifre gerektirmez. Dilerseniz
            sonradan e-postanız ile kalıcı hesaba geçebilirsiniz.
          </p>
        </div>
      )}

      {/* Tab 2: Email + Password */}
      {tab === 'email' && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-[#12151A] border border-white/8 space-y-3">
          <div className="flex items-center gap-2 border-b border-white/8 pb-2.5">
            <button
              type="button"
              onClick={() => switchEmailMode('login')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                emailMode === 'login'
                  ? 'bg-[#262C36] text-white'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => switchEmailMode('register')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                emailMode === 'register'
                  ? 'bg-[#262C36] text-white'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              Hesap Oluştur
            </button>
          </div>

          {emailMode === 'register' && (
            <div className="space-y-1.5">
              <label htmlFor="email-register-name" className="block text-xs font-medium text-gray-300">
                Oyuncu Adı
              </label>
              <input
                id="email-register-name"
                type="text"
                maxLength={60}
                value={registerName}
                onChange={(e) => {
                  setRegisterName(e.target.value);
                  setLocalError(null);
                }}
                placeholder="Maçlarda görünecek adınız"
                className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#1C2129] border border-white/10 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="email-auth-input" className="block text-xs font-medium text-gray-300">
              E-posta Adresi
            </label>
            <input
              id="email-auth-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setLocalError(null);
                setResetSent(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && emailMode === 'reset') {
                  e.preventDefault();
                  void handleEmailSubmit();
                }
              }}
              placeholder="ornek@eposta.com"
              className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#1C2129] border border-white/10 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
            />
          </div>

          {emailMode !== 'reset' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="password-auth-input" className="text-xs font-medium text-gray-300">
                  Şifre
                </label>
                {emailMode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchEmailMode('reset')}
                    className="text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
                  >
                    Şifremi Unuttum
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  id="password-auth-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={emailMode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setLocalError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleEmailSubmit();
                    }
                  }}
                  placeholder={emailMode === 'register' ? 'En az 6 karakter' : 'Şifreniz'}
                  className="w-full min-h-[44px] pl-3.5 pr-11 rounded-lg bg-[#1C2129] border border-white/10 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  className="absolute right-0.5 min-w-[44px] min-h-[42px] flex items-center justify-center text-gray-400 hover:text-gray-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {resetSent && (
            <p className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
              Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.
            </p>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleEmailSubmit()}
            className="min-h-[46px] w-full px-4 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-55 rounded-lg transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {signingIn
                ? 'İşleniyor...'
                : emailMode === 'register'
                  ? 'E-posta ile Hesap Oluştur'
                  : emailMode === 'reset'
                    ? 'Sıfırlama Bağlantısı Gönder'
                    : 'E-posta ile Giriş Yap'}
            </span>
          </button>

          {emailMode === 'reset' && (
            <button
              type="button"
              onClick={() => switchEmailMode('login')}
              className="w-full min-h-[38px] text-xs font-medium text-gray-400 hover:text-white cursor-pointer"
            >
              Giriş ekranına dön
            </button>
          )}
        </div>
      )}

      {/* Tab 3: Google with clear privacy explanation */}
      {!hideGoogleTab && tab === 'google' && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-[#12151A] border border-white/8 space-y-3">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-gray-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Google hesabınız uygulama ile paylaşılmaz</span>
            </p>
            <p className="text-xs text-gray-400 leading-relaxed">
              Doğrulama işlemi doğrudan Google&apos;ın kendi güvenlik penceresinde gerçekleşir.
              Satranç uygulaması şifrenizi asla görmez; yalnızca görünen adınız ve profil
              fotoğrafınız alınır.
            </p>
          </div>

          {isAndroidWebViewEnvironment() && (
            <p className="text-[11px] text-amber-200/90 leading-relaxed bg-amber-500/10 border border-amber-400/25 rounded-lg px-2.5 py-2">
              Not: Mobil APK / WebView ortamında Google penceresi güvenlik nedeniyle engellenebilir.
              Sorun yaşarsanız E-posta/Şifre veya Misafir girişini kullanabilirsiniz.
            </p>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGoogleStart()}
            className="min-h-[46px] w-full px-4 py-2.5 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-55 rounded-lg transition-colors cursor-pointer"
          >
            {signingIn ? 'Giriş Yapılıyor...' : 'Google ile Devam Et'}
          </button>
        </div>
      )}
    </div>
  );
};

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  defaultGuestName?: string;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  title = 'Online Giriş Yap',
  subtitle = 'Google hesabı kullanmak istemiyorsanız takma adla misafir olarak veya e-posta ile giriş yapabilirsiniz.',
  defaultGuestName,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-md bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90dvh]"
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 shrink-0">
          <h2 id="auth-modal-title" className="font-display text-lg font-semibold text-gray-100">
            {title}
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

        <div className="p-4 sm:p-6 overflow-y-auto">
          <AuthPanel
            title=""
            subtitle={subtitle}
            defaultGuestName={defaultGuestName}
            onSuccess={onClose}
          />
        </div>
      </div>
    </div>
  );
};
