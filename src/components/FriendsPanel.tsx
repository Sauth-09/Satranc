import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Info, Send, Trash2, UserPlus, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  acceptFriendRequest,
  acceptGameInvite,
  declineFriendRequest,
  declineGameInvite,
  removeFriend,
  sendFriendRequestByCode,
} from '../services/onlineService';
import { FriendEntry } from '../types/online';

interface FriendsPanelProps {
  onGoToProfile: () => void;
  onInviteFriend: (friend: FriendEntry) => void;
  onJoinedGame: (gameId: string) => void;
  onAfterNavigate?: () => void;
  hideAccountSummary?: boolean;
}

const TIME_LABELS: Record<string, string> = {
  untimed: 'Süresiz',
  '180+2': '3+2',
  '300+0': '5+0',
  '600+0': '10+0',
};

export const FriendsPanel: React.FC<FriendsPanelProps> = ({
  onGoToProfile,
  onInviteFriend,
  onJoinedGame,
  onAfterNavigate,
  hideAccountSummary = false,
}) => {
  const {
    user,
    profile,
    cachedProfile,
    authReady,
    friends,
    incomingRequests,
    outgoingRequests,
    incomingInvites,
    isFriendOnline,
  } = useAuth();

  const [codeInput, setCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showCodeInfo, setShowCodeInfo] = useState(false);

  const handleCopyCode = () => {
    if (!profile?.friendCode || !navigator.clipboard) return;
    navigator.clipboard.writeText(profile.friendCode).then(() => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    });
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || submitting) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      const targetName = await sendFriendRequestByCode(profile, codeInput);
      setCodeInput('');
      setFeedback({ type: 'ok', text: `${targetName} adlı oyuncuya arkadaşlık isteği gönderildi.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'İstek gönderilemedi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady && cachedProfile) {
    return (
      <div className="py-6 text-center text-xs text-gray-400">
        Oturum yükleniyor...
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <div className="py-6 sm:py-8 px-2 flex flex-col items-center text-center gap-4">
        <div className="w-12 h-12 rounded-full bg-[#12151A] border border-white/10 flex items-center justify-center text-amber-300">
          <Users className="w-5 h-5" />
        </div>
        <p className="max-w-sm text-sm text-gray-300 leading-relaxed">
          Arkadaş eklemek ve arkadaşlarınızla online maç yapmak için giriş yapın.
        </p>
        <button
          type="button"
          onClick={onGoToProfile}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
        >
          <span>Profilim&apos;e Git ve Giriş Yap</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!hideAccountSummary && (
        <div className="p-4 rounded-xl bg-[#12151A] border border-white/8 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-white/10 shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[#262C36] border border-white/10 flex items-center justify-center text-sm font-semibold text-amber-300 shrink-0">
                  {profile.displayName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-100 truncate">
                  {profile.displayName}
                </p>
                <p className="text-xs text-emerald-400">Çevrimiçi</p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-gray-400">Arkadaş Kodun</p>
              <p className="font-mono-tabular text-lg sm:text-xl font-bold tracking-widest text-amber-300">
                {profile.friendCode}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-gray-200 bg-[#262C36] hover:bg-[#303845] rounded-lg transition-colors cursor-pointer shrink-0"
            >
              {copiedCode ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copiedCode ? 'Kopyalandı' : 'Kodu Kopyala'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Add Friend by Short Code */}
      <form onSubmit={handleAddFriend} className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <label htmlFor="friend-code-input" className="text-xs font-medium text-gray-400">
            Arkadaşının Kodunu Ekle
          </label>
          <button
            type="button"
            onClick={() => setShowCodeInfo((prev) => !prev)}
            aria-label="Arkadaş ekleme sistemi hakkında bilgi"
            aria-expanded={showCodeInfo}
            aria-controls="friend-code-info"
            className={`w-5 h-5 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
              showCodeInfo
                ? 'bg-amber-400/20 text-amber-300'
                : 'text-gray-400 hover:text-amber-300 hover:bg-white/10'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>
        {showCodeInfo && (
          <div
            id="friend-code-info"
            className="p-3 rounded-xl bg-[#12151A] border border-amber-400/25 text-xs text-gray-300 leading-relaxed space-y-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-amber-300">Arkadaş Ekleme Nasıl Çalışır?</p>
              <button
                type="button"
                onClick={() => setShowCodeInfo(false)}
                aria-label="Bilgiyi kapat"
                className="p-0.5 text-gray-400 hover:text-gray-200 rounded transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p>
              Her oyuncunun 6 haneli özel bir <span className="text-gray-100 font-medium">Arkadaş Kodu</span> vardır.
              Arkadaşının kodunu buraya yazıp <span className="text-gray-100 font-medium">Ekle</span> butonuna basarak
              istek gönderebilir veya kendi kodunu paylaşıp onun seni eklemesini sağlayabilirsin.
            </p>
            <p className="text-gray-400">
              İstek onaylandığında ikiniz de birbirinizin listesinde görünür ve tek dokunuşla online maç daveti gönderebilirsiniz.
            </p>
          </div>
        )}
        <div className="flex gap-2">
          <input
            id="friend-code-input"
            type="text"
            maxLength={6}
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
              setFeedback(null);
            }}
            placeholder="Örn: K7M9P2"
            className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-lg bg-[#12151A] border border-white/10 text-sm font-mono-tabular tracking-wider text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
          />
          <button
            type="submit"
            disabled={submitting || codeInput.trim().length < 6}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{submitting ? 'Gönderiliyor...' : 'Ekle'}</span>
          </button>
        </div>
        {feedback && (
          <p className={`text-xs ${feedback.type === 'ok' ? 'text-emerald-400' : 'text-red-300'}`}>
            {feedback.text}
          </p>
        )}
      </form>

      {/* Incoming Match Invites */}
      {incomingInvites.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-amber-300">Gelen Maç Davetleri</h3>
          <div className="space-y-2">
            {incomingInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3 rounded-xl bg-[#12151A] border border-amber-400/30 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-100 truncate">{inv.fromName}</p>
                  <p className="text-xs text-gray-400">
                    Online Maç · {TIME_LABELS[inv.timeControl] ?? inv.timeControl}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === inv.id}
                    onClick={async () => {
                      setBusyId(inv.id);
                      try {
                        const gameId = await acceptGameInvite(inv, profile);
                        onJoinedGame(gameId);
                        onAfterNavigate?.();
                      } catch (err) {
                        setFeedback({
                          type: 'err',
                          text: err instanceof Error ? err.message : 'Maça katılınamadı.',
                        });
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                  >
                    Kabul Et
                  </button>
                  <button
                    type="button"
                    disabled={busyId === inv.id}
                    onClick={async () => {
                      setBusyId(inv.id);
                      await declineGameInvite(inv.id).catch(() => {});
                      setBusyId(null);
                    }}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-gray-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                  >
                    Reddet
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Incoming Friend Requests */}
      {incomingRequests.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-gray-300">Gelen Arkadaşlık İstekleri</h3>
          <div className="space-y-2">
            {incomingRequests.map((req) => (
              <div
                key={req.id}
                className="p-3 rounded-xl bg-[#12151A] border border-white/8 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-100 truncate">{req.fromName}</p>
                  <p className="text-xs font-mono-tabular text-gray-400">{req.fromCode}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={async () => {
                      setBusyId(req.id);
                      await acceptFriendRequest(profile, req).catch(() => {});
                      setBusyId(null);
                    }}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                  >
                    Onayla
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={async () => {
                      setBusyId(req.id);
                      await declineFriendRequest(req.id).catch(() => {});
                      setBusyId(null);
                    }}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-gray-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                  >
                    Reddet
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Outgoing Pending Requests */}
      {outgoingRequests.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium text-gray-400">Gönderilen İstekler</h3>
          <div className="space-y-1.5">
            {outgoingRequests.map((req) => (
              <div
                key={req.id}
                className="px-3 py-2 rounded-lg bg-[#12151A] border border-white/6 flex items-center justify-between text-xs"
              >
                <span className="text-gray-200 truncate">{req.toName}</span>
                <span className="text-gray-400 shrink-0">Onay bekleniyor</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Friends List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-medium text-gray-400">Arkadaş Listesi ({friends.length})</h3>
        </div>

        {friends.length === 0 ? (
          <div className="p-5 rounded-xl bg-[#12151A] border border-white/6 text-center space-y-1">
            <p className="text-sm text-gray-300">Henüz arkadaşınız yok.</p>
            <p className="text-xs text-gray-500">
              Kendi kodunuzu arkadaşınızla paylaşın veya yukarıya onun 6 haneli kodunu girin.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {friends.map((friend) => {
              const online = isFriendOnline(friend.friendUid);
              return (
                <div
                  key={friend.friendUid}
                  className="p-3 rounded-xl bg-[#12151A] border border-white/8 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {friend.photoUrl ? (
                      <img
                        src={friend.photoUrl}
                        alt={friend.displayName}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-white/10 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#262C36] border border-white/10 flex items-center justify-center text-xs font-semibold text-gray-200 shrink-0">
                        {friend.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-100 truncate">
                        {friend.displayName}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            online ? 'bg-emerald-400' : 'bg-gray-500'
                          }`}
                          aria-hidden="true"
                        />
                        <span className={online ? 'text-emerald-400' : 'text-gray-400'}>
                          {online ? 'Çevrimiçi' : 'Çevrimdışı'}
                        </span>
                        <span className="text-gray-600">·</span>
                        <span className="font-mono-tabular text-gray-500">
                          {friend.friendCode}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onAfterNavigate?.();
                        onInviteFriend(friend);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Davet Et</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === friend.friendUid}
                      onClick={async () => {
                        setBusyId(friend.friendUid);
                        await removeFriend(profile.uid, friend.friendUid).catch(() => {});
                        setBusyId(null);
                      }}
                      aria-label={`${friend.displayName} arkadaşlıktan çıkar`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
