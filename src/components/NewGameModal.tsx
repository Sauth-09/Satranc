import React, { useEffect, useState } from 'react';
import { Check, Copy, Link2, SlidersHorizontal, UserPlus, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { createOnlineRoom, joinOnlineRoom } from '../services/onlineService';
import { FriendEntry } from '../types/online';
import { getDifficultyLabel } from '../utils/difficulty';
import { BoardTheme } from './ChessBoard';

export type GameMode = 'bot' | 'local' | 'online';
export type ColorPreference = 'w' | 'b' | 'random';
export type TimeControlOption = 'untimed' | '180+2' | '300+0' | '600+0';
type OnlineSetupTab = 'link' | 'friend' | 'join';

export interface GameConfig {
  mode: GameMode;
  maiaElo: number;
  playerColor: ColorPreference;
  timeControl: TimeControlOption;
  boardTheme: BoardTheme;
}

interface NewGameModalProps {
  open: boolean;
  currentConfig: GameConfig;
  initialFriend?: FriendEntry | null;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenFriends: () => void;
  onStartLocalOrBot: (config: GameConfig) => void;
  onEnterOnlineGame: (gameId: string, timeControl: TimeControlOption) => void;
}

const DIFFICULTY_PRESETS = [
  { value: 1100, label: 'Kolay' },
  { value: 1500, label: 'Orta' },
  { value: 1900, label: 'Zor' },
  { value: 2200, label: 'Usta' },
];

export const NewGameModal: React.FC<NewGameModalProps> = ({
  open,
  currentConfig,
  initialFriend = null,
  onClose,
  onOpenSettings,
  onOpenFriends,
  onStartLocalOrBot,
  onEnterOnlineGame,
}) => {
  const { user, profile, signingIn, authError, friends, isFriendOnline, signInWithGoogle } =
    useAuth();

  const [mode, setMode] = useState<GameMode>(currentConfig.mode);
  const [maiaElo, setMaiaElo] = useState<number>(currentConfig.maiaElo);
  const [playerColor, setPlayerColor] = useState<ColorPreference>(currentConfig.playerColor);
  const [timeControl, setTimeControl] = useState<TimeControlOption>(currentConfig.timeControl);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>(currentConfig.boardTheme);

  const [onlineTab, setOnlineTab] = useState<OnlineSetupTab>('link');
  const [selectedFriendUid, setSelectedFriendUid] = useState<string>('');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [copiedMyCode, setCopiedMyCode] = useState(false);
  const [submittingOnline, setSubmittingOnline] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMaiaElo(currentConfig.maiaElo);
      setPlayerColor(currentConfig.playerColor);
      setTimeControl(currentConfig.timeControl);
      setBoardTheme(currentConfig.boardTheme);
      setOnlineError(null);
      setJoinCodeInput('');

      if (initialFriend) {
        setMode('online');
        setOnlineTab('friend');
        setSelectedFriendUid(initialFriend.friendUid);
      } else {
        setMode(currentConfig.mode);
        setOnlineTab('link');
        setSelectedFriendUid(friends[0]?.friendUid ?? '');
      }
    }
  }, [currentConfig, friends, initialFriend, open]);

  if (!open) return null;

  const handleCopyFriendCode = () => {
    if (!profile?.friendCode || !navigator.clipboard) return;
    navigator.clipboard.writeText(profile.friendCode).then(() => {
      setCopiedMyCode(true);
      window.setTimeout(() => setCopiedMyCode(false), 1800);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode !== 'online') {
      onStartLocalOrBot({ mode, maiaElo, playerColor, timeControl, boardTheme });
      return;
    }

    if (!user || !profile) {
      await signInWithGoogle();
      return;
    }

    setOnlineError(null);
    setSubmittingOnline(true);
    try {
      if (onlineTab === 'join') {
        const clean = joinCodeInput.trim().toUpperCase();
        if (!clean) {
          setOnlineError('Lütfen katılmak istediğiniz oda kodunu girin.');
          setSubmittingOnline(false);
          return;
        }
        const joined = await joinOnlineRoom(clean, profile);
        onEnterOnlineGame(joined.id, joined.timeControl);
        onClose();
        return;
      }

      if (onlineTab === 'friend') {
        const friend = friends.find((f) => f.friendUid === selectedFriendUid);
        if (!friend) {
          setOnlineError('Lütfen davet etmek istediğiniz arkadaşınızı seçin.');
          setSubmittingOnline(false);
          return;
        }
        const gameId = await createOnlineRoom({
          hostProfile: profile,
          colorPref: playerColor,
          timeControl,
          invitedFriend: friend,
        });
        onEnterOnlineGame(gameId, timeControl);
        onClose();
        return;
      }

      const gameId = await createOnlineRoom({
        hostProfile: profile,
        colorPref: playerColor,
        timeControl,
        invitedFriend: null,
      });
      onEnterOnlineGame(gameId, timeControl);
      onClose();
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Online oda başlatılamadı.');
    } finally {
      setSubmittingOnline(false);
    }
  };

  const sortedFriends = [...friends].sort((a, b) => {
    const aOn = isFriendOnline(a.friendUid) ? 0 : 1;
    const bOn = isFriendOnline(b.friendUid) ? 0 : 1;
    if (aOn !== bOn) return aOn - bOn;
    return a.displayName.localeCompare(b.displayName, 'tr');
  });

  const primaryButtonText = (() => {
    if (mode !== 'online') return 'Başlat';
    if (!user || !profile) return signingIn ? 'Giriş Yapılıyor...' : 'Google ile Giriş Yap';
    if (submittingOnline) return 'Hazırlanıyor...';
    if (onlineTab === 'friend') return 'Davet Gönder';
    if (onlineTab === 'join') return 'Odaya Katıl';
    return 'Oda Oluştur';
  })();

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-game-title"
        className="w-full max-w-md bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90dvh]"
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 shrink-0">
          <h2 id="new-game-title" className="font-display text-xl font-semibold text-gray-100">
            Yeni Oyun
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

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-2">Oyun Modu</label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/5">
              <button
                type="button"
                onClick={() => {
                  setMode('bot');
                  setOnlineError(null);
                }}
                className={`min-h-[44px] py-2 px-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'bot'
                    ? 'bg-[#262C36] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Bilgisayar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('online');
                  setOnlineError(null);
                }}
                className={`min-h-[44px] py-2 px-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'online'
                    ? 'bg-[#262C36] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Online
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('local');
                  setOnlineError(null);
                }}
                className={`min-h-[44px] py-2 px-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'local'
                    ? 'bg-[#262C36] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Aynı Ekran
              </button>
            </div>
          </div>

          {mode === 'bot' && (
            <>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-gray-400">
                    Bilgisayar Zorluk Derecesi
                  </label>
                  <span className="text-xs font-medium text-amber-300">
                    {getDifficultyLabel(maiaElo)}
                  </span>
                </div>
                <div className="grid grid-cols-2 min-[360px]:grid-cols-4 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/5">
                  {DIFFICULTY_PRESETS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMaiaElo(opt.value)}
                      className={`min-h-[44px] py-2 px-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        maiaElo === opt.value
                          ? 'bg-[#262C36] text-white shadow-sm'
                          : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      {opt.label}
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

          {mode === 'online' && (
            <>
              {!user || !profile ? (
                <div className="p-4 rounded-xl bg-[#12151A] border border-white/8 space-y-2.5">
                  <p className="text-sm font-medium text-gray-100">
                    Online Maç İçin Google ile Giriş Yapın
                  </p>
                  <p className="text-xs text-gray-400 leading-relaxed">
                    Arkadaşlarınıza davet göndermek, oda bağlantısı paylaşmak ve canlı saatli maçlar
                    oynamak için Google hesabınızla giriş yapmanız gerekir.
                  </p>
                  {authError && <p className="text-xs text-red-300">{authError}</p>}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Compact account + code strip */}
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#12151A] border border-white/8 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-gray-400 truncate">{profile.displayName}</p>
                      <p className="text-xs text-gray-300">
                        Arkadaş Kodun:{' '}
                        <span className="font-mono-tabular font-semibold text-amber-300">
                          {profile.friendCode}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyFriendCode}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-gray-300 hover:text-white bg-[#262C36] rounded-lg cursor-pointer"
                      >
                        {copiedMyCode ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedMyCode ? 'Kopyalandı' : 'Kopyala'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenFriends();
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-gray-300 hover:text-white bg-[#262C36] rounded-lg cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Arkadaşlar</span>
                      </button>
                    </div>
                  </div>

                  {/* Online match method */}
                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-2">
                      Eşleşme Yöntemi
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/5">
                      <button
                        type="button"
                        onClick={() => {
                          setOnlineTab('link');
                          setOnlineError(null);
                        }}
                        className={`min-h-[42px] inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          onlineTab === 'link'
                            ? 'bg-[#262C36] text-white shadow-sm'
                            : 'text-gray-400 hover:text-gray-200'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Oda Linki</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOnlineTab('friend');
                          setOnlineError(null);
                        }}
                        className={`min-h-[42px] inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          onlineTab === 'friend'
                            ? 'bg-[#262C36] text-white shadow-sm'
                            : 'text-gray-400 hover:text-gray-200'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Arkadaş</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOnlineTab('join');
                          setOnlineError(null);
                        }}
                        className={`min-h-[42px] inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          onlineTab === 'join'
                            ? 'bg-[#262C36] text-white shadow-sm'
                            : 'text-gray-400 hover:text-gray-200'
                        }`}
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Koda Katıl</span>
                      </button>
                    </div>
                  </div>

                  {onlineTab === 'friend' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-gray-400">
                          Davet Edilecek Arkadaş
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenFriends();
                          }}
                          className="text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
                        >
                          Arkadaş Ekle
                        </button>
                      </div>

                      {sortedFriends.length === 0 ? (
                        <div className="p-4 rounded-xl bg-[#12151A] border border-white/8 text-center space-y-2">
                          <p className="text-xs text-gray-400">
                            Henüz ekli arkadaşınız yok. Arkadaşlar bölümünden kısa kodla arkadaş
                            ekleyebilir veya &ldquo;Oda Linki&rdquo; ile bağlantı paylaşabilirsiniz.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {sortedFriends.map((f) => {
                            const online = isFriendOnline(f.friendUid);
                            const selected = selectedFriendUid === f.friendUid;
                            return (
                              <button
                                key={f.friendUid}
                                type="button"
                                onClick={() => setSelectedFriendUid(f.friendUid)}
                                className={`w-full min-h-[46px] px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-amber-400/15 border-amber-400/50 text-white'
                                    : 'bg-[#12151A] border-white/8 text-gray-300 hover:border-white/20'
                                }`}
                              >
                                <span className="text-sm font-medium truncate">
                                  {f.displayName}
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-xs shrink-0">
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      online ? 'bg-emerald-400' : 'bg-gray-500'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span className={online ? 'text-emerald-400' : 'text-gray-400'}>
                                    {online ? 'Çevrimiçi' : 'Çevrimdışı'}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {onlineTab === 'join' && (
                    <div className="space-y-2">
                      <label
                        htmlFor="join-room-code"
                        className="block text-xs font-medium text-gray-400"
                      >
                        Oda Kodu
                      </label>
                      <input
                        id="join-room-code"
                        type="text"
                        maxLength={16}
                        value={joinCodeInput}
                        onChange={(e) => {
                          setJoinCodeInput(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                          );
                          setOnlineError(null);
                        }}
                        placeholder="Arkadaşınızın paylaştığı oda kodu"
                        className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#12151A] border border-white/10 text-sm font-mono-tabular tracking-wider text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
                      />
                    </div>
                  )}

                  {onlineTab !== 'join' && (
                    <div>
                      <label className="block text-xs font-medium text-gray-400 mb-2">
                        Tarafın
                      </label>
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
                  )}

                  {onlineError && <p className="text-xs text-red-300">{onlineError}</p>}
                </div>
              )}
            </>
          )}

          {(mode !== 'online' || (user && profile && onlineTab !== 'join')) && (
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-2">Süre Kontrolü</label>
              <div className="grid grid-cols-2 min-[360px]:grid-cols-4 gap-1.5 p-1 bg-[#12151A] rounded-lg border border-white/5">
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
          )}

          <div className="flex flex-wrap items-center justify-between pt-2 gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-300 hover:text-white rounded-lg hover:bg-white/5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Ayarlar</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-gray-300 hover:text-white rounded-lg hover:bg-white/5 transition-colors whitespace-nowrap cursor-pointer"
              >
                İptal
              </button>
              <button
                type="submit"
                disabled={
                  submittingOnline ||
                  signingIn ||
                  (mode === 'online' &&
                    Boolean(user && profile) &&
                    onlineTab === 'friend' &&
                    sortedFriends.length === 0)
                }
                className="min-h-[44px] px-5 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {primaryButtonText}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
