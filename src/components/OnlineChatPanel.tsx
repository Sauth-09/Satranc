import React, { useEffect, useRef, useState } from 'react';
import { Flag, Send, Volume2, VolumeX, X } from 'lucide-react';
import { GameMessageDoc, OnlineGameDoc, PublicProfile } from '../types/online';
import {
  AbuseReportReason,
  sendGameMessage,
  submitAbuseReport,
} from '../services/onlineService';
import { formatShortDateTime } from '../utils/dateTime';

const MUTED_USERS_STORAGE_KEY = 'satranc_muted_players_v1';

function loadMutedUids(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(MUTED_USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 200);
  } catch {
    return [];
  }
}

function saveMutedUids(uids: string[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MUTED_USERS_STORAGE_KEY, JSON.stringify(uids.slice(0, 200)));
  } catch {
    // ignore storage errors
  }
}

const REPORT_REASONS: { value: AbuseReportReason; label: string }[] = [
  { value: 'harassment', label: 'Hakaret veya taciz' },
  { value: 'spam', label: 'Spam veya reklam' },
  { value: 'inappropriate_name', label: 'Uygunsuz kullanıcı adı' },
  { value: 'other', label: 'Diğer kural ihlali' },
];

interface OnlineChatPanelProps {
  game: OnlineGameDoc;
  profile: PublicProfile;
  messages: GameMessageDoc[];
}

