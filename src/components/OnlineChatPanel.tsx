import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { GameMessageDoc, OnlineGameDoc, PublicProfile } from '../types/online';
import { sendGameMessage } from '../services/onlineService';

interface OnlineChatPanelProps {
  game: OnlineGameDoc;
  profile: PublicProfile;
  messages: GameMessageDoc[];
}

const PRESET_MESSAGES = [
  'Başarılar!',
  'İyi hamle!',
  'Düşünüyorum...',
  'Teşekkürler',
  'Tebrikler!',
  'Rövanş?',
];

export const OnlineChatPanel: React.FC<OnlineChatPanelProps> = ({ game, profile, messages }) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const canChat = Boolean(game.whiteUid && game.blackUid);

  const handleSend = async (text: string, isPreset: boolean) => {
    const trimmed = text.trim();
    if (!trimmed || !canChat || sending) return;
    setSending(true);
    try {
      await sendGameMessage({
        game,
        sender: profile,
        text: trimmed,
        isPreset,
      });
      if (!isPreset) setInput('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-[180px] short-landscape:min-h-[100px] max-h-[380px] sm:max-h-[440px] short-landscape:max-h-none lg:max-h-[500px]">
      {!canChat ? (
        <div className="flex-1 flex items-center justify-center px-6 text-center">
          <p className="text-xs text-gray-400">
            Rakip odaya katıldığında hızlı mesajlaşma aktif olacaktır.
          </p>
        </div>
      ) : (
        <>
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
            {messages.length === 0 ? (
              <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center px-4">
                <p className="text-sm text-gray-400">Henüz mesaj yok.</p>
                <p className="text-xs text-gray-500 mt-1">
                  Aşağıdaki hızlı ifadelerden birine dokunabilir veya kısa bir mesaj
                  yazabilirsiniz.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMine = msg.senderUid === profile.uid;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <span className="text-[11px] text-gray-500 mb-0.5 px-1">
                      {isMine ? 'Sen' : msg.senderName}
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

          <div className="px-4 py-2.5 border-t border-white/8 bg-[#171B22] space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {PRESET_MESSAGES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(preset, true)}
                  className="min-h-[34px] px-2.5 py-1 text-xs font-medium text-gray-200 bg-[#262C36] hover:bg-[#313947] rounded-lg transition-colors cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend(input, false);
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
