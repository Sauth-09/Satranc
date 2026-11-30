import React, { useState } from 'react';
import { Check, Copy, LogOut, Send, Trash2, UserPlus, Users, X } from 'lucide-react';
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

interface FriendsModalProps {
  open: boolean;
  onClose: () => void;
  onInviteFriend: (friend: FriendEntry) => void;
  onJoinedGame: (gameId: string) => void;
}

const TIME_LABELS: Record<string, string> = {
  untimed: 'Süresiz',
  '180+2': '3+2',
  '300+0': '5+0',
  '600+0': '10+0',
};

export const FriendsModal: React.FC<FriendsModalProps> = ({
  open,
  onClose,
  onInviteFriend,
  onJoinedGame,
}) => {
  const {
    user,
    profile,
    signingIn,
    authError,
    friends,
    incomingRequests,
    outgoingRequests,
    incomingInvites,
    isFriendOnline,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

  const [codeInput, setCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open) return null;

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

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="friends-modal-title"
        className="w-full max-w-lg bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-amber-400" />
            <h2 id="friends-modal-title" className="font-display text-xl font-semibold text-gray-100">
              Arkadaşlar
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-100 hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">
          {!user || !profile ? (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <h3 className="text-base font-semibold text-gray-100">
                  Arkadaşlık ve Online Oyun İçin Giriş Yapın
                </h3>
                <p className="text-sm text-gray-400 leading-relaxed">
                  Google hesabınızla giriş yaptığınızda size özel 6 haneli bir arkadaş kodu oluşur.
                  Bu kodu paylaşarak arkadaşlarınızı ekleyebilir, çevrimiçi durumlarını görüp tek
                  dokunuşla maça davet edebilirsiniz.
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex items-center justify-between gap-2">
                  <span>{authError}</span>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="text-red-300 hover:text-white shrink-0"
                  >
                    Kapat
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="min-h-[48px] w-full px-5 py-2.5 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {signingIn ? 'Giriş Yapılıyor...' : 'Google ile Giriş Yap'}
              </button>
            </div>
          ) : (
            <>
              {/* Account & Friend Code Card */}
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

                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-400 hover:text-gray-100 hover:bg-white/5 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Çıkış</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-white/8 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-gray-400">Arkadaş Kodun</p>
                    <p className="font-mono-tabular text-lg font-bold tracking-widest text-amber-300">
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

              {/* Add Friend by Short Code */}
              <form onSubmit={handleAddFriend} className="space-y-2.5">
                <label
                  htmlFor="friend-code-input"
                  className="block text-xs font-medium text-gray-400"
                >
                  Arkadaş Koduyla Ekle
                </label>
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
                    className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-[#12151A] border border-white/10 text-sm font-mono-tabular tracking-wider text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
                  />
                  <button
                    type="submit"
                    disabled={submitting || codeInput.trim().length < 6}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{submitting ? 'Gönderiliyor...' : 'Ekle'}</span>
                  </button>
                </div>
                {feedback && (
                  <p
                    className={`text-xs ${
                      feedback.type === 'ok' ? 'text-emerald-400' : 'text-red-300'
                    }`}
                  >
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
                        className="p-3 rounded-xl bg-[#12151A] border border-amber-400/30 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-100 truncate">
                            {inv.fromName}
                          </p>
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
                                onClose();
                              } catch (err) {
                                setFeedback({
                                  type: 'err',
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Maça katılınamadı.',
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
                  <h3 className="text-xs font-semibold text-gray-300">
                    Gelen Arkadaşlık İstekleri
                  </h3>
                  <div className="space-y-2">
                    {incomingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-3 rounded-xl bg-[#12151A] border border-white/8 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-100 truncate">
                            {req.fromName}
                          </p>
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
                  <h3 className="text-xs font-medium text-gray-400">
                    Arkadaş Listesi ({friends.length})
                  </h3>
                </div>

                {friends.length === 0 ? (
                  <div className="p-5 rounded-xl bg-[#12151A] border border-white/6 text-center space-y-1">
                    <p className="text-sm text-gray-300">Henüz arkadaşınız yok.</p>
                    <p className="text-xs text-gray-500">
                      Kendi kodunuzu arkadaşınızla paylaşın veya yukarıya onun 6 haneli kodunu
                      girin.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {friends.map((friend) => {
                      const online = isFriendOnline(friend.friendUid);
                      return (
                        <div
                          key={friend.friendUid}
                          className="p-3 rounded-xl bg-[#12151A] border border-white/8 flex items-center justify-between gap-3"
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
                                onClose();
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
