import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Chess, Color, Move, PieceSymbol, Square } from 'chess.js';
import {
  RotateCcw,
  Lightbulb,
  ArrowUpDown,
  Flag,
  SlidersHorizontal,
  ChevronFirst,
  ChevronLeft,
  ChevronRight,
  ChevronLast,
  Copy,
  Check,
} from 'lucide-react';
import { MoveWdl } from 'maia3-js/web';
import { ChessBoard } from './components/ChessBoard';
import { ChessPiece } from './components/ChessPiece';
import { GameConfig, NewGameModal, TimeControlOption } from './components/NewGameModal';
import { InfoModal, InfoTopic } from './components/InfoModal';
import { SettingsModal } from './components/SettingsModal';
import { DetailedInfoPanel } from './components/DetailedInfoPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { EnrichedCandidate, maiaEngine, MaiaLoadState } from './engine/maiaEngine';
import { AppSettings, loadSettings, saveSettings } from './types/settings';
import { soundEngine } from './utils/sound';

type GameStatus = 'PLAYING' | 'GAME_OVER';
type PanelTab = 'moves' | 'details';

interface MoveRecord {
  san: string;
  uci: string;
  from: Square;
  to: Square;
  fenAfter: string;
  color: Color;
}

interface GameResult {
  winner: Color | 'draw';
  title: string;
  reason: string;
}

const PIECE_WORTH: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const STARTING_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

function parseTimeControl(tc: TimeControlOption): { initialMs: number; incrementMs: number } | null {
  if (tc === 'untimed') return null;
  const [baseSec, incSec] = tc.split('+').map(Number);
  return { initialMs: baseSec * 1000, incrementMs: incSec * 1000 };
}

function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function evaluateGameOver(chess: Chess): GameResult | null {
  if (!chess.isGameOver()) return null;
  if (chess.isCheckmate()) {
    const winner: Color = chess.turn() === 'w' ? 'b' : 'w';
    return {
      winner,
      title: winner === 'w' ? 'Beyaz Kazandı' : 'Siyah Kazandı',
      reason: 'Şah Mat',
    };
  }
  if (chess.isStalemate()) {
    return { winner: 'draw', title: 'Berabere', reason: 'Pat' };
  }
  if (chess.isThreefoldRepetition()) {
    return { winner: 'draw', title: 'Berabere', reason: 'Üçlü Konum Tekrarı' };
  }
  if (chess.isInsufficientMaterial()) {
    return { winner: 'draw', title: 'Berabere', reason: 'Yetersiz Materyal' };
  }
  return { winner: 'draw', title: 'Berabere', reason: '50 Hamle Kuralı' };
}

