import React, { useEffect, useMemo, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Copy, Check, Cpu, Sparkles } from 'lucide-react';
import { EnrichedCandidate, MaiaLoadState, maiaEngine } from '../engine/maiaEngine';
import { getDifficultyLabel } from '../utils/difficulty';
import { formatDurationTr, formatShortDateTime } from '../utils/dateTime';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { MoveWdl } from 'maia3-js/web';

interface DetailedInfoPanelProps {
  fen: string;
  pgnText: string;
  priorMoves: string[];
  moveCount: number;
  maiaElo: number;
  maiaState: MaiaLoadState;
  maiaProgress: number;
  lastWdl: MoveWdl | null;
  lastCandidates: EnrichedCandidate[];
  lastEngineSource: 'maia3' | 'fallback' | null;
  startedAtMs: number | null;
  endedAtMs: number | null;
  isGameOver: boolean;
  onHighlightMove: (from: Square, to: Square) => void;
}

export const DetailedInfoPanel: React.FC<DetailedInfoPanelProps> = ({
  fen,
  pgnText,
  priorMoves,
  moveCount,
  maiaElo,
  maiaState,
  maiaProgress,
  lastWdl,
  lastCandidates,
  lastEngineSource,
  startedAtMs,
  endedAtMs,
  isGameOver,
  onHighlightMove,
}) => {
  const isOnline = useOnlineStatus();
  const [analyzing, setAnalyzing] = useState(false);
  const [manualWdl, setManualWdl] = useState<MoveWdl | null>(null);
  const [manualCandidates, setManualCandidates] = useState<EnrichedCandidate[] | null>(null);
  const [manualEngineSource, setManualEngineSource] = useState<'maia3' | 'fallback' | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'fen' | 'pgn' | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setManualWdl(null);
    setManualCandidates(null);
    setManualEngineSource(null);
    setAnalyzeError(null);
  }, [fen]);

  useEffect(() => {
    if (isGameOver || startedAtMs === null) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isGameOver, startedAtMs]);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const legalMovesCount = useMemo(() => chess.moves().length, [chess]);

  const fenParts = useMemo(() => {
    const parts = fen.split(' ');
    return {
      turn: parts[1] === 'w' ? 'Beyaz' : 'Siyah',
      castling: parts[2] === '-' ? 'Yok' : parts[2],
      enPassant: parts[3] === '-' ? 'Yok' : parts[3],
      halfMoveClock: parts[4] ?? '0',
      fullMoveNumber: parts[5] ?? '1',
    };
  }, [fen]);

  const activeWdl = manualWdl ?? lastWdl;
  const activeCandidates = manualCandidates ?? lastCandidates;
  const activeSource = manualEngineSource ?? lastEngineSource;

  const handleAnalyzeNow = async () => {
    if (analyzing || chess.isGameOver()) return;
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const res = await maiaEngine.predictMove({
        fen,
        priorMoves,
        elo: maiaElo,
        temperature: 0,
        topK: 5,
        purpose: 'analysis',
      });
      if (res && (res.wdl || res.candidates.length > 0)) {
        setManualWdl(res.wdl);
        setManualCandidates(res.candidates);
        setManualEngineSource(res.engineSource);
      } else {
        setAnalyzeError('Bu konum için analiz sonucu üretilemedi.');
      }
    } catch {
      setAnalyzeError('Konum analizi sırasında bir hata oluştu.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCopy = (kind: 'fen' | 'pgn', value: string) => {
    if (!navigator.clipboard || !value) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopiedField(kind);
      window.setTimeout(() => setCopiedField(null), 1600);
    });
  };

  const winPct = activeWdl ? Math.round(activeWdl.win * 100) : null;
  const drawPct = activeWdl ? Math.round(activeWdl.draw * 100) : null;
  const lossPct = activeWdl ? Math.max(0, 100 - (winPct ?? 0) - (drawPct ?? 0)) : null;

  const startedAtText = startedAtMs ? formatShortDateTime(startedAtMs) : '—';
  const durationEndMs =
    isGameOver && endedAtMs ? Math.max(startedAtMs ?? endedAtMs, endedAtMs) : nowMs;
  const elapsedDurationText = startedAtMs
    ? formatDurationTr(Math.max(0, durationEndMs - startedAtMs))
    : '—';

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-5 max-h-[380px] sm:max-h-[440px] short-landscape:max-h-none desktop:max-h-[min(460px,calc(100dvh-390px))]">
      {/* Konum Analizi & WDL */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-amber-400">Konum Değerlendirmesi</h2>
          <button
            type="button"
            onClick={() => void handleAnalyzeNow()}
            disabled={analyzing || chess.isGameOver()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 active:bg-amber-300 disabled:opacity-40 rounded-md transition-colors cursor-pointer touch-manipulation shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{analyzing ? 'Analiz ediliyor...' : 'Konumu Analiz Et'}</span>
          </button>
        </div>

        {analyzeError && (
          <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
            {analyzeError}
          </p>
        )}

        {activeWdl && winPct !== null && drawPct !== null && lossPct !== null ? (
          <div className="space-y-2 p-3 rounded-lg bg-[#12151A] border border-white/6">
            <div className="flex items-center justify-between text-xs font-mono-tabular">
              <span className="text-emerald-400">Kazanma %{winPct}</span>
              <span className="text-gray-400">Berabere %{drawPct}</span>
              <span className="text-rose-400">Kaybetme %{lossPct}</span>
            </div>
            <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-[#262C36]">
              <div className="bg-emerald-500 h-full" style={{ width: `${winPct}%` }} />
              <div className="bg-gray-500 h-full" style={{ width: `${drawPct}%` }} />
              <div className="bg-rose-500 h-full" style={{ width: `${lossPct}%` }} />
            </div>
            <p className="text-[11px] text-gray-500">
              Sıradaki taraf ({fenParts.turn}) açısından olası sonuç dağılımı
              {activeSource ? ` · ${activeSource === 'maia3' ? 'Maia-3' : 'Minimax'}` : ''}.
            </p>
          </div>
        ) : (
          <div className="p-3 rounded-lg bg-[#12151A] border border-white/6 text-xs text-gray-400">
            Mevcut konumun kazanma olasılıklarını ve en olası hamleleri görmek için{' '}
            <strong className="text-gray-200">Konumu Analiz Et</strong> düğmesine dokunun.
          </div>
        )}

        {activeCandidates.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-gray-400">
              Olası Hamleler ({getDifficultyLabel(maiaElo)} Zorluk)
            </p>
            <div className="rounded-lg border border-white/8 overflow-hidden bg-[#12151A]">
              <div className="grid grid-cols-[1fr_80px_80px] px-3 py-1.5 text-[11px] font-medium text-gray-500 border-b border-white/6">
                <span>Hamle</span>
                <span className="text-right">Tercih</span>
                <span className="text-right">Kazanma</span>
              </div>
              {activeCandidates.map((cand) => (
                <button
                  key={cand.uci}
                  type="button"
                  onClick={() =>
                    onHighlightMove(cand.uci.slice(0, 2) as Square, cand.uci.slice(2, 4) as Square)
                  }
                  className="w-full grid grid-cols-[1fr_80px_80px] items-center px-3 py-2 text-xs font-mono-tabular hover:bg-white/5 border-b border-white/4 last:border-b-0 text-left cursor-pointer"
                >
                  <span className="font-semibold text-gray-100">{cand.san}</span>
                  <span className="text-right text-amber-300">
                    %{Math.round(cand.probability * 100)}
                  </span>
                  <span className="text-right text-gray-300">
                    %{Math.round(cand.winProbability * 100)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <hr className="border-white/8" />

      {/* Oyun & Konum Verileri */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold text-amber-400">Konum ve Oyun Verileri</h2>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6">
            <span className="text-gray-500 block">Başlangıç Zamanı</span>
            <span className="font-mono-tabular text-xs sm:text-sm font-semibold text-gray-100">
              {startedAtText}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6">
            <span className="text-gray-500 block">Oynama Süresi</span>
            <span className="font-mono-tabular text-xs sm:text-sm font-semibold text-gray-100">
              {elapsedDurationText}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6">
            <span className="text-gray-500 block">Toplam Yarı-Hamle</span>
            <span className="font-mono-tabular text-sm font-semibold text-gray-100">{moveCount}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6">
            <span className="text-gray-500 block">Yasal Hamle Sayısı</span>
            <span className="font-mono-tabular text-sm font-semibold text-gray-100">{legalMovesCount}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6">
            <span className="text-gray-500 block">50-Hamle Sayacı</span>
            <span className="font-mono-tabular text-sm font-semibold text-gray-100">
              {fenParts.halfMoveClock} / 100
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6">
            <span className="text-gray-500 block">Rok Hakları</span>
            <span className="font-mono-tabular text-sm font-semibold text-gray-100">{fenParts.castling}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6">
            <span className="text-gray-500 block">Geçerken Alma</span>
            <span className="font-mono-tabular text-sm font-semibold text-gray-100">{fenParts.enPassant}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6">
            <span className="text-gray-500 block">Hamle Numarası</span>
            <span className="font-mono-tabular text-sm font-semibold text-gray-100">{fenParts.fullMoveNumber}</span>
          </div>
        </div>
      </section>

      <hr className="border-white/8" />

      {/* FEN ve PGN Dışa Aktarım */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold text-amber-400">FEN ve PGN Kaydı</h2>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-400">Anlık FEN</span>
            <button
              type="button"
              onClick={() => handleCopy('fen', fen)}
              className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-white cursor-pointer"
            >
              {copiedField === 'fen' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedField === 'fen' ? 'Kopyalandı' : 'Kopyala'}</span>
            </button>
          </div>
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6 font-mono-tabular text-[11px] text-gray-300 break-all">
            {fen}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-400">PGN Notasyonu</span>
            {pgnText && (
              <button
                type="button"
                onClick={() => handleCopy('pgn', pgnText)}
                className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-white cursor-pointer"
              >
                {copiedField === 'pgn' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedField === 'pgn' ? 'Kopyalandı' : 'Kopyala'}</span>
              </button>
            )}
          </div>
          <div className="p-2.5 rounded-lg bg-[#12151A] border border-white/6 font-mono-tabular text-[11px] text-gray-300 break-words">
            {pgnText || 'Henüz hamle kaydedilmedi.'}
          </div>
        </div>
      </section>

      <hr className="border-white/8" />

      {/* Motor & Sistem Bilgisi */}
      <section className="space-y-2 pb-1">
        <h2 className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
          <Cpu className="w-3.5 h-3.5" />
          <span>Motor ve Çalışma Durumu</span>
        </h2>
        <div className="p-3 rounded-lg bg-[#12151A] border border-white/6 space-y-1.5 text-xs text-gray-300">
          <div className="flex items-center justify-between gap-2">
            <span className="text-gray-500">Yapay Zekâ Modeli</span>
            <span className="font-medium">CSSLab Maia-3 (5M ONNX)</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-gray-500">Motor Durumu</span>
            <span className="font-mono-tabular">
              {maiaState === 'ready'
                ? 'Hazır (WebAssembly)'
                : maiaState === 'loading'
                  ? `Yükleniyor (%${maiaProgress})`
                  : maiaState === 'fallback'
                    ? 'Yedek Minimax Etkin'
                    : 'Beklemede'}
            </span>
          </div>
          {lastEngineSource && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-500">Son Hamle Kaynağı</span>
              <span>{lastEngineSource === 'maia3' ? 'Maia-3 Sinir Ağı' : 'Yedek Minimax'}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-gray-500">Ağ Durumu</span>
            <span>{isOnline ? 'Çevrimiçi' : 'Çevrimdışı (Önbellek)'}</span>
          </div>
        </div>
      </section>
    </div>
  );
};