export const OnlineChatPanel: React.FC<OnlineChatPanelProps> = ({ game, profile, messages }) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [mutedUids, setMutedUids] = useState<string[]>(() => loadMutedUids());
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<AbuseReportReason>('harassment');
  const [muteAfterReport, setMuteAfterReport] = useState(true);
  const [reporting, setReporting] = useState(false);
  const [reportNotice, setReportNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const opponentUid =
    game.whiteUid === profile.uid
      ? game.blackUid
      : game.blackUid === profile.uid
        ? game.whiteUid
        : '';
  const opponentName =
    game.whiteUid === profile.uid
      ? game.blackName || 'Rakip'
      : game.blackUid === profile.uid
        ? game.whiteName || 'Rakip'
        : 'Rakip';

  const isOpponentMuted = Boolean(opponentUid && mutedUids.includes(opponentUid));

  const visibleMessages = isOpponentMuted
    ? messages.filter((msg) => msg.senderUid === profile.uid)
    : messages;

  const latestOpponentMessage = [...messages]
    .reverse()
    .find((msg) => msg.senderUid === opponentUid);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleMessages.length, reportOpen]);

  const canChat = Boolean(game.whiteUid && game.blackUid);

  const setOpponentMuteState = (mute: boolean) => {
    if (!opponentUid) return;
    setMutedUids((prev) => {
      const next = mute
        ? prev.includes(opponentUid)
          ? prev
          : [opponentUid, ...prev]
        : prev.filter((id) => id !== opponentUid);
      saveMutedUids(next);
      return next;
    });
  };

  const handleSend = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !canChat || sending) return;
    setSending(true);
    try {
      await sendGameMessage({
        game,
        sender: profile,
        text: trimmed,
        isPreset: false,
      });
      setInput('');
    } finally {
      setSending(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opponentUid || reporting) return;
    setReporting(true);
    setReportNotice(null);
    try {
      await submitAbuseReport({
        game,
        reporterUid: profile.uid,
        reportedUid: opponentUid,
        reason: reportReason,
        messageExcerpt: latestOpponentMessage?.text ?? '',
      });
      if (muteAfterReport) {
        setOpponentMuteState(true);
      }
      setReportOpen(false);
      setReportNotice({
        type: 'ok',
        text: muteAfterReport
          ? 'Bildiriminiz kaydedildi ve rakibin mesajları susturuldu.'
          : 'Bildiriminiz inceleme için kaydedildi.',
      });
    } catch {
      setReportNotice({
        type: 'err',
        text: 'Bildirim gönderilemedi. Lütfen tekrar deneyin.',
      });
    } finally {
      setReporting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-[180px] short-landscape:min-h-[100px] max-h-[380px] sm:max-h-[440px] short-landscape:max-h-none desktop:max-h-[min(460px,calc(100dvh-390px))]">
      {!canChat ? (
        <div className="flex-1 flex items-center justify-center px-6 text-center">
          <p className="text-xs text-gray-400">
            Rakip odaya katıldığında sohbet aktif olacaktır.
          </p>
        </div>
      ) : (
        <>
          {/* Chat Safety Bar (Google Play UGC Compliance: Mute & Report) */}
          {opponentUid && (
            <div className="px-3.5 py-2 border-b border-white/8 bg-[#171B22] flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-400 truncate">
                Saygılı bir sohbet ortamı koruyun
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setOpponentMuteState(!isOpponentMuted)}
                  title={isOpponentMuted ? 'Sohbet engelini kaldır' : 'Rakibin mesajlarını sustur'}
                  className={`min-h-[30px] inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    isOpponentMuted
                      ? 'bg-amber-400/15 border-amber-400/35 text-amber-200'
                      : 'bg-[#12151A] border-white/10 text-gray-300 hover:text-white'
                  }`}
                >
                  {isOpponentMuted ? (
                    <Volume2 className="w-3 h-3" />
                  ) : (
                    <VolumeX className="w-3 h-3" />
                  )}
                  <span>{isOpponentMuted ? 'Sesi Aç' : 'Sustur'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReportNotice(null);
                    setReportOpen((prev) => !prev);
                  }}
                  title="Uygunsuz davranışı bildir"
                  className="min-h-[30px] inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-[#12151A] border border-white/10 text-rose-300 hover:text-rose-200 hover:border-rose-400/30 transition-colors cursor-pointer"
                >
                  <Flag className="w-3 h-3" />
                  <span>Bildir</span>
                </button>
              </div>
            </div>
          )}

          {reportNotice && (
            <div
              className={`mx-3.5 mt-2.5 px-3 py-2 rounded-lg text-[11px] border flex items-center justify-between gap-2 ${
                reportNotice.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/25 text-rose-200'
              }`}
            >
              <span>{reportNotice.text}</span>
              <button
                type="button"
                onClick={() => setReportNotice(null)}
                aria-label="Uyarıyı kapat"
                className="text-current opacity-75 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {reportOpen && opponentUid && (
            <form
              onSubmit={handleSubmitReport}
              className="mx-3.5 mt-2.5 p-3 rounded-xl bg-[#12151A] border border-rose-500/30 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-gray-100">
                  {opponentName} Bildir
                </p>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  aria-label="Formu kapat"
                  className="text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {REPORT_REASONS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setReportReason(item.value)}
                    className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-[11px] font-medium border text-left transition-colors cursor-pointer ${
                      reportReason === item.value
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                        : 'bg-[#1C2129] border-white/10 text-gray-300 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-[11px] text-gray-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={muteAfterReport}
                  onChange={(e) => setMuteAfterReport(e.target.checked)}
                  className="rounded border-white/20 accent-amber-400"
                />
                <span>Bu oyuncunun mesajlarını sustur</span>
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="min-h-[34px] px-3 py-1 text-xs text-gray-400 hover:text-white cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={reporting}
                  className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {reporting ? 'Gönderiliyor...' : 'Bildirimi Gönder'}
                </button>
              </div>
            </form>
          )}

          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
            {isOpponentMuted && (
              <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-200/90 flex items-center justify-between gap-2">
                <span>{opponentName} susturuldu; gelen mesajlar gizleniyor.</span>
                <button
                  type="button"
                  onClick={() => setOpponentMuteState(false)}
                  className="underline font-medium shrink-0 cursor-pointer"
                >
                  Aç
                </button>
              </div>
            )}

            {visibleMessages.length === 0 ? (
              <div className="h-full min-h-[100px] flex flex-col items-center justify-center text-center px-4">
                <p className="text-sm text-gray-400">Henüz mesaj yok.</p>
                <p className="text-xs text-gray-500 mt-1">
                  Aşağıdan rakibinize kısa bir mesaj yazabilirsiniz.
                </p>
              </div>
            ) : (
              visibleMessages.map((msg, idx) => {
                const isMine = msg.senderUid === profile.uid;
                const isLatest = idx === visibleMessages.length - 1;
                const latestTimeText = isLatest
                  ? formatShortDateTime(msg.createdAt?.toMillis())
                  : '';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <span className="text-[11px] text-gray-500 mb-0.5 px-1 flex items-center gap-1.5">
                      <span>{isMine ? 'Sen' : msg.senderName}</span>
                      {latestTimeText && (
                        <span className="font-mono-tabular text-[10px] text-gray-500">
                          · {latestTimeText}
                        </span>
                      )}
                    </span>
                    <div
                      className={`max-w-[85%] px-3 py-2 rounded-xl text-sm ${
                        isMine
                          ? 'bg-amber-400/20 text-amber-100 border border-amber-400/30'
                          : 'bg-[#12151A] text-gray-200 border border-white/10'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-white/8 bg-[#171B22]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend(input);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={120}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Kısa mesaj yaz..."
                className="flex-1 min-w-0 min-h-[42px] px-3 rounded-lg bg-[#12151A] border border-white/10 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-amber-400/60"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Mesaj gönder"
                className="min-w-[44px] min-h-[42px] flex items-center justify-center rounded-lg bg-amber-400 hover:bg-amber-300 text-[#12151A] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
};