function computeCapturedAndMaterial(fen: string) {
  const chess = new Chess(fen);
  const board = chess.board();
  const onBoard: Record<Color, Record<PieceSymbol, number>> = {
    w: { k: 0, q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { k: 0, q: 0, r: 0, b: 0, n: 0, p: 0 },
  };

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (sq) onBoard[sq.color][sq.type] += 1;
    }
  }

  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];
  let whiteMat = 0;
  let blackMat = 0;

  (['q', 'r', 'b', 'n', 'p'] as Exclude<PieceSymbol, 'k'>[]).forEach((type) => {
    whiteMat += onBoard.w[type] * PIECE_WORTH[type];
    blackMat += onBoard.b[type] * PIECE_WORTH[type];

    const missingBlack = Math.max(0, STARTING_COUNTS[type] - onBoard.b[type]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(type);

    const missingWhite = Math.max(0, STARTING_COUNTS[type] - onBoard.w[type]);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(type);
  });

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whiteMat - blackMat,
  };
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [config, setConfig] = useState<GameConfig>(() => ({
    mode: 'bot',
    maiaElo: loadSettings().maiaElo,
    playerColor: 'w',
    timeControl: 'untimed',
    boardTheme: loadSettings().boardTheme,
  }));

  const [humanColor, setHumanColor] = useState<Color>('w');
  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [history, setHistory] = useState<MoveRecord[]>([]);
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [status, setStatus] = useState<GameStatus>('PLAYING');
  const [result, setResult] = useState<GameResult | null>(null);
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square } | null>(null);
  const [botThinking, setBotThinking] = useState<boolean>(false);
  const [maiaState, setMaiaState] = useState<MaiaLoadState>('idle');
  const [maiaProgress, setMaiaProgress] = useState<number>(0);

  const [lastWdl, setLastWdl] = useState<MoveWdl | null>(null);
  const [lastCandidates, setLastCandidates] = useState<EnrichedCandidate[]>([]);
  const [lastEngineSource, setLastEngineSource] = useState<'maia3' | 'fallback' | null>(null);
  const [winChance, setWinChance] = useState<number | null>(null);

  const [activeTab, setActiveTab] = useState<PanelTab>('moves');
  const [newGameOpen, setNewGameOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [infoTopic, setInfoTopic] = useState<InfoTopic>(null);
  const [copiedPgn, setCopiedPgn] = useState<boolean>(false);

  const [whiteTimeMs, setWhiteTimeMs] = useState<number>(0);
  const [blackTimeMs, setBlackTimeMs] = useState<number>(0);

  const historyScrollRef = useRef<HTMLDivElement | null>(null);
  const liveChess = useMemo(() => new Chess(fen), [fen]);
  const liveTurn = liveChess.turn();

  const handleSettingsChange = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
    setConfig((prev) => ({
      ...prev,
      maiaElo: next.maiaElo,
      boardTheme: next.boardTheme,
    }));
  }, []);

  useEffect(() => {
    const unsubscribe = maiaEngine.subscribe((nextState, nextProgress) => {
      setMaiaState(nextState);
      setMaiaProgress(nextProgress);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (config.mode === 'bot') {
      maiaEngine.ensureLoaded().catch(() => {});
    }
  }, [config.mode]);

  const displayedFen =
    reviewIndex === null
      ? fen
      : reviewIndex === -1
        ? new Chess().fen()
        : history[reviewIndex]?.fenAfter ?? fen;

  const displayedLastMove = useMemo(() => {
    if (reviewIndex === -1) return null;
    const idx = reviewIndex === null ? history.length - 1 : reviewIndex;
    if (idx < 0 || !history[idx]) return null;
    return { from: history[idx].from, to: history[idx].to };
  }, [history, reviewIndex]);

  const startNewGame = useCallback(
    (nextConfig: GameConfig) => {
      const resolvedHuman: Color =
        nextConfig.mode === 'local'
          ? 'w'
          : nextConfig.playerColor === 'random'
            ? Math.random() < 0.5
              ? 'w'
              : 'b'
            : nextConfig.playerColor;

      const fresh = new Chess();
      const tc = parseTimeControl(nextConfig.timeControl);

      const updatedSettings: AppSettings = {
        ...settings,
        maiaElo: nextConfig.maiaElo,
        boardTheme: nextConfig.boardTheme,
      };
      setSettings(updatedSettings);
      saveSettings(updatedSettings);

      setConfig(nextConfig);
      setHumanColor(resolvedHuman);
      setFen(fresh.fen());
      setHistory([]);
      setReviewIndex(null);
      setFlipped(nextConfig.mode === 'bot' && resolvedHuman === 'b');
      setStatus('PLAYING');
      setResult(null);
      setHintMove(null);
      setBotThinking(false);
      setLastWdl(null);
      setLastCandidates([]);
      setWinChance(null);
      setWhiteTimeMs(tc ? tc.initialMs : 0);
      setBlackTimeMs(tc ? tc.initialMs : 0);
      setNewGameOpen(false);
    },
    [settings],
  );

  const commitMove = useCallback(
    (from: Square, to: Square, promotion: PieceSymbol = 'q'): boolean => {
      if (status !== 'PLAYING' || reviewIndex !== null) return false;

      const nextChess = new Chess(fen);
      let move: Move;
      try {
        move = nextChess.move({ from, to, promotion });
      } catch {
        if (settings.soundMove) soundEngine.play('illegal');
        return false;
      }

      const tc = parseTimeControl(config.timeControl);
      if (tc && history.length > 0) {
        if (move.color === 'w') {
          setWhiteTimeMs((prev) => prev + tc.incrementMs);
        } else {
          setBlackTimeMs((prev) => prev + tc.incrementMs);
        }
      }

      const nextRecord: MoveRecord = {
        san: move.san,
        uci: `${move.from}${move.to}${move.promotion ?? ''}`,
        from: move.from,
        to: move.to,
        fenAfter: nextChess.fen(),
        color: move.color,
      };

      setFen(nextChess.fen());
      setHistory((prev) => [...prev, nextRecord]);
      setHintMove(null);

      if (config.mode === 'local' && settings.autoFlipLocal && !nextChess.isGameOver()) {
        setFlipped(nextChess.turn() === 'b');
      }

      const gameOver = evaluateGameOver(nextChess);
      if (gameOver) {
        setStatus('GAME_OVER');
        setResult(gameOver);
        if (settings.soundAlerts) soundEngine.play('gameover');
      } else if (nextChess.inCheck()) {
        if (settings.soundAlerts) soundEngine.play('check');
      } else if (move.isKingsideCastle() || move.isQueensideCastle()) {
        if (settings.soundMove) soundEngine.play('castle');
      } else if (move.isCapture()) {
        if (settings.soundMove) soundEngine.play('capture');
      } else {
        if (settings.soundMove) soundEngine.play('move');
      }

      return true;
    },
    [
      config.mode,
      config.timeControl,
      fen,
      history.length,
      reviewIndex,
      settings.autoFlipLocal,
      settings.soundAlerts,
      settings.soundMove,
      status,
    ],
  );

  useEffect(() => {
    if (status !== 'PLAYING') return;
    if (config.mode !== 'bot') return;
    if (liveTurn === humanColor) return;

    let cancelled = false;
    setBotThinking(true);

    const timer = window.setTimeout(async () => {
      const priorMoves = history.map((m) => m.uci);
      const prediction = await maiaEngine.predictMove({
        fen,
        priorMoves,
        elo: settings.maiaElo,
        temperature: settings.temperature,
        topK: 5,
      });

      if (cancelled) return;
      setBotThinking(false);

      if (prediction) {
        setLastWdl(prediction.wdl);
        setLastCandidates(prediction.candidates);
        setLastEngineSource(prediction.engineSource);
        if (prediction.winProbability !== null) {
          setWinChance(Math.round((1 - prediction.winProbability) * 100));
        }
        commitMove(prediction.from, prediction.to, prediction.promotion ?? 'q');
      }
    }, settings.botDelayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setBotThinking(false);
    };
  }, [
    commitMove,
    config.mode,
    fen,
    history,
    humanColor,
    liveTurn,
    settings.botDelayMs,
    settings.maiaElo,
    settings.temperature,
    status,
  ]);

  useEffect(() => {
    if (status !== 'PLAYING') return;
    if (config.timeControl === 'untimed') return;
    if (history.length === 0) return;

    const interval = window.setInterval(() => {
      if (liveTurn === 'w') {
        setWhiteTimeMs((prev) => {
          if (prev <= 100) {
            setStatus('GAME_OVER');
            setResult({ winner: 'b', title: 'Siyah Kazandı', reason: 'Süre Doldu' });
            if (settings.soundAlerts) soundEngine.play('gameover');
            return 0;
          }
          return prev - 100;
        });
      } else {
        setBlackTimeMs((prev) => {
          if (prev <= 100) {
            setStatus('GAME_OVER');
            setResult({ winner: 'w', title: 'Beyaz Kazandı', reason: 'Süre Doldu' });
            if (settings.soundAlerts) soundEngine.play('gameover');
            return 0;
          }
          return prev - 100;
        });
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [config.timeControl, history.length, liveTurn, settings.soundAlerts, status]);

  useEffect(() => {
    if (historyScrollRef.current && reviewIndex === null && activeTab === 'moves') {
      historyScrollRef.current.scrollTop = historyScrollRef.current.scrollHeight;
    }
  }, [activeTab, history.length, reviewIndex]);

  const handleUndo = () => {
    if (history.length === 0 || botThinking) return;
    const stepsBack = config.mode === 'bot' && liveTurn === humanColor && history.length >= 2 ? 2 : 1;
    const targetCount = Math.max(0, history.length - stepsBack);
    const nextHistory = history.slice(0, targetCount);
    const nextFen = targetCount === 0 ? new Chess().fen() : nextHistory[targetCount - 1].fenAfter;

    setHistory(nextHistory);
    setFen(nextFen);
    setReviewIndex(null);
    setHintMove(null);
    setStatus('PLAYING');
    setResult(null);
  };

  const handleHint = async () => {
    if (status !== 'PLAYING' || reviewIndex !== null || botThinking) return;
    const priorMoves = history.map((m) => m.uci);
    const best = await maiaEngine.predictMove({
      fen,
      priorMoves,
      elo: 2200,
      temperature: 0,
      topK: 5,
    });
    if (best) {
      setHintMove({ from: best.from, to: best.to });
      setLastWdl(best.wdl);
      setLastCandidates(best.candidates);
      setLastEngineSource(best.engineSource);
    }
  };

  const handleResign = () => {
    if (status !== 'PLAYING') return;
    const resigningColor: Color = config.mode === 'bot' ? humanColor : liveTurn;
    const winner: Color = resigningColor === 'w' ? 'b' : 'w';
    setStatus('GAME_OVER');
    setResult({
      winner,
      title: winner === 'w' ? 'Beyaz Kazandı' : 'Siyah Kazandı',
      reason: 'Terk',
    });
    if (settings.soundAlerts) soundEngine.play('gameover');
  };

  const pgnText = useMemo(() => {
    const pairs: string[] = [];
    for (let i = 0; i < history.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const wMove = history[i]?.san ?? '';
      const bMove = history[i + 1]?.san ?? '';
      pairs.push(bMove ? `${num}. ${wMove} ${bMove}` : `${num}. ${wMove}`);
    }
    return pairs.join(' ');
  }, [history]);

  const handleCopyPgn = () => {
    if (navigator.clipboard && pgnText) {
      navigator.clipboard.writeText(pgnText).then(() => {
        setCopiedPgn(true);
        window.setTimeout(() => setCopiedPgn(false), 1800);
      });
    }
  };

  const material = useMemo(() => computeCapturedAndMaterial(displayedFen), [displayedFen]);

  const movePairs = useMemo(() => {
    const rows: { number: number; white?: MoveRecord & { idx: number }; black?: MoveRecord & { idx: number } }[] = [];
    for (let i = 0; i < history.length; i += 2) {
      rows.push({
        number: Math.floor(i / 2) + 1,
        white: { ...history[i], idx: i },
        black: history[i + 1] ? { ...history[i + 1], idx: i + 1 } : undefined,
      });
    }
    return rows;
  }, [history]);

  const topColor: Color = flipped ? 'w' : 'b';
  const bottomColor: Color = flipped ? 'b' : 'w';

  const getPlayerLabel = (c: Color) => {
    if (config.mode === 'local') return c === 'w' ? 'Beyaz' : 'Siyah';
    if (c === humanColor) return 'Sen';
    return 'Bilgisayar';
  };

  const isBoardInteractive =
    status === 'PLAYING' &&
    reviewIndex === null &&
    !botThinking &&
    (config.mode === 'local' || liveTurn === humanColor);

  const playerColorLimit = config.mode === 'bot' ? humanColor : null;

  const statusText = useMemo(() => {
    if (result) return `${result.title} · ${result.reason}`;
    if (reviewIndex !== null) {
      return reviewIndex === -1
        ? 'Başlangıç Konumu'
        : `${Math.floor(reviewIndex / 2) + 1}. Hamle`;
    }
    if (botThinking) {
      if (maiaState === 'loading') {
        return `Hazırlanıyor (%${maiaProgress})...`;
      }
      return 'Düşünüyor...';
    }
    const turnName = liveTurn === 'w' ? 'Sıra Beyazda' : 'Sıra Siyahta';
    const checkSuffix = liveChess.inCheck() ? ' · Şah' : '';
    return `${turnName}${checkSuffix}`;
  }, [botThinking, liveChess, liveTurn, maiaProgress, maiaState, result, reviewIndex]);

  const renderPlayerBar = (side: Color) => {
    const isTurn = status === 'PLAYING' && liveTurn === side && reviewIndex === null;
    const captured = side === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = side === 'w' ? material.whiteAdvantage : -material.whiteAdvantage;
    const clockMs = side === 'w' ? whiteTimeMs : blackTimeMs;
    const showClock = config.timeControl !== 'untimed';

    return (
      <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#1C2129] border border-white/8">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#262C36] border border-white/10 p-1 shrink-0">
            <ChessPiece type="k" color={side} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-100 truncate">
                {getPlayerLabel(side)}
              </span>
              {isTurn && (
                <span className="text-xs font-medium text-amber-400 whitespace-nowrap">
                  Sırada
                </span>
              )}
            </div>
            {(captured.length > 0 || adv > 0) && (
              <div className="flex items-center gap-1 mt-0.5">
                {captured.map((p, idx) => (
                  <div key={`${p}-${idx}`} className="w-4 h-4 opacity-90">
                    <ChessPiece type={p} color={side === 'w' ? 'b' : 'w'} />
                  </div>
                ))}
                {adv > 0 && (
                  <span className="text-xs font-mono-tabular text-gray-400 ml-1">+{adv}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {showClock && (
          <div
            className={`px-3 py-1 rounded-lg font-mono-tabular text-base font-semibold shrink-0 border ${
              isTurn
                ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                : 'bg-[#12151A] text-gray-300 border-white/8'
            }`}
          >
            {formatClock(clockMs)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#12151A] text-gray-100">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-white/8 bg-[#12151A]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setReviewIndex(null);
            }}
            className="font-display text-2xl font-bold tracking-tight text-gray-100 whitespace-nowrap shrink-0"
          >
            Satranç
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-400">
            <button
              type="button"
              onClick={() => setReviewIndex(null)}
              className="hover:text-gray-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Oyna
            </button>
            <button
              type="button"
              onClick={() => setInfoTopic('rules')}
              className="hover:text-gray-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kurallar
            </button>
            <button
              type="button"
              onClick={() => setInfoTopic('notation')}
              className="hover:text-gray-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Notasyon
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="hover:text-gray-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ayarlar
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setNewGameOpen(true)}
              className="min-h-[40px] px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Yeni Oyun
            </button>
          </div>
        </div>
      </header>

      {/* Main Chess Arena */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-7">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,600px)_1fr] gap-5 lg:gap-8 items-start justify-center">
          {/* Board Column */}
          <div className="flex flex-col gap-2.5 w-full max-w-[600px] mx-auto lg:mx-0">
            {renderPlayerBar(topColor)}

            <div className="relative">
              <ChessBoard
                fen={displayedFen}
                flipped={flipped}
                interactive={isBoardInteractive}
                playerColorLimit={playerColorLimit}
                lastMove={displayedLastMove}
                hintMove={reviewIndex === null ? hintMove : null}
                theme={settings.boardTheme}
                showCoordinates={settings.showCoordinates}
                showLegalMoves={settings.showLegalMoves}
                showLastMove={settings.showLastMove}
                autoQueen={settings.autoQueen}
                onMove={commitMove}
              />

              {status === 'GAME_OVER' && result && reviewIndex === null && (
                <div className="mt-3 flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-[#1C2129] border border-amber-400/35">
                  <div>
                    <p className="font-display text-lg font-semibold text-gray-100">{result.title}</p>
                    <p className="text-xs text-gray-400">{result.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startNewGame(config)}
                    className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Tekrar Oyna
                  </button>
                </div>
              )}
            </div>

            {renderPlayerBar(bottomColor)}

            {/* Mobile Quick Action Bar */}
            <div className="grid grid-cols-5 gap-1 p-1.5 rounded-xl bg-[#1C2129] border border-white/8 lg:hidden">
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0 || botThinking}
                className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-gray-300 active:bg-white/10 disabled:opacity-35 disabled:pointer-events-none"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Geri Al</span>
              </button>
              <button
                type="button"
                onClick={handleHint}
                disabled={status !== 'PLAYING' || reviewIndex !== null || botThinking}
                className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-gray-300 active:bg-white/10 disabled:opacity-35 disabled:pointer-events-none"
              >
                <Lightbulb className="w-4 h-4" />
                <span>İpucu</span>
              </button>
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-gray-300 active:bg-white/10"
              >
                <ArrowUpDown className="w-4 h-4" />
                <span>Çevir</span>
              </button>
              <button
                type="button"
                onClick={handleResign}
                disabled={status !== 'PLAYING'}
                className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-gray-300 active:bg-red-500/15 disabled:opacity-35 disabled:pointer-events-none"
              >
                <Flag className="w-4 h-4" />
                <span>Pes Et</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-gray-300 active:bg-white/10"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Ayarlar</span>
              </button>
            </div>
          </div>

          {/* Side / Bottom Panel: Simple Moves by default + Detailed Info Tab */}
          <aside className="flex flex-col bg-[#1C2129] border border-white/8 rounded-xl overflow-hidden lg:min-h-[600px]">
            {/* Clean Status & Segmented Tab Switch */}
            <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-base font-semibold text-gray-100 truncate">{statusText}</h1>
                {settings.showWinChanceInHeader && winChance !== null && config.mode === 'bot' && (
                  <p className="text-xs font-mono-tabular text-gray-400 mt-0.5">
                    Tahmini şans: %{winChance}
                  </p>
                )}
              </div>

              {reviewIndex !== null ? (
                <button
                  type="button"
                  onClick={() => setReviewIndex(null)}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Canlıya Dön
                </button>
              ) : (
                <div className="flex items-center gap-1 p-1 bg-[#12151A] rounded-lg border border-white/6 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('moves')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === 'moves'
                        ? 'bg-[#262C36] text-white shadow-sm'
                        : 'text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    Hamleler
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('details')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === 'details'
                        ? 'bg-[#262C36] text-white shadow-sm'
                        : 'text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    Ayrıntılı Bilgi
                  </button>
                </div>
              )}
            </div>

            {/* Subtle model download progress only while downloading */}
            {config.mode === 'bot' && maiaState === 'loading' && (
              <div className="px-5 py-2 border-b border-white/8 bg-[#171B22]">
                <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                  <span>Motor hazırlanıyor</span>
                  <span className="font-mono-tabular">%{maiaProgress}</span>
                </div>
                <div className="w-full h-1 bg-[#12151A] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${Math.max(6, maiaProgress)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Desktop Action Toolbar */}
            <div className="hidden lg:grid px-4 py-2.5 border-b border-white/8 grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0 || botThinking}
                className="min-h-[42px] flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                title="Son hamleyi geri al"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Geri Al</span>
              </button>

              <button
                type="button"
                onClick={handleHint}
                disabled={status !== 'PLAYING' || reviewIndex !== null || botThinking}
                className="min-h-[42px] flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                title="Hamle öner"
              >
                <Lightbulb className="w-4 h-4" />
                <span>İpucu</span>
              </button>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="min-h-[42px] flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                title="Tahtayı çevir"
              >
                <ArrowUpDown className="w-4 h-4" />
                <span>Çevir</span>
              </button>

              <button
                type="button"
                onClick={handleResign}
                disabled={status !== 'PLAYING'}
                className="min-h-[42px] flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-xs font-medium text-gray-300 hover:text-red-300 hover:bg-red-500/10 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                title="Pes et"
              >
                <Flag className="w-4 h-4" />
                <span>Pes Et</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="min-h-[42px] flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                title="Ayrıntılı ayarlar"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Ayarlar</span>
              </button>
            </div>

            {activeTab === 'moves' ? (
              <>
                <div className="px-5 py-2.5 border-b border-white/8 flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-400">Hamle Geçmişi</span>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyPgn}
                      className="flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-gray-100 transition-colors cursor-pointer"
                    >
                      {copiedPgn ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedPgn ? 'Kopyalandı' : 'PGN Kopyala'}</span>
                    </button>
                  )}
                </div>

                <div
                  ref={historyScrollRef}
                  className="flex-1 overflow-y-auto px-4 py-3 max-h-[260px] lg:max-h-[380px]"
                >
                  {movePairs.length === 0 ? (
                    <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center px-4">
                      <p className="text-sm text-gray-400">Henüz hamle yapılmadı.</p>
                      <p className="text-xs text-gray-500 mt-1">
                        Taşlara dokunarak veya sürükleyerek başlayın.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {movePairs.map((pair) => (
                        <div
                          key={pair.number}
                          className="grid grid-cols-[40px_1fr_1fr] items-center gap-1 text-sm font-mono-tabular"
                        >
                          <span className="text-gray-500 text-xs pl-2">{pair.number}.</span>
                          {pair.white && (
                            <button
                              type="button"
                              onClick={() =>
                                setReviewIndex(
                                  pair.white!.idx === history.length - 1 ? null : pair.white!.idx,
                                )
                              }
                              className={`min-h-[36px] text-left px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                                (reviewIndex === null && pair.white.idx === history.length - 1) ||
                                reviewIndex === pair.white.idx
                                  ? 'bg-amber-400/20 text-amber-300 font-semibold'
                                  : 'text-gray-200 hover:bg-white/5'
                              }`}
                            >
                              {pair.white.san}
                            </button>
                          )}
                          {pair.black ? (
                            <button
                              type="button"
                              onClick={() =>
                                setReviewIndex(
                                  pair.black!.idx === history.length - 1 ? null : pair.black!.idx,
                                )
                              }
                              className={`min-h-[36px] text-left px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                                (reviewIndex === null && pair.black.idx === history.length - 1) ||
                                reviewIndex === pair.black.idx
                                  ? 'bg-amber-400/20 text-amber-300 font-semibold'
                                  : 'text-gray-200 hover:bg-white/5'
                              }`}
                            >
                              {pair.black.san}
                            </button>
                          ) : (
                            <span />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="px-4 py-2.5 border-t border-white/8 bg-[#171B22] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={history.length === 0 || reviewIndex === -1}
                      onClick={() => setReviewIndex(-1)}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      aria-label="İlk konum"
                    >
                      <ChevronFirst className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={history.length === 0 || reviewIndex === -1}
                      onClick={() => {
                        if (reviewIndex === null) {
                          setReviewIndex(history.length >= 2 ? history.length - 2 : -1);
                        } else {
                          setReviewIndex(reviewIndex <= 0 ? -1 : reviewIndex - 1);
                        }
                      }}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      aria-label="Önceki hamle"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={reviewIndex === null}
                      onClick={() => {
                        if (reviewIndex === null) return;
                        if (reviewIndex + 1 >= history.length - 1) {
                          setReviewIndex(null);
                        } else {
                          setReviewIndex(reviewIndex + 1);
                        }
                      }}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      aria-label="Sonraki hamle"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={reviewIndex === null}
                      onClick={() => setReviewIndex(null)}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      aria-label="Son hamle"
                    >
                      <ChevronLast className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-gray-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Ayarlar
                  </button>
                </div>
              </>
            ) : (
              <DetailedInfoPanel
                fen={displayedFen}
                pgnText={pgnText}
                priorMoves={history.map((m) => m.uci)}
                moveCount={history.length}
                maiaElo={settings.maiaElo}
                maiaState={maiaState}
                maiaProgress={maiaProgress}
                lastWdl={lastWdl}
                lastCandidates={lastCandidates}
                lastEngineSource={lastEngineSource}
                onHighlightMove={(from, to) => setHintMove({ from, to })}
              />
            )}
          </aside>
        </div>

        {/* Compact Mobile Footer Links */}
        <div className="mt-4 flex md:hidden items-center justify-center gap-6 text-xs text-gray-400">
          <button type="button" onClick={() => setInfoTopic('rules')} className="py-2 hover:text-gray-200">
            Kurallar
          </button>
          <button type="button" onClick={() => setInfoTopic('notation')} className="py-2 hover:text-gray-200">
            Notasyon
          </button>
          <button type="button" onClick={() => setInfoTopic('license')} className="py-2 hover:text-gray-200">
            Lisans
          </button>
        </div>
      </main>

      <NewGameModal
        open={newGameOpen}
        currentConfig={config}
        onClose={() => setNewGameOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
        onStart={startNewGame}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onChange={handleSettingsChange}
        onClose={() => setSettingsOpen(false)}
      />

      <InfoModal topic={infoTopic} onClose={() => setInfoTopic(null)} />
      <OfflineIndicator />
    </div>
  );
}

export default App;
