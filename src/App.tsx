import { lazy, Suspense, useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  Handshake,
  Users,
  ArrowRight,
  MessageCircle,
  Share2,
  Home,
  Gamepad2,
  User as UserIcon,
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { MoveWdl } from 'maia3-js/web';
import { BoardThemeProvider, ChessBoard } from './components/ChessBoard';
import { ChessPiece, PieceSetProvider } from './components/ChessPiece';
import type { GameConfig, TimeControlOption } from './components/NewGameModal';
import type { InfoTopic } from './components/InfoModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { FullscreenButton } from './components/FullscreenButton';
import { HomeView } from './components/HomeView';
import { InviteToast } from './components/InviteToast';
import { PlayerClock } from './components/PlayerClock';

const NewGameModal = lazy(() =>
  import('./components/NewGameModal').then((m) => ({ default: m.NewGameModal })),
);
const InfoModal = lazy(() =>
  import('./components/InfoModal').then((m) => ({ default: m.InfoModal })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const DetailedInfoPanel = lazy(() =>
  import('./components/DetailedInfoPanel').then((m) => ({ default: m.DetailedInfoPanel })),
);
const FriendsPanel = lazy(() =>
  import('./components/FriendsPanel').then((m) => ({ default: m.FriendsPanel })),
);
const AuthModal = lazy(() =>
  import('./components/AuthPanel').then((m) => ({ default: m.AuthModal })),
);
const MyGamesView = lazy(() =>
  import('./components/MyGamesView').then((m) => ({ default: m.MyGamesView })),
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView })),
);
const OnlineChatPanel = lazy(() =>
  import('./components/OnlineChatPanel').then((m) => ({ default: m.OnlineChatPanel })),
);
import { useAuth } from './contexts/AuthContext';
import { db, OperationType, reportFirestoreError } from './firebase';
import {
  cancelWaitingRoom,
  claimTimeoutOnline,
  closeAbandonedOnlineGame,
  getOnlineAbandonState,
  joinOnlineRoom,
  offerDrawOnline,
  recordGlobalGamePlayed,
  requestOrAcceptRematch,
  resignOnline,
  respondDrawOnline,
  sanitizeDisplayName,
  submitOnlineMove,
} from './services/onlineService';
import {
  FriendEntry,
  GameMessageDoc,
  isProfileOnline,
  OnlineGameDoc,
  PublicProfile,
} from './types/online';
import {
  LocalGameResult,
  LocalGameSlot,
  MoveRecord,
  PlayerStatsSummary,
} from './types/localGames';
import { EnrichedCandidate, maiaEngine, MaiaLoadState } from './engine/maiaEngine';
import { AppSettings, loadSettings, saveSettings } from './types/settings';
import { CapturedGroup, computeCapturedSummary } from './utils/captured';
import {
  buildUnifiedActiveGames,
  computeOnlineStats,
  createLocalGameId,
  deleteLocalGame,
  loadGuestDisplayName,
  loadLocalGames,
  loadLocalStats,
  mergeStats,
  recordLocalBotResult,
  saveGuestDisplayName,
  UnifiedGameCardItem,
  upsertLocalGame,
} from './utils/localGamesStorage';
import { formatShortDateTime } from './utils/dateTime';
import { showAppNotification } from './utils/notifications';
import { soundEngine } from './utils/sound';

type AppScreen = 'home' | 'games' | 'friends' | 'profile' | 'play';
type GameStatus = 'PLAYING' | 'GAME_OVER';
type PanelTab = 'moves' | 'chat' | 'details';
type GameResult = LocalGameResult;

const PIECE_NAMES_TR: Record<PieceSymbol, string> = {
  p: 'Piyon',
  n: 'At',
  b: 'Fil',
  r: 'Kale',
  q: 'Vezir',
  k: 'Şah',
};

function parseTimeControl(tc: TimeControlOption): { initialMs: number; incrementMs: number } | null {
  if (tc === 'untimed') return null;
  const [baseSec, incSec] = tc.split('+').map(Number);
  return { initialMs: baseSec * 1000, incrementMs: incSec * 1000 };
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

function replayMoveStrings(moveEntries: string[]): MoveRecord[] {
  const chess = new Chess();
  const records: MoveRecord[] = [];
  for (const entry of moveEntries) {
    const [uci] = entry.split('|');
    if (!uci || uci.length < 4) continue;
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const promotion = uci.length > 4 ? (uci.slice(4, 5) as PieceSymbol) : undefined;
    try {
      const m = chess.move({ from, to, promotion });
      records.push({
        san: m.san,
        uci,
        from: m.from,
        to: m.to,
        fenAfter: chess.fen(),
        color: m.color,
        piece: m.piece,
        captured: m.captured,
      });
    } catch {
      break;
    }
  }
  return records;
}

function getRoomCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('oda')?.trim();
    return code && /^[a-zA-Z0-9_-]+$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

function setRoomCodeInUrl(code: string | null) {
  try {
    const url = new URL(window.location.href);
    if (code) {
      url.searchParams.set('oda', code);
    } else {
      url.searchParams.delete('oda');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore history errors
  }
}

function hasAutostartInUrl(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

export function App() {
  const {
    user,
    profile,
    cachedProfile,
    authHint,
    authReady,
    friends,
    incomingRequests,
    incomingInvites,
    myOnlineGames,
    syncReady,
    isFriendOnline,
  } = useAuth();

  const [screen, setScreen] = useState<AppScreen>(() => (hasAutostartInUrl() ? 'play' : 'home'));
  const [localGames, setLocalGames] = useState<LocalGameSlot[]>(() => loadLocalGames());
  const localGamesRef = useRef<LocalGameSlot[]>(localGames);
  const [localStats, setLocalStats] = useState<PlayerStatsSummary>(() => loadLocalStats());
  const [guestName, setGuestName] = useState<string>(() => loadGuestDisplayName());
  const [activeLocalGameId, setActiveLocalGameId] = useState<string | null>(null);
  const activeLocalCreatedAtRef = useRef<number>(Date.now());
  const [localStartedAtMs, setLocalStartedAtMs] = useState<number>(() => Date.now());
  const [localEndedAtMs, setLocalEndedAtMs] = useState<number | null>(null);
  const [lastLocalMoveAtMs, setLastLocalMoveAtMs] = useState<number | null>(null);
  const whiteTimeMsRef = useRef<number>(0);
  const blackTimeMsRef = useRef<number>(0);
  const clockListenersRef = useRef(new Set<() => void>());

  const subscribeClock = useCallback((listener: () => void) => {
    clockListenersRef.current.add(listener);
    return () => {
      clockListenersRef.current.delete(listener);
    };
  }, []);

  const notifyClockListeners = useCallback(() => {
    clockListenersRef.current.forEach((listener) => listener());
  }, []);

  const getWhiteTimeMs = useCallback(() => whiteTimeMsRef.current, []);
  const getBlackTimeMs = useCallback(() => blackTimeMsRef.current, []);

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
  const [lastAnalysisFen, setLastAnalysisFen] = useState<string | null>(null);
  const [lastEngineSource, setLastEngineSource] = useState<'maia3' | 'fallback' | null>(null);
  const [winChance, setWinChance] = useState<number | null>(null);

  const [activeTab, setActiveTab] = useState<PanelTab>('moves');
  const [newGameOpen, setNewGameOpen] = useState<boolean>(false);
  const [inviteFriendTarget, setInviteFriendTarget] = useState<FriendEntry | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [infoTopic, setInfoTopic] = useState<InfoTopic>(null);

  // Online multiplayer state
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(() => getRoomCodeFromUrl());
  const [onlineJoinError, setOnlineJoinError] = useState<string | null>(null);
  const [onlineGameId, setOnlineGameId] = useState<string | null>(null);
  const [onlineGame, setOnlineGame] = useState<OnlineGameDoc | null>(null);
  const [opponentProfile, setOpponentProfile] = useState<PublicProfile | null>(null);
  const [chatMessages, setChatMessages] = useState<GameMessageDoc[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [copiedRoomLink, setCopiedRoomLink] = useState<boolean>(false);
  const [copiedAppLink, setCopiedAppLink] = useState<boolean>(false);
  const [shareOpen, setShareOpen] = useState<boolean>(false);
  const [rematchBusy, setRematchBusy] = useState<boolean>(false);

  const prevOnlineMovesLenRef = useRef<number>(0);
  const prevOnlineStatusRef = useRef<string | null>(null);
  const prevChatLenRef = useRef<number>(0);
  const timeoutClaimedForRef = useRef<string | null>(null);
  const autoExpiredGamesRef = useRef<Set<string>>(new Set());
  const activeTabRef = useRef<PanelTab>(activeTab);
  const settingsRef = useRef<AppSettings>(settings);
  const screenRef = useRef<AppScreen>(screen);
  const configModeRef = useRef<GameConfig['mode']>(config.mode);
  const onlineGameIdRef = useRef<string | null>(onlineGameId);
  const myOnlineGamesRef = useRef<OnlineGameDoc[]>(myOnlineGames);
  const onlineGameRef = useRef<OnlineGameDoc | null>(onlineGame);

  const reqInitUidRef = useRef<string | null>(null);
  const seenReqIdsRef = useRef<Set<string>>(new Set());
  const inviteInitUidRef = useRef<string | null>(null);
  const seenInviteIdsRef = useRef<Set<string>>(new Set());
  const gamesInitUidRef = useRef<string | null>(null);
  const prevGameStatesRef = useRef<
    Map<string, { status: OnlineGameDoc['status']; turn: Color; movesLen: number }>
  >(new Map());

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    configModeRef.current = config.mode;
  }, [config.mode]);

  useEffect(() => {
    onlineGameIdRef.current = onlineGameId;
  }, [onlineGameId]);

  useEffect(() => {
    myOnlineGamesRef.current = myOnlineGames;
  }, [myOnlineGames]);

  useEffect(() => {
    onlineGameRef.current = onlineGame;
  }, [onlineGame]);

  useEffect(() => {
    localGamesRef.current = localGames;
  }, [localGames]);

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
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_r')) {
        url.searchParams.delete('_r');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore history errors
    }
  }, []);

  useEffect(() => {
    const unsubscribe = maiaEngine.subscribe((nextState, nextProgress) => {
      setMaiaState(nextState);
      setMaiaProgress(nextProgress);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (screen === 'play' && config.mode === 'bot') {
      maiaEngine.ensureLoaded().catch(() => {});
    }
  }, [config.mode, screen]);

  const enterOnlineGame = useCallback(
    (gameId: string, tc: TimeControlOption, initialGame?: OnlineGameDoc | null) => {
      const resolvedGame =
        initialGame ??
        myOnlineGamesRef.current.find((g) => g.id === gameId) ??
        (onlineGameRef.current?.id === gameId ? onlineGameRef.current : null);

      setActiveLocalGameId(null);
      setOnlineGameId(gameId);
      setOnlineGame(resolvedGame);
      if (!resolvedGame || onlineGameRef.current?.id !== gameId) {
        setOpponentProfile(null);
        setChatMessages([]);
        setUnreadChatCount(0);
        prevChatLenRef.current = 0;
      }
      setReviewIndex(null);
      setHintMove(null);
      setBotThinking(false);
      setOnlineJoinError(null);
      setPendingRoomCode(null);
      prevOnlineMovesLenRef.current = resolvedGame?.moves.length ?? 0;
      prevOnlineStatusRef.current = resolvedGame?.status ?? null;
      timeoutClaimedForRef.current = null;

      if (resolvedGame && profile) {
        const myColor: Color = resolvedGame.whiteUid === profile.uid ? 'w' : 'b';
        setHumanColor(myColor);
        setFlipped(myColor === 'b');
      }

      setRoomCodeInUrl(gameId);
      setConfig((prev) => ({
        ...prev,
        mode: 'online',
        timeControl: resolvedGame?.timeControl ?? tc,
      }));
      setScreen('play');
    },
    [profile],
  );

  // Auto-join room from URL ?oda=... once authenticated
  useEffect(() => {
    if (!authReady || !pendingRoomCode || !user || !profile) return;

    let cancelled = false;
    joinOnlineRoom(pendingRoomCode, profile)
      .then((joined) => {
        if (cancelled) return;
        enterOnlineGame(joined.id, joined.timeControl, joined);
      })
      .catch((err) => {
        if (cancelled) return;
        setOnlineJoinError(err instanceof Error ? err.message : 'Odaya katılınamadı.');
        setPendingRoomCode(null);
        setRoomCodeInUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, enterOnlineGame, pendingRoomCode, profile, user]);

  // Subscribe to active online game document whenever actively viewing the play screen
  useEffect(() => {
    if (screen !== 'play' || config.mode !== 'online' || !onlineGameId || !user || !profile) {
      return;
    }

    const path = `games/${onlineGameId}`;
    const unsubscribe = onSnapshot(
      doc(db, 'games', onlineGameId),
      (snap) => {
        if (!snap.exists()) {
          setOnlineJoinError('Oyun odası bulunamadı.');
          return;
        }
        const data = { id: snap.id, ...(snap.data() as Omit<OnlineGameDoc, 'id'>) };
        setOnlineGame(data);

        const myColor: Color = data.whiteUid === profile.uid ? 'w' : 'b';
        setHumanColor(myColor);
        setConfig((prev) =>
          prev.timeControl === data.timeControl ? prev : { ...prev, timeControl: data.timeControl },
        );

        // Set board orientation automatically when room first loads or flips seat
        if (prevOnlineStatusRef.current === null) {
          setFlipped(myColor === 'b');
        }

        // Sound effects on opponent moves or remote status changes
        const prevLen = prevOnlineMovesLenRef.current;
        if (data.moves.length > prevLen && prevLen >= 0 && prevOnlineStatusRef.current !== null) {
          const lastEntry = data.moves[data.moves.length - 1];
          const c = new Chess(data.fen);
          if (data.status === 'finished') {
            if (settings.soundAlerts) soundEngine.play('gameover');
          } else if (c.inCheck()) {
            if (settings.soundAlerts) soundEngine.play('check');
          } else if (lastEntry?.includes('O-O')) {
            if (settings.soundMove) soundEngine.play('castle');
          } else if (lastEntry?.includes('x')) {
            if (settings.soundMove) soundEngine.play('capture');
          } else if (data.turn === myColor) {
            if (settings.soundMove) soundEngine.play('move');
          }
        } else if (
          prevOnlineStatusRef.current === 'playing' &&
          data.status === 'finished' &&
          settings.soundAlerts
        ) {
          soundEngine.play('gameover');
        }

        prevOnlineMovesLenRef.current = data.moves.length;
        prevOnlineStatusRef.current = data.status;

        // Auto-follow rematch room when opponent creates it
        if (
          data.status === 'finished' &&
          data.rematchGameId &&
          data.rematchGameId !== onlineGameId
        ) {
          joinOnlineRoom(data.rematchGameId, profile)
            .then((nextGame) => {
              enterOnlineGame(nextGame.id, nextGame.timeControl, nextGame);
            })
            .catch(() => {});
        }
      },
      (error) => {
        reportFirestoreError(error, OperationType.GET, path);
        setOnlineJoinError('Bu oyun odasına erişilemiyor.');
      },
    );

    return unsubscribe;
  }, [
    config.mode,
    enterOnlineGame,
    onlineGameId,
    profile,
    screen,
    settings.soundAlerts,
    settings.soundMove,
    user,
  ]);

  // Subscribe to opponent's public profile for real-time online status indicator
  const opponentUid = useMemo(() => {
    if (!onlineGame || !profile) return null;
    if (onlineGame.whiteUid === profile.uid) return onlineGame.blackUid || null;
    if (onlineGame.blackUid === profile.uid) return onlineGame.whiteUid || null;
    return null;
  }, [onlineGame, profile]);

  useEffect(() => {
    if (screen !== 'play' || config.mode !== 'online' || !opponentUid || !user) {
      setOpponentProfile(null);
      return;
    }

    const path = `publicProfiles/${opponentUid}`;
    return onSnapshot(
      doc(db, 'publicProfiles', opponentUid),
      (snap) => {
        if (snap.exists()) {
          setOpponentProfile(snap.data() as PublicProfile);
        }
      },
      (error) => reportFirestoreError(error, OperationType.GET, path),
    );
  }, [config.mode, opponentUid, screen, user]);

  // Subscribe to in-match quick chat messages
  const activeOnlineChatGameId = onlineGame?.id ?? null;
  const activeOnlineWhiteUid = onlineGame?.whiteUid ?? '';
  const activeOnlineBlackUid = onlineGame?.blackUid ?? '';
  useEffect(() => {
    if (
      screen !== 'play' ||
      config.mode !== 'online' ||
      !activeOnlineChatGameId ||
      !profile ||
      !activeOnlineWhiteUid ||
      !activeOnlineBlackUid
    ) {
      return;
    }

    const seatField = activeOnlineWhiteUid === profile.uid ? 'whiteUid' : 'blackUid';
    const path = `games/${activeOnlineChatGameId}/messages`;
    const q = query(
      collection(db, 'games', activeOnlineChatGameId, 'messages'),
      where(seatField, '==', profile.uid),
      limit(100),
    );

    let isInitialChatSnapshot = true;

    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GameMessageDoc, 'id'>),
        }));
        list.sort(
          (a, b) =>
            (a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER) -
            (b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER),
        );
        setChatMessages(list);

        if (isInitialChatSnapshot) {
          isInitialChatSnapshot = false;
          prevChatLenRef.current = list.length;
          return;
        }

        if (list.length > prevChatLenRef.current) {
          const newCount = list.length - prevChatLenRef.current;
          const newest = list[list.length - 1];
          if (newest && newest.senderUid !== profile.uid) {
            if (activeTabRef.current !== 'chat') {
              setUnreadChatCount((prev) => prev + newCount);
            }
            if (
              settingsRef.current.notificationsEnabled &&
              (document.visibilityState !== 'visible' || activeTabRef.current !== 'chat')
            ) {
              const sender = newest.senderName?.trim() || 'Rakibin';
              void showAppNotification({
                title: `${sender} mesaj gönderdi`,
                body: newest.text,
                tag: `chat-${activeOnlineChatGameId}`,
              });
            }
          }
        }
        prevChatLenRef.current = list.length;
      },
      (error) => reportFirestoreError(error, OperationType.LIST, path),
    );
  }, [
    activeOnlineBlackUid,
    activeOnlineChatGameId,
    activeOnlineWhiteUid,
    config.mode,
    profile,
    screen,
  ]);

  useEffect(() => {
    activeTabRef.current = activeTab;
    if (activeTab === 'chat') {
      setUnreadChatCount(0);
    }
  }, [activeTab]);

  // 1. Notification when a new incoming friend request arrives
  useEffect(() => {
    if (!user || !syncReady.requests) {
      reqInitUidRef.current = null;
      seenReqIdsRef.current.clear();
      return;
    }

    if (reqInitUidRef.current !== user.uid) {
      reqInitUidRef.current = user.uid;
      seenReqIdsRef.current = new Set(incomingRequests.map((r) => r.id));
      return;
    }

    const added = incomingRequests.filter((r) => !seenReqIdsRef.current.has(r.id));
    seenReqIdsRef.current = new Set(incomingRequests.map((r) => r.id));

    if (added.length === 0 || !settingsRef.current.notificationsEnabled) return;
    if (document.visibilityState === 'visible' && screenRef.current === 'friends') return;

    const first = added[0];
    const senderName = first.fromName?.trim() || 'Bir oyuncu';
    void showAppNotification({
      title: 'Yeni Arkadaşlık İsteği',
      body:
        added.length === 1
          ? `${senderName} sana arkadaşlık isteği gönderdi.`
          : `${senderName} ve ${added.length - 1} kişiden daha arkadaşlık isteğin var.`,
      tag: 'friend-request',
    });
  }, [incomingRequests, syncReady.requests, user]);

  // 2. Notification when a new game invite arrives (while backgrounded; foreground shows InviteToast)
  useEffect(() => {
    if (!user || !syncReady.invites) {
      inviteInitUidRef.current = null;
      seenInviteIdsRef.current.clear();
      return;
    }

    if (inviteInitUidRef.current !== user.uid) {
      inviteInitUidRef.current = user.uid;
      seenInviteIdsRef.current = new Set(incomingInvites.map((inv) => inv.id));
      return;
    }

    const added = incomingInvites.filter((inv) => !seenInviteIdsRef.current.has(inv.id));
    seenInviteIdsRef.current = new Set(incomingInvites.map((inv) => inv.id));

    if (added.length === 0 || !settingsRef.current.notificationsEnabled) return;
    if (document.visibilityState === 'visible' && screenRef.current === 'games') return;

    const first = added[0];
    const senderName = first.fromName?.trim() || 'Bir arkadaşın';
    void showAppNotification({
      title: 'Satranç Maçı Daveti',
      body: `${senderName} seni satranç maçına davet ediyor.`,
      tag: `game-invite-${first.id}`,
    });
  }, [incomingInvites, syncReady.invites, user]);

  // 3 & 5. Notifications when a sent invite is accepted or when it becomes your turn in an active game
  useEffect(() => {
    if (!user || !profile || !syncReady.games) {
      gamesInitUidRef.current = null;
      prevGameStatesRef.current.clear();
      return;
    }

    if (gamesInitUidRef.current !== user.uid) {
      gamesInitUidRef.current = user.uid;
      const seed = new Map<
        string,
        { status: OnlineGameDoc['status']; turn: Color; movesLen: number }
      >();
      for (const g of myOnlineGames) {
        seed.set(g.id, { status: g.status, turn: g.turn, movesLen: g.moves.length });
      }
      prevGameStatesRef.current = seed;
      return;
    }

    const prevMap = prevGameStatesRef.current;
    const nextMap = new Map<
      string,
      { status: OnlineGameDoc['status']; turn: Color; movesLen: number }
    >();
    const isHidden = document.visibilityState !== 'visible';

    for (const g of myOnlineGames) {
      nextMap.set(g.id, { status: g.status, turn: g.turn, movesLen: g.moves.length });
      const prev = prevMap.get(g.id);
      const myColor: Color | null =
        g.whiteUid === profile.uid ? 'w' : g.blackUid === profile.uid ? 'b' : null;
      if (!myColor) continue;

      const oppName = (myColor === 'w' ? g.blackName : g.whiteName)?.trim() || 'Rakibin';
      const isViewingThisMatch =
        !isHidden &&
        screenRef.current === 'play' &&
        configModeRef.current === 'online' &&
        onlineGameIdRef.current === g.id;

      let acceptedNotified = false;
      if (g.hostUid === profile.uid && g.status === 'playing' && prev?.status === 'waiting') {
        acceptedNotified = true;
        if (settingsRef.current.notificationsEnabled && !isViewingThisMatch) {
          void showAppNotification({
            title: 'Maç Davetin Kabul Edildi',
            body: `${oppName} davetini kabul etti, oyun başlıyor!`,
            tag: `game-accepted-${g.id}`,
          });
        }
      }

      const turnBecameMine =
        !acceptedNotified &&
        g.status === 'playing' &&
        g.turn === myColor &&
        ((prev &&
          prev.status === 'playing' &&
          (prev.turn !== myColor || g.moves.length > prev.movesLen)) ||
          (!prev && g.hostUid !== profile.uid && g.moves.length > 0));

      if (turnBecameMine && settingsRef.current.notificationsEnabled && !isViewingThisMatch) {
        void showAppNotification({
          title: 'Sıra Sende',
          body: `${oppName} hamlesini yaptı, hamle sırası sende.`,
          tag: `turn-${g.id}`,
        });
      }
    }

    prevGameStatesRef.current = nextMap;
  }, [myOnlineGames, profile, syncReady.games, user]);

  // Automatically close online games inactive for the configured duration (72h–168h)
  useEffect(() => {
    if (!user || !syncReady.games) return;
    const nowMs = Date.now();
    const thresholdHours = settings.onlineAutoCloseHours ?? 72;
    for (const g of myOnlineGames) {
      if (g.status !== 'playing' || autoExpiredGamesRef.current.has(g.id)) continue;
      const state = getOnlineAbandonState(g, user.uid, thresholdHours, nowMs);
      if (state.isStaleAutoExpire) {
        autoExpiredGamesRef.current.add(g.id);
        void closeAbandonedOnlineGame(g.id, user.uid, thresholdHours).catch(() => {});
      }
    }
  }, [myOnlineGames, settings.onlineAutoCloseHours, syncReady.games, user]);

  // Derive active game state cleanly across bot/local vs online
  const onlineHistory = useMemo(
    () => (onlineGame ? replayMoveStrings(onlineGame.moves) : []),
    [onlineGame],
  );

  const effectiveFen = config.mode === 'online' ? onlineGame?.fen ?? new Chess().fen() : fen;
  const effectiveHistory = config.mode === 'online' ? onlineHistory : history;
  const effectiveStatus: GameStatus =
    config.mode === 'online'
      ? onlineGame?.status === 'finished'
        ? 'GAME_OVER'
        : 'PLAYING'
      : status;

  const resolveOnlineSeatName = useCallback(
    (c: Color): string => {
      if (!onlineGame) return c === 'w' ? 'Beyaz' : 'Siyah';
      const uid = c === 'w' ? onlineGame.whiteUid : onlineGame.blackUid;
      const fallback = c === 'w' ? onlineGame.whiteName : onlineGame.blackName;
      if (uid && uid === profile?.uid && profile.displayName?.trim()) {
        return profile.displayName.trim();
      }
      if (uid && uid === opponentProfile?.uid && opponentProfile.displayName?.trim()) {
        return opponentProfile.displayName.trim();
      }
      return fallback;
    },
    [onlineGame, opponentProfile, profile],
  );

  const effectiveResult: GameResult | null = useMemo(() => {
    if (config.mode !== 'online') return result;
    if (!onlineGame || onlineGame.status !== 'finished') return null;
    if (onlineGame.winner === 'draw') {
      return { winner: 'draw', title: 'Berabere', reason: onlineGame.endReason || 'Beraberlik' };
    }
    if (onlineGame.winner === 'w') {
      return {
        winner: 'w',
        title: `${resolveOnlineSeatName('w') || 'Beyaz'} Kazandı`,
        reason: onlineGame.endReason || 'Oyun Bitti',
      };
    }
    if (onlineGame.winner === 'b') {
      return {
        winner: 'b',
        title: `${resolveOnlineSeatName('b') || 'Siyah'} Kazandı`,
        reason: onlineGame.endReason || 'Oyun Bitti',
      };
    }
    return {
      winner: 'draw',
      title: 'Oda İptal Edildi',
      reason: onlineGame.endReason || 'Oda kapatıldı',
    };
  }, [config.mode, onlineGame, resolveOnlineSeatName, result]);

  const liveChess = useMemo(() => new Chess(effectiveFen), [effectiveFen]);
  const liveTurn = liveChess.turn();

  const displayedFen =
    reviewIndex === null
      ? effectiveFen
      : reviewIndex === -1
        ? new Chess().fen()
        : effectiveHistory[reviewIndex]?.fenAfter ?? effectiveFen;

  const displayedLastMove = useMemo(() => {
    if (reviewIndex === -1) return null;
    const idx = reviewIndex === null ? effectiveHistory.length - 1 : reviewIndex;
    if (idx < 0 || !effectiveHistory[idx]) return null;
    return { from: effectiveHistory[idx].from, to: effectiveHistory[idx].to };
  }, [effectiveHistory, reviewIndex]);

  // Persist active local/bot game slot whenever moves/status/result change
  useEffect(() => {
    if (config.mode === 'online' || !activeLocalGameId) return;
    if (history.length === 0 && status !== 'GAME_OVER') return;

    const existingSlot = localGamesRef.current.find((g) => g.id === activeLocalGameId);
    const shouldCountGlobal =
      Boolean(user) && history.length > 0 && !existingSlot?.countedInGlobalStats;
    const slot: LocalGameSlot = {
      id: activeLocalGameId,
      mode: config.mode === 'local' ? 'local' : 'bot',
      humanColor,
      maiaElo: config.maiaElo,
      timeControl: config.timeControl,
      fen,
      moves: history,
      whiteTimeMs: whiteTimeMsRef.current,
      blackTimeMs: blackTimeMsRef.current,
      status,
      result,
      countedInStats: existingSlot?.countedInStats ?? false,
      countedInGlobalStats: Boolean(existingSlot?.countedInGlobalStats) || shouldCountGlobal,
      createdAt: existingSlot?.createdAt ?? activeLocalCreatedAtRef.current,
      updatedAt: Date.now(),
    };

    const nextList = upsertLocalGame(slot);
    if (shouldCountGlobal) {
      void recordGlobalGamePlayed();
    }
    if (status === 'GAME_OVER' && slot.mode === 'bot' && result && !slot.countedInStats) {
      const { stats: nextStats, updatedSlot } = recordLocalBotResult(slot);
      setLocalStats(nextStats);
      const updatedList = nextList.map((g) => (g.id === updatedSlot.id ? updatedSlot : g));
      localGamesRef.current = updatedList;
      setLocalGames(updatedList);
    } else {
      localGamesRef.current = nextList;
      setLocalGames(nextList);
    }
  }, [
    activeLocalGameId,
    config.maiaElo,
    config.mode,
    config.timeControl,
    fen,
    history,
    humanColor,
    result,
    status,
    user,
  ]);

  const flushActiveLocalClocks = useCallback(() => {
    if (config.mode === 'online' || !activeLocalGameId) return;
    const existingSlot = localGamesRef.current.find((g) => g.id === activeLocalGameId);
    if (!existingSlot) return;
    const updated = upsertLocalGame({
      ...existingSlot,
      whiteTimeMs: whiteTimeMsRef.current,
      blackTimeMs: blackTimeMsRef.current,
      updatedAt: Date.now(),
    });
    localGamesRef.current = updated;
    setLocalGames(updated);
  }, [activeLocalGameId, config.mode]);

  const navigateToScreen = useCallback(
    (nextScreen: AppScreen) => {
      if (screen === 'play' && nextScreen !== 'play') {
        flushActiveLocalClocks();
        setRoomCodeInUrl(null);
      }
      setReviewIndex(null);
      setScreen(nextScreen);
    },
    [flushActiveLocalClocks, screen],
  );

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
      const now = Date.now();
      const newLocalId = nextConfig.mode === 'online' ? null : createLocalGameId();

      const updatedSettings: AppSettings = {
        ...settings,
        maiaElo: nextConfig.maiaElo,
        boardTheme: nextConfig.boardTheme,
      };
      setSettings(updatedSettings);
      saveSettings(updatedSettings);

      setOnlineGameId(null);
      setOnlineGame(null);
      setOpponentProfile(null);
      setChatMessages([]);
      setUnreadChatCount(0);
      setOnlineJoinError(null);
      setRoomCodeInUrl(null);
      if (activeTab === 'chat') setActiveTab('moves');

      setActiveLocalGameId(newLocalId);
      activeLocalCreatedAtRef.current = now;
      setLocalStartedAtMs(now);
      setLocalEndedAtMs(null);
      setLastLocalMoveAtMs(null);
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
      setLastAnalysisFen(null);
      setWinChance(null);
      const initClock = tc ? tc.initialMs : 0;
      whiteTimeMsRef.current = initClock;
      blackTimeMsRef.current = initClock;
      notifyClockListeners();
      setNewGameOpen(false);
      setScreen('play');
    },
    [activeTab, notifyClockListeners, settings],
  );

  const resumeLocalGame = useCallback(
    (slot: LocalGameSlot) => {
      setOnlineGameId(null);
      setOnlineGame(null);
      setOpponentProfile(null);
      setChatMessages([]);
      setUnreadChatCount(0);
      setOnlineJoinError(null);
      setRoomCodeInUrl(null);
      if (activeTab === 'chat') setActiveTab('moves');

      const resolvedCreatedAt = slot.createdAt || Date.now();
      setActiveLocalGameId(slot.id);
      activeLocalCreatedAtRef.current = resolvedCreatedAt;
      setLocalStartedAtMs(resolvedCreatedAt);
      setLocalEndedAtMs(slot.status === 'GAME_OVER' ? slot.updatedAt || Date.now() : null);
      setLastLocalMoveAtMs(
        slot.moves.length > 0
          ? (slot.moves[slot.moves.length - 1]?.playedAt ?? slot.updatedAt ?? null)
          : null,
      );
      setConfig({
        mode: slot.mode,
        maiaElo: slot.maiaElo,
        playerColor: slot.humanColor,
        timeControl: slot.timeControl,
        boardTheme: settings.boardTheme,
      });
      setHumanColor(slot.humanColor);
      setFen(slot.fen);
      setHistory(slot.moves);
      setReviewIndex(null);
      setFlipped(slot.mode === 'bot' && slot.humanColor === 'b');
      setStatus(slot.status);
      setResult(slot.result);
      setHintMove(null);
      setBotThinking(false);
      setLastWdl(null);
      setLastCandidates([]);
      setLastAnalysisFen(null);
      setWinChance(null);
      whiteTimeMsRef.current = slot.whiteTimeMs;
      blackTimeMsRef.current = slot.blackTimeMs;
      notifyClockListeners();
      setScreen('play');
    },
    [activeTab, notifyClockListeners, settings.boardTheme],
  );

  const handleResumeUnifiedGame = useCallback(
    (item: UnifiedGameCardItem) => {
      if (item.source === 'local' && item.localSlot) {
        resumeLocalGame(item.localSlot);
      } else if (item.source === 'online' && item.onlineGame) {
        enterOnlineGame(item.onlineGame.id, item.onlineGame.timeControl, item.onlineGame);
      }
    },
    [enterOnlineGame, resumeLocalGame],
  );

  const handleDeleteLocalGame = useCallback(
    (gameId: string) => {
      const next = deleteLocalGame(gameId);
      setLocalGames(next);
      if (activeLocalGameId === gameId) {
        setActiveLocalGameId(null);
      }
    },
    [activeLocalGameId],
  );

  const handleCancelOnlineRoom = useCallback((gameId: string) => {
    void cancelWaitingRoom(gameId).catch(() => {});
  }, []);

  const handleClaimOnlineTimeout = useCallback((gameId: string, loserColor: Color) => {
    void claimTimeoutOnline(gameId, loserColor).catch(() => {});
  }, []);

  const commitMove = useCallback(
    (from: Square, to: Square, promotion: PieceSymbol = 'q'): boolean => {
      if (effectiveStatus !== 'PLAYING' || reviewIndex !== null) return false;

      if (config.mode === 'online') {
        if (!onlineGame || !profile || onlineGame.status !== 'playing') return false;
        if (onlineGame.turn !== humanColor) return false;

        const testChess = new Chess(onlineGame.fen);
        let move: Move;
        try {
          move = testChess.move({ from, to, promotion });
        } catch {
          if (settings.soundMove) soundEngine.play('illegal');
          return false;
        }

        if (testChess.isGameOver()) {
          if (settings.soundAlerts) soundEngine.play('gameover');
        } else if (testChess.inCheck()) {
          if (settings.soundAlerts) soundEngine.play('check');
        } else if (move.isKingsideCastle() || move.isQueensideCastle()) {
          if (settings.soundMove) soundEngine.play('castle');
        } else if (move.isCapture()) {
          if (settings.soundMove) soundEngine.play('capture');
        } else {
          if (settings.soundMove) soundEngine.play('move');
        }

        void submitOnlineMove({
          gameId: onlineGame.id,
          uid: profile.uid,
          from,
          to,
          promotion,
        });
        return true;
      }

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
          whiteTimeMsRef.current += tc.incrementMs;
        } else {
          blackTimeMsRef.current += tc.incrementMs;
        }
        notifyClockListeners();
      }

      const moveNow = Date.now();
      const nextRecord: MoveRecord = {
        san: move.san,
        uci: `${move.from}${move.to}${move.promotion ?? ''}`,
        from: move.from,
        to: move.to,
        fenAfter: nextChess.fen(),
        color: move.color,
        piece: move.piece,
        captured: move.captured,
        playedAt: moveNow,
      };

      setFen(nextChess.fen());
      setHistory((prev) => [...prev, nextRecord]);
      setLastLocalMoveAtMs(moveNow);
      setHintMove(null);
      setLastWdl(null);
      setLastCandidates([]);
      setLastAnalysisFen(null);

      if (config.mode === 'local' && settings.autoFlipLocal && !nextChess.isGameOver()) {
        setFlipped(nextChess.turn() === 'b');
      }

      const gameOver = evaluateGameOver(nextChess);
      if (gameOver) {
        setStatus('GAME_OVER');
        setResult(gameOver);
        setLocalEndedAtMs(moveNow);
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
      effectiveStatus,
      fen,
      history.length,
      humanColor,
      onlineGame,
      profile,
      reviewIndex,
      settings.autoFlipLocal,
      settings.soundAlerts,
      settings.soundMove,
    ],
  );

  // Bot turn execution
  useEffect(() => {
    if (screen !== 'play') return;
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
        elo: config.maiaElo,
        temperature: settings.temperature,
        topK: 5,
      });

      if (cancelled) return;
      setBotThinking(false);

      if (prediction) {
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
    config.maiaElo,
    config.mode,
    fen,
    history,
    humanColor,
    liveTurn,
    screen,
    settings.botDelayMs,
    settings.temperature,
    status,
  ]);

  // Local/Bot clock ticking (isolated from App state via clockListenersRef)
  useEffect(() => {
    if (screen !== 'play') return;
    if (config.mode === 'online') return;
    if (status !== 'PLAYING') return;
    if (config.timeControl === 'untimed') return;
    if (history.length === 0) return;

    const interval = window.setInterval(() => {
      if (liveTurn === 'w') {
        if (whiteTimeMsRef.current <= 100) {
          whiteTimeMsRef.current = 0;
          notifyClockListeners();
          setStatus('GAME_OVER');
          setResult({ winner: 'b', title: 'Siyah Kazandı', reason: 'Süre Doldu' });
          setLocalEndedAtMs(Date.now());
          if (settings.soundAlerts) soundEngine.play('gameover');
          return;
        }
        whiteTimeMsRef.current -= 100;
        notifyClockListeners();
      } else {
        if (blackTimeMsRef.current <= 100) {
          blackTimeMsRef.current = 0;
          notifyClockListeners();
          setStatus('GAME_OVER');
          setResult({ winner: 'w', title: 'Beyaz Kazandı', reason: 'Süre Doldu' });
          setLocalEndedAtMs(Date.now());
          if (settings.soundAlerts) soundEngine.play('gameover');
          return;
        }
        blackTimeMsRef.current -= 100;
        notifyClockListeners();
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [
    config.mode,
    config.timeControl,
    history.length,
    liveTurn,
    notifyClockListeners,
    screen,
    settings.soundAlerts,
    status,
  ]);

  // Online clock ticking derived from server timestamps (isolated via clockListenersRef)
  useEffect(() => {
    if (config.mode !== 'online' || !onlineGame) return;

    const updateClocks = () => {
      if (onlineGame.timeControl === 'untimed') {
        whiteTimeMsRef.current = 0;
        blackTimeMsRef.current = 0;
        notifyClockListeners();
        return;
      }

      if (
        onlineGame.status !== 'playing' ||
        onlineGame.moves.length === 0 ||
        !onlineGame.lastMoveAt
      ) {
        whiteTimeMsRef.current = onlineGame.whiteTimeMs;
        blackTimeMsRef.current = onlineGame.blackTimeMs;
        notifyClockListeners();
        return;
      }

      const elapsed = Math.max(0, Date.now() - onlineGame.lastMoveAt.toMillis());
      if (onlineGame.turn === 'w') {
        const nextW = Math.max(0, onlineGame.whiteTimeMs - elapsed);
        whiteTimeMsRef.current = nextW;
        blackTimeMsRef.current = onlineGame.blackTimeMs;
        notifyClockListeners();
        if (nextW === 0 && timeoutClaimedForRef.current !== `${onlineGame.id}:w`) {
          timeoutClaimedForRef.current = `${onlineGame.id}:w`;
          void claimTimeoutOnline(onlineGame.id, 'w').catch(() => {});
        }
      } else {
        const nextB = Math.max(0, onlineGame.blackTimeMs - elapsed);
        whiteTimeMsRef.current = onlineGame.whiteTimeMs;
        blackTimeMsRef.current = nextB;
        notifyClockListeners();
        if (nextB === 0 && timeoutClaimedForRef.current !== `${onlineGame.id}:b`) {
          timeoutClaimedForRef.current = `${onlineGame.id}:b`;
          void claimTimeoutOnline(onlineGame.id, 'b').catch(() => {});
        }
      }
    };

    updateClocks();
    if (onlineGame.status !== 'playing' || onlineGame.timeControl === 'untimed') return;
    const interval = window.setInterval(updateClocks, 100);
    return () => window.clearInterval(interval);
  }, [config.mode, notifyClockListeners, onlineGame]);

  const handleUndo = () => {
    if (config.mode === 'online') return;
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
    setLocalEndedAtMs(null);
    setLastLocalMoveAtMs(
      nextHistory.length > 0 ? (nextHistory[nextHistory.length - 1]?.playedAt ?? null) : null,
    );
  };

  const handleHint = async () => {
    if (config.mode === 'online') return;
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
      setLastAnalysisFen(fen);
      setLastEngineSource(best.engineSource);
    }
  };

  const handleResign = () => {
    if (config.mode === 'online') {
      if (!onlineGame || onlineGame.status !== 'playing') return;
      void resignOnline(onlineGame.id, humanColor);
      return;
    }
    if (status !== 'PLAYING') return;
    const resigningColor: Color = config.mode === 'bot' ? humanColor : liveTurn;
    const winner: Color = resigningColor === 'w' ? 'b' : 'w';
    setStatus('GAME_OVER');
    setLocalEndedAtMs(Date.now());
    setResult({
      winner,
      title: winner === 'w' ? 'Beyaz Kazandı' : 'Siyah Kazandı',
      reason: 'Terk',
    });
    if (settings.soundAlerts) soundEngine.play('gameover');
  };

  const handleOfferDraw = () => {
    if (config.mode !== 'online' || !onlineGame || onlineGame.status !== 'playing') return;
    if (onlineGame.drawOfferBy === humanColor) return;
    void offerDrawOnline(onlineGame.id, humanColor);
  };

  const handleRematch = async () => {
    if (!onlineGame || !profile || rematchBusy) return;
    setRematchBusy(true);
    try {
      const nextGameId = await requestOrAcceptRematch(onlineGame, profile);
      if (nextGameId) {
        enterOnlineGame(nextGameId, onlineGame.timeControl);
      }
    } finally {
      setRematchBusy(false);
    }
  };

  const handleCopyRoomLink = () => {
    if (!onlineGameId || !navigator.clipboard) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?oda=${onlineGameId}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopiedRoomLink(true);
      window.setTimeout(() => setCopiedRoomLink(false), 1800);
    });
  };

  const appShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://sauth-09.github.io/Satranc/';
    return `${window.location.origin}${window.location.pathname}`;
  }, []);

  const whatsappShareHref = useMemo(() => {
    const text = `Hadi satranç oynayalım.\n${appShareUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [appShareUrl]);

  const handleCopyAppLink = () => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(appShareUrl).then(() => {
      setCopiedAppLink(true);
      window.setTimeout(() => setCopiedAppLink(false), 1800);
    });
  };

  const pgnText = useMemo(() => {
    const pairs: string[] = [];
    for (let i = 0; i < effectiveHistory.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const wMove = effectiveHistory[i]?.san ?? '';
      const bMove = effectiveHistory[i + 1]?.san ?? '';
      pairs.push(bMove ? `${num}. ${wMove} ${bMove}` : `${num}. ${wMove}`);
    }
    return pairs.join(' ');
  }, [effectiveHistory]);

  const material = useMemo(() => computeCapturedSummary(displayedFen), [displayedFen]);

  const latestMoves = useMemo(() => {
    const visibleMoves =
      reviewIndex === null
        ? effectiveHistory
        : reviewIndex === -1
          ? []
          : effectiveHistory.slice(0, reviewIndex + 1);

    const resolveWithCaptured = (idx: number): MoveRecord => {
      const m = visibleMoves[idx];
      if (m.captured !== undefined || !m.san.includes('x')) return m;
      try {
        const prevFen = idx > 0 ? visibleMoves[idx - 1].fenAfter : undefined;
        const c = prevFen ? new Chess(prevFen) : new Chess();
        const promo = m.uci.length > 4 ? (m.uci.slice(4, 5) as PieceSymbol) : undefined;
        const replayed = c.move({ from: m.from, to: m.to, promotion: promo });
        return { ...m, captured: replayed.captured };
      } catch {
        return m;
      }
    };

    let lastWhite: MoveRecord | null = null;
    let lastBlack: MoveRecord | null = null;
    for (let i = visibleMoves.length - 1; i >= 0; i--) {
      const m = visibleMoves[i];
      if (m.color === 'w' && !lastWhite) lastWhite = resolveWithCaptured(i);
      if (m.color === 'b' && !lastBlack) lastBlack = resolveWithCaptured(i);
      if (lastWhite && lastBlack) break;
    }
    const mostRecentColor =
      visibleMoves.length > 0 ? visibleMoves[visibleMoves.length - 1].color : null;
    return { lastWhite, lastBlack, mostRecentColor };
  }, [effectiveHistory, reviewIndex]);

  const topColor: Color = flipped ? 'w' : 'b';
  const bottomColor: Color = flipped ? 'b' : 'w';

  const getPlayerLabel = (c: Color) => {
    if (config.mode === 'online') {
      if (!onlineGame) return c === 'w' ? 'Beyaz' : 'Siyah';
      const seatUid = c === 'w' ? onlineGame.whiteUid : onlineGame.blackUid;
      const seatName = resolveOnlineSeatName(c);
      if (!seatName) return 'Rakip bekleniyor...';
      return seatUid === profile?.uid ? `${seatName} (Sen)` : seatName;
    }
    if (config.mode === 'local') return c === 'w' ? 'Beyaz' : 'Siyah';
    if (c === humanColor) return 'Sen';
    return 'Bilgisayar';
  };

  const isBoardInteractive =
    effectiveStatus === 'PLAYING' &&
    reviewIndex === null &&
    !botThinking &&
    (config.mode === 'local' ||
      (config.mode === 'bot' && liveTurn === humanColor) ||
      (config.mode === 'online' &&
        onlineGame?.status === 'playing' &&
        liveTurn === humanColor));

  const playerColorLimit = config.mode === 'local' ? null : humanColor;

  const statusText = useMemo<string | null>(() => {
    if (effectiveResult) return `${effectiveResult.title} · ${effectiveResult.reason}`;
    if (config.mode === 'online' && onlineGame?.status === 'waiting') {
      return 'Rakip Bekleniyor';
    }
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
    if (liveChess.inCheck()) {
      return 'Şah!';
    }
    return null;
  }, [
    botThinking,
    config.mode,
    effectiveResult,
    liveChess,
    maiaProgress,
    maiaState,
    onlineGame?.status,
    reviewIndex,
  ]);

  const pendingNotificationsCount = incomingRequests.length + incomingInvites.length;
  const opponentColor: Color = humanColor === 'w' ? 'b' : 'w';
  const opponentOnline = isProfileOnline(opponentProfile);

  const lastMoveTimestampMs =
    config.mode === 'online'
      ? onlineGame && onlineGame.moves.length > 0
        ? (onlineGame.lastMoveAt?.toMillis() ?? onlineGame.updatedAt?.toMillis() ?? null)
        : null
      : history.length > 0
        ? (history[history.length - 1]?.playedAt ?? lastLocalMoveAtMs)
        : null;
  const lastMoveTimeText = formatShortDateTime(lastMoveTimestampMs);

  const gameStartedAtMs =
    config.mode === 'online' ? (onlineGame?.createdAt?.toMillis() ?? null) : localStartedAtMs;
  const gameEndedAtMs =
    config.mode === 'online'
      ? onlineGame?.status === 'finished'
        ? (onlineGame.updatedAt?.toMillis() ?? onlineGame.lastMoveAt?.toMillis() ?? null)
        : null
      : localEndedAtMs;

  const activeGames = useMemo(
    () =>
      buildUnifiedActiveGames(
        localGames,
        myOnlineGames,
        user?.uid ?? null,
        settings.onlineAutoCloseHours ?? 72,
      ),
    [localGames, myOnlineGames, settings.onlineAutoCloseHours, user?.uid],
  );
  const finishedLocalGames = useMemo(
    () => localGames.filter((g) => g.status === 'GAME_OVER'),
    [localGames],
  );
  const finishedOnlineGames = useMemo(
    () => myOnlineGames.filter((g) => g.status === 'finished' && Boolean(g.winner)),
    [myOnlineGames],
  );
  const onlineStats = useMemo(
    () => computeOnlineStats(myOnlineGames, user?.uid ?? null),
    [myOnlineGames, user?.uid],
  );
  const totalStats = useMemo(
    () => mergeStats(localStats, onlineStats),
    [localStats, onlineStats],
  );
  const resolvedAuthName =
    profile?.displayName ??
    (user?.displayName ? sanitizeDisplayName(user.displayName) : null) ??
    (!authReady ? cachedProfile?.displayName ?? null : null);
  const homeDisplayName =
    resolvedAuthName ?? (!authReady && authHint !== 'signed_out' ? null : guestName);
  const onlineFriendsCount = useMemo(
    () => friends.filter((f) => isFriendOnline(f.friendUid)).length,
    [friends, isFriendOnline],
  );
  const myTurnGamesCount = useMemo(
    () => activeGames.filter((g) => g.isMyTurn).length,
    [activeGames],
  );

  const renderCapturedSide = (
    label: string,
    groups: CapturedGroup[],
    pieceColor: Color,
    advantage: number,
    tone: 'gain' | 'loss',
  ) => (
    <div className="px-3 py-2 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[11px] font-semibold tracking-wide truncate ${
            tone === 'gain' ? 'text-emerald-300/90' : 'text-rose-300/85'
          }`}
        >
          {label}
        </span>
        {advantage > 0 && (
          <span
            className={`text-[11px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded leading-none shrink-0 ${
              tone === 'gain'
                ? 'text-emerald-300 bg-emerald-400/12'
                : 'text-rose-300 bg-rose-400/12'
            }`}
          >
            +{advantage}
          </span>
        )}
      </div>

      <div className="mt-1.5 flex items-center gap-2 flex-wrap min-h-[38px]">
        {groups.length === 0 ? (
          <span className="text-xs text-gray-500">Henüz taş yok</span>
        ) : (
          groups.map((item) => (
            <div
              key={item.type}
              title={`${PIECE_NAMES_TR[item.type]} (${item.count})`}
              className="flex flex-col items-center justify-center shrink-0"
            >
              <div className="w-6 h-6 rounded-md bg-[#6A7383]/80 border border-white/15 p-0.5 flex items-center justify-center">
                <ChessPiece type={item.type} color={pieceColor} />
              </div>
              <span className="mt-0.5 text-[11px] font-mono-tabular font-semibold leading-none text-gray-200">
                {item.count}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );

  const renderCapturedCard = () => {
    const isLocal = config.mode === 'local';
    const leftLabel = isLocal ? 'Beyaz Aldı' : 'Aldıkların';
    const rightLabel = isLocal ? 'Siyah Aldı' : 'Kaptırdıkların';

    const leftGroups = isLocal
      ? material.capturedByWhite
      : humanColor === 'w'
        ? material.capturedByWhite
        : material.capturedByBlack;
    const rightGroups = isLocal
      ? material.capturedByBlack
      : humanColor === 'w'
        ? material.capturedByBlack
        : material.capturedByWhite;

    const leftPieceColor: Color = isLocal ? 'b' : opponentColor;
    const rightPieceColor: Color = isLocal ? 'w' : humanColor;

    const myAdv = isLocal
      ? material.whiteAdvantage
      : humanColor === 'w'
        ? material.whiteAdvantage
        : -material.whiteAdvantage;
    const leftAdv = myAdv > 0 ? myAdv : 0;
    const rightAdv = myAdv < 0 ? -myAdv : 0;

    return (
      <div className="rounded-xl bg-[#1C2129] border border-white/8 overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-white/8">
          {renderCapturedSide(leftLabel, leftGroups, leftPieceColor, leftAdv, 'gain')}
          {renderCapturedSide(rightLabel, rightGroups, rightPieceColor, rightAdv, 'loss')}
        </div>
      </div>
    );
  };

  const renderPlayerRow = (side: Color, attach: 'none' | 'top' | 'bottom' = 'none') => {
    const isTurn =
      effectiveStatus === 'PLAYING' &&
      (config.mode !== 'online' || onlineGame?.status === 'playing') &&
      liveTurn === side &&
      reviewIndex === null;
    const showClock = config.timeControl !== 'untimed';
    const isOnlineOpponent = config.mode === 'online' && side === opponentColor && Boolean(opponentUid);

    const containerClass =
      attach === 'top'
        ? 'flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-t-xl border border-b-0 border-white/10 bg-[#1C2129]'
        : attach === 'bottom'
          ? 'flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-b-xl border border-t-0 border-white/10 bg-[#1C2129]'
          : 'flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl bg-[#1C2129] border border-white/8';

    return (
      <div className={containerClass}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-6 h-6 rounded-md border p-0.5 shrink-0 ${
              side === 'b'
                ? 'bg-[#F4F4F5] border-white/30 shadow-xs'
                : 'bg-[#12151A] border-white/15'
            }`}
          >
            <ChessPiece type="k" color={side} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13px] sm:text-sm font-semibold text-gray-100 truncate">
                {getPlayerLabel(side)}
              </span>
              {isOnlineOpponent && (
                <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      opponentOnline ? 'bg-emerald-400' : 'bg-gray-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className={opponentOnline ? 'text-emerald-400' : 'text-gray-400'}>
                    {opponentOnline ? 'Çevrimiçi' : 'Çevrimdışı'}
                  </span>
                </span>
              )}
              {isTurn && (
                <span className="text-xs font-medium text-amber-400 whitespace-nowrap">
                  Sırada
                </span>
              )}
            </div>
          </div>
        </div>

        {showClock && (
          <PlayerClock
            isTurn={isTurn}
            getTimeMs={side === 'w' ? getWhiteTimeMs : getBlackTimeMs}
            subscribe={subscribeClock}
          />
        )}
      </div>
    );
  };

  const renderPlayerBar = (side: Color, attach: 'none' | 'top' | 'bottom' = 'none') =>
    renderPlayerRow(side, attach);

  const renderMatchStatusBanners = (spacingClass = 'mt-3', extraClass = '') => (
    <>
      {/* Waiting for opponent overlay card */}
      {config.mode === 'online' && onlineGame?.status === 'waiting' && (
        <div
          className={`${spacingClass} ${extraClass} p-3.5 sm:p-4 rounded-xl bg-[#1C2129] border border-amber-400/35 space-y-3`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-100">
                {onlineGame.invitedUid
                  ? 'Arkadaşınızın katılması bekleniyor...'
                  : 'Rakip katılması bekleniyor...'}
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                Oda Kodu:{' '}
                <span className="font-mono-tabular font-semibold text-amber-300">
                  {onlineGame.id}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void cancelWaitingRoom(onlineGame.id)}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-gray-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              İptal Et
            </button>
          </div>
          <button
            type="button"
            onClick={handleCopyRoomLink}
            className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
          >
            {copiedRoomLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>
              {copiedRoomLink ? 'Oda Bağlantısı Kopyalandı' : 'Oda Bağlantısını Kopyala'}
            </span>
          </button>
        </div>
      )}

      {/* Draw Offer Card */}
      {config.mode === 'online' &&
        onlineGame?.status === 'playing' &&
        onlineGame.drawOfferBy === opponentColor && (
          <div
            className={`${spacingClass} ${extraClass} p-3.5 sm:p-4 rounded-xl bg-[#1C2129] border border-amber-400/35 flex flex-wrap items-center justify-between gap-3`}
          >
            <p className="text-sm font-medium text-gray-100">Rakip beraberlik teklif etti.</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void respondDrawOnline(onlineGame.id, true)}
                className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
              >
                Kabul Et
              </button>
              <button
                type="button"
                onClick={() => void respondDrawOnline(onlineGame.id, false)}
                className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-gray-300 hover:text-white bg-white/5 rounded-lg cursor-pointer"
              >
                Reddet
              </button>
            </div>
          </div>
        )}

      {config.mode === 'online' &&
        onlineGame?.status === 'playing' &&
        onlineGame.drawOfferBy === humanColor && (
          <div
            className={`${spacingClass} ${extraClass} px-4 py-2.5 rounded-xl bg-[#1C2129] border border-white/10 text-xs text-gray-300`}
          >
            Beraberlik teklifiniz gönderildi; rakibin yanıtı bekleniyor.
          </div>
        )}

      {/* Game Over Card */}
      {effectiveStatus === 'GAME_OVER' && effectiveResult && reviewIndex === null && (
        <div
          className={`${spacingClass} ${extraClass} flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1C2129] border border-amber-400/35`}
        >
          <div className="min-w-0">
            <p className="font-display text-lg sm:text-xl font-semibold text-gray-100">
              {effectiveResult.title}
            </p>
            <p className="text-xs text-gray-400">{effectiveResult.reason}</p>
          </div>

          {config.mode === 'online' && onlineGame ? (
            <div className="flex items-center gap-2 flex-wrap">
              {onlineGame.whiteUid && onlineGame.blackUid && (
                <button
                  type="button"
                  disabled={rematchBusy || onlineGame.rematchRequestedBy === humanColor}
                  onClick={() => void handleRematch()}
                  className="min-h-[42px] px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {onlineGame.rematchRequestedBy === humanColor
                    ? 'Rövanş Bekleniyor...'
                    : onlineGame.rematchRequestedBy === opponentColor
                      ? 'Rövanşı Kabul Et'
                      : 'Rövanş İste'}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigateToScreen('home')}
                className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-gray-200 bg-white/8 hover:bg-white/12 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Ana Sayfa
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => startNewGame(config)}
              className="min-h-[42px] px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tekrar Oyna
            </button>
          )}
        </div>
      )}
    </>
  );

  const renderQuickActionsGrid = (visibilityClass: string) => (
    <div
      className={`${visibilityClass} ${
        config.mode === 'online' ? 'grid-cols-4' : 'grid-cols-5'
      } gap-1 p-1.5 rounded-xl bg-[#1C2129] border border-white/8`}
    >
      {config.mode === 'online' ? (
        <button
          type="button"
          onClick={handleOfferDraw}
          disabled={onlineGame?.status !== 'playing' || onlineGame?.drawOfferBy === humanColor}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-0.5 rounded-lg text-[10px] min-[375px]:text-[11px] font-medium text-gray-300 active:bg-white/10 disabled:opacity-35 disabled:pointer-events-none"
        >
          <Handshake className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-full">Beraberlik</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleUndo}
          disabled={history.length === 0 || botThinking}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-0.5 rounded-lg text-[10px] min-[375px]:text-[11px] font-medium text-gray-300 active:bg-white/10 disabled:opacity-35 disabled:pointer-events-none"
        >
          <RotateCcw className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-full">Geri Al</span>
        </button>
      )}

      {config.mode !== 'online' && (
        <button
          type="button"
          onClick={handleHint}
          disabled={status !== 'PLAYING' || reviewIndex !== null || botThinking}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-0.5 rounded-lg text-[10px] min-[375px]:text-[11px] font-medium text-gray-300 active:bg-white/10 disabled:opacity-35 disabled:pointer-events-none"
        >
          <Lightbulb className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-full">İpucu</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-0.5 rounded-lg text-[10px] min-[375px]:text-[11px] font-medium text-gray-300 active:bg-white/10"
      >
        <ArrowUpDown className="w-4 h-4 shrink-0" />
        <span className="truncate max-w-full">Çevir</span>
      </button>

      <button
        type="button"
        onClick={handleResign}
        disabled={config.mode === 'online' ? onlineGame?.status !== 'playing' : status !== 'PLAYING'}
        className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-0.5 rounded-lg text-[10px] min-[375px]:text-[11px] font-medium text-gray-300 active:bg-red-500/15 disabled:opacity-35 disabled:pointer-events-none"
      >
        <Flag className="w-4 h-4 shrink-0" />
        <span className="truncate max-w-full">Pes Et</span>
      </button>

      <button
        type="button"
        onClick={() => setSettingsOpen(true)}
        className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-0.5 rounded-lg text-[10px] min-[375px]:text-[11px] font-medium text-gray-300 active:bg-white/10"
      >
        <SlidersHorizontal className="w-4 h-4 shrink-0" />
        <span className="truncate max-w-full">Ayarlar</span>
      </button>
    </div>
  );

  return (
    <BoardThemeProvider value={settings.boardTheme}>
      <PieceSetProvider value={settings.pieceSet ?? 'classic'}>
        <div className="min-h-dvh flex flex-col bg-[#12151A] text-gray-100">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-white/8 bg-[#12151A] pt-[env(safe-area-inset-top)] shrink-0">
        <div className="max-w-[1200px] mx-auto px-3 sm:px-6 h-14 sm:h-16 desktop:h-14 short-landscape:h-11 flex items-center justify-between gap-3 md:gap-4 lg:gap-8">
          <button
            type="button"
            onClick={() => navigateToScreen('home')}
            className="inline-flex items-center gap-1.5 font-display text-2xl sm:text-[28px] short-landscape:text-xl font-bold tracking-tight text-gray-100 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Satranç</span>
          </button>

          <nav className="hidden md:flex items-center gap-3.5 lg:gap-6 text-sm font-medium text-gray-400">
            <button
              type="button"
              onClick={() => navigateToScreen('home')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'home' ? 'text-amber-300 font-semibold' : 'hover:text-gray-100'
              }`}
            >
              Ana Sayfa
            </button>
            <button
              type="button"
              onClick={() => navigateToScreen('games')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'games' ? 'text-amber-300 font-semibold' : 'hover:text-gray-100'
              }`}
            >
              {activeGames.length > 0 ? `Oyunlarım (${activeGames.length})` : 'Oyunlarım'}
            </button>
            <button
              type="button"
              onClick={() => navigateToScreen('friends')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'friends' ? 'text-amber-300 font-semibold' : 'hover:text-gray-100'
              }`}
            >
              {pendingNotificationsCount > 0
                ? `Arkadaşlar (${pendingNotificationsCount})`
                : 'Arkadaşlar'}
            </button>
            <button
              type="button"
              onClick={() => navigateToScreen('profile')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'profile' ? 'text-amber-300 font-semibold' : 'hover:text-gray-100'
              }`}
            >
              Profilim
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="hover:text-gray-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ayarlar
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <FullscreenButton />
          </div>
        </div>
      </header>

      {/* Main Content Shell */}
      <main
        className={`flex-1 max-w-[1200px] w-full mx-auto px-3 sm:px-6 pt-3 sm:pt-5 desktop:pt-3 short-landscape:pt-2 ${
          screen !== 'home'
            ? 'pb-20 short-landscape:pb-16 md:pb-6 desktop:pb-3 md:short-landscape:pb-3'
            : 'pb-4 sm:pb-6 short-landscape:pb-3'
        }`}
      >
        {/* Pending Room Link Banner when not yet signed in */}
        {authReady && pendingRoomCode && (!user || !profile) && (
          <div className="mb-5 p-4 rounded-xl bg-[#1C2129] border border-amber-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-gray-100">
                Online Maça Davet Edildiniz (Oda: {pendingRoomCode})
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                Odaya katılıp hamle yapabilmek için takma adla misafir olarak, e-posta ile veya
                Google ile giriş yapın.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
              >
                Giriş Yap / Katıl
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingRoomCode(null);
                  setRoomCodeInUrl(null);
                }}
                className="min-h-[44px] px-3 py-2 text-xs font-medium text-gray-400 hover:text-white cursor-pointer"
              >
                Vazgeç
              </button>
            </div>
          </div>
        )}

        {onlineJoinError && (
          <div className="mb-5 p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3">
            <p className="text-sm text-red-200">{onlineJoinError}</p>
            <button
              type="button"
              onClick={() => setOnlineJoinError(null)}
              className="text-xs font-medium text-red-300 hover:text-white cursor-pointer"
            >
              Kapat
            </button>
          </div>
        )}

        {screen === 'home' && (
          <HomeView
            displayName={homeDisplayName}
            isSignedIn={Boolean((user && profile) || (!authReady && cachedProfile))}
            canEditGlobalStats={Boolean(
              user?.email &&
                user.emailVerified &&
                ['sadullaherkut@gmail.com', 'erkutsadullah@gmail.com'].includes(
                  user.email.toLowerCase(),
                ),
            )}
            activeGames={activeGames}
            friendsCount={friends.length}
            onlineFriendsCount={onlineFriendsCount}
            pendingNotificationsCount={pendingNotificationsCount}
            totalStats={totalStats}
            onNewGame={() => {
              setInviteFriendTarget(null);
              setNewGameOpen(true);
            }}
            onOpenGames={() => navigateToScreen('games')}
            onOpenFriends={() => navigateToScreen('friends')}
            onOpenProfile={() => navigateToScreen('profile')}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenShare={() => setShareOpen(true)}
          />
        )}

        {screen === 'games' && (
          <Suspense fallback={null}>
            <MyGamesView
              activeGames={activeGames}
              finishedLocalGames={finishedLocalGames}
              finishedOnlineGames={finishedOnlineGames}
              incomingInvites={incomingInvites}
              autoCloseHours={settings.onlineAutoCloseHours ?? 72}
              profile={profile}
              currentUid={user?.uid ?? null}
              isSignedIn={Boolean(user && profile)}
              onGoHome={() => navigateToScreen('home')}
              onResumeGame={handleResumeUnifiedGame}
              onReviewLocalGame={resumeLocalGame}
              onReviewOnlineGame={(game) => enterOnlineGame(game.id, game.timeControl, game)}
              onDeleteLocalGame={handleDeleteLocalGame}
              onCancelOnlineRoom={handleCancelOnlineRoom}
              onClaimOnlineTimeout={handleClaimOnlineTimeout}
              onJoinedOnlineGame={enterOnlineGame}
              onSignIn={() => setAuthModalOpen(true)}
            />
          </Suspense>
        )}

        {screen === 'friends' && (
          <div className="max-w-4xl mx-auto space-y-5">
            <div>
              <h1 className="font-display text-xl sm:text-2xl short-landscape:text-lg font-bold tracking-tight text-gray-100">
                Arkadaşlar
              </h1>
              <p className="text-xs text-gray-400 mt-0.5">
                6 haneli arkadaş kodunla arkadaş ekle, gelen davetleri kabul et ve tek dokunuşla
                maça davet gönder.
              </p>
            </div>
            <div className="p-4 sm:p-5 rounded-2xl bg-[#1C2129] border border-white/10">
              <Suspense fallback={null}>
                <FriendsPanel
                  guestName={guestName}
                  onInviteFriend={(friend) => {
                    setInviteFriendTarget(friend);
                    setNewGameOpen(true);
                  }}
                  onJoinedGame={(gameId) => {
                    if (profile) {
                      void joinOnlineRoom(gameId, profile)
                        .then((g) => enterOnlineGame(g.id, g.timeControl, g))
                        .catch(() => {});
                    }
                  }}
                />
              </Suspense>
            </div>
          </div>
        )}

        {screen === 'profile' && (
          <Suspense fallback={null}>
            <ProfileView
              guestName={guestName}
              onSaveGuestName={(nextName) => {
                const saved = saveGuestDisplayName(nextName);
                setGuestName(saved);
                return saved;
              }}
              localBotStats={localStats}
              onlineStats={onlineStats}
              totalStats={totalStats}
            />
          </Suspense>
        )}

        {screen === 'play' && (
          <>
            <div className="grid grid-cols-1 min-[560px]:short-landscape:grid-cols-[auto_minmax(250px,1fr)] desktop:grid-cols-[auto_minmax(340px,1fr)] gap-3 sm:gap-5 desktop:gap-6 items-start">
              {/* Board Column */}
              <div className="flex flex-col gap-2 sm:gap-2.5 w-full max-w-[min(100%,600px,calc(100dvh-235px))] md:max-w-[min(100%,600px,calc(100dvh-250px))] desktop:w-[min(58vw,660px,calc(100dvh-190px))] desktop:max-w-none min-[560px]:short-landscape:w-[min(45vw,calc(100dvh-116px))] min-[560px]:short-landscape:max-w-none md:short-landscape:w-[min(47vw,calc(100dvh-68px))] mx-auto min-[560px]:short-landscape:mx-0 desktop:mx-0">
                <div className="desktop:hidden short-landscape:hidden">{renderCapturedCard()}</div>

                <div className="flex flex-col shadow-2xl short-landscape:shadow-none">
                  <div className="short-landscape:hidden">{renderPlayerBar(topColor, 'top')}</div>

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
                    attached
                    onMove={commitMove}
                  />

                  <div className="short-landscape:hidden">{renderPlayerBar(bottomColor, 'bottom')}</div>
                </div>

                {renderMatchStatusBanners('mt-0', 'short-landscape:hidden')}

                {/* Mobile Quick Action Bar (Portrait / Tall Tablet) */}
                {renderQuickActionsGrid('grid lg:hidden short-landscape:hidden')}
              </div>

              {/* Side / Bottom Column */}
              <div className="flex flex-col gap-2.5 min-w-0 min-[560px]:short-landscape:max-h-[calc(100dvh-116px)] md:short-landscape:max-h-[calc(100dvh-68px)] min-[560px]:short-landscape:overflow-y-auto min-[560px]:short-landscape:pr-0.5">
                {/* Desktop Captured Pieces Card moved to side column */}
                <div className="hidden desktop:block">{renderCapturedCard()}</div>

                {/* Compact landscape player & captured bars */}
                <div className="hidden short-landscape:flex flex-col gap-2">
                  {renderCapturedCard()}
                  {renderPlayerBar(topColor)}
                  {renderPlayerBar(bottomColor)}
                  {renderMatchStatusBanners('mt-0')}
                </div>

                {/* Compact landscape quick actions (hidden on lg desktop which uses aside toolbar) */}
                {renderQuickActionsGrid('hidden short-landscape:grid lg:hidden')}

                {/* Side / Bottom Panel */}
                <aside className="flex flex-col bg-[#1C2129] border border-white/8 rounded-xl overflow-hidden desktop:min-h-[min(480px,calc(100dvh-235px))] short-landscape:min-h-0">
                  <div className="px-3.5 sm:px-5 py-3 border-b border-white/8 flex flex-col gap-2.5">
                    {(statusText ||
                      (settings.showWinChanceInHeader &&
                        winChance !== null &&
                        config.mode === 'bot') ||
                      reviewIndex !== null) && (
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          {statusText && (
                            <h1 className="text-sm sm:text-base font-semibold text-gray-100 truncate">
                              {statusText}
                            </h1>
                          )}
                          {settings.showWinChanceInHeader &&
                            winChance !== null &&
                            config.mode === 'bot' && (
                              <p className="text-xs font-mono-tabular text-gray-400 mt-0.5">
                                Tahmini şans: %{winChance}
                              </p>
                            )}
                        </div>

                        {reviewIndex !== null && (
                          <button
                            type="button"
                            onClick={() => setReviewIndex(null)}
                            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Canlıya Dön
                          </button>
                        )}
                      </div>
                    )}

                    {reviewIndex === null && (
                      <div
                        className={`w-full max-w-md mx-auto grid ${
                          config.mode === 'online' ? 'grid-cols-3' : 'grid-cols-2'
                        } gap-1.5 p-1.5 bg-[#12151A] rounded-xl border border-white/12`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveTab('moves')}
                          className={`min-h-[38px] px-2 sm:px-3 py-1.5 text-xs sm:text-[13px] rounded-lg transition-colors whitespace-nowrap flex items-center justify-center text-center cursor-pointer ${
                            activeTab === 'moves'
                              ? 'bg-amber-400 text-[#12151A] font-semibold shadow-sm'
                              : 'bg-[#1B2028] text-gray-200 hover:text-white hover:bg-[#252C37] border border-white/8 font-medium'
                          }`}
                        >
                          Hamleler
                        </button>
                        {config.mode === 'online' && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('chat')}
                            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs sm:text-[13px] rounded-lg transition-colors whitespace-nowrap text-center cursor-pointer ${
                              activeTab === 'chat'
                                ? 'bg-amber-400 text-[#12151A] font-semibold shadow-sm'
                                : unreadChatCount > 0
                                  ? 'bg-amber-400/15 text-amber-300 hover:text-amber-200 border border-amber-400/35 font-semibold'
                                  : 'bg-[#1B2028] text-gray-200 hover:text-white hover:bg-[#252C37] border border-white/8 font-medium'
                            }`}
                          >
                            <span>{unreadChatCount > 0 ? `Sohbet (${unreadChatCount})` : 'Sohbet'}</span>
                            {unreadChatCount > 0 && (
                              <span
                                aria-hidden="true"
                                className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)] animate-pulse shrink-0"
                              />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTab('details')}
                          className={`min-h-[38px] px-2 sm:px-3 py-1.5 text-xs sm:text-[13px] rounded-lg transition-colors whitespace-nowrap flex items-center justify-center text-center cursor-pointer ${
                            activeTab === 'details'
                              ? 'bg-amber-400 text-[#12151A] font-semibold shadow-sm'
                              : 'bg-[#1B2028] text-gray-200 hover:text-white hover:bg-[#252C37] border border-white/8 font-medium'
                          }`}
                        >
                          Ayrıntılı Bilgi
                        </button>
                      </div>
                    )}
                  </div>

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
            <div
              className={`hidden lg:grid px-4 py-2.5 border-b border-white/8 ${
                config.mode === 'online' ? 'grid-cols-4' : 'grid-cols-5'
              } gap-1.5`}
            >
              {config.mode === 'online' ? (
                <button
                  type="button"
                  onClick={handleOfferDraw}
                  disabled={
                    onlineGame?.status !== 'playing' || onlineGame?.drawOfferBy === humanColor
                  }
                  className="min-h-[42px] flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  title="Beraberlik teklif et"
                >
                  <Handshake className="w-4 h-4" />
                  <span>Beraberlik</span>
                </button>
              ) : (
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
              )}

              {config.mode !== 'online' && (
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
              )}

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
                disabled={
                  config.mode === 'online'
                    ? onlineGame?.status !== 'playing'
                    : status !== 'PLAYING'
                }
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
                title="Ayarlar"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Ayarlar</span>
              </button>
            </div>

            {activeTab === 'chat' && config.mode === 'online' && onlineGame && profile ? (
              <Suspense fallback={null}>
                <OnlineChatPanel game={onlineGame} profile={profile} messages={chatMessages} />
              </Suspense>
            ) : activeTab === 'moves' ? (
              <>
                <div className="px-5 py-2.5 border-b border-white/8 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-gray-400">Son Hamleler</span>
                    {lastMoveTimeText && (
                      <span className="text-[11px] font-mono-tabular text-gray-500 whitespace-nowrap">
                        · {lastMoveTimeText}
                      </span>
                    )}
                  </div>
                  {effectiveHistory.length > 0 && (
                    <span className="text-xs font-mono-tabular text-gray-500 shrink-0">
                      {Math.ceil(effectiveHistory.length / 2)}. hamle
                    </span>
                  )}
                </div>

                <div className="flex-1 px-4 py-4 space-y-2.5">
                  {(config.mode === 'local'
                    ? [
                        {
                          side: 'w' as Color,
                          label: 'Beyaz',
                          move: latestMoves.lastWhite,
                        },
                        {
                          side: 'b' as Color,
                          label: 'Siyah',
                          move: latestMoves.lastBlack,
                        },
                      ]
                    : [
                        {
                          side: humanColor,
                          label: 'Sen',
                          move:
                            humanColor === 'w'
                              ? latestMoves.lastWhite
                              : latestMoves.lastBlack,
                        },
                        {
                          side: opponentColor,
                          label:
                            config.mode === 'bot'
                              ? 'Bilgisayar'
                              : resolveOnlineSeatName(opponentColor) || 'Rakip',
                          move:
                            opponentColor === 'w'
                              ? latestMoves.lastWhite
                              : latestMoves.lastBlack,
                        },
                      ]
                  ).map((row) => {
                    const isLatest = latestMoves.mostRecentColor === row.side;
                    const capturedPiece = row.move?.captured;
                    const capturedPieceColor: Color = row.side === 'w' ? 'b' : 'w';
                    return (
                      <div
                        key={row.label}
                        onClick={() => {
                          if (row.move) {
                            setHintMove({ from: row.move.from, to: row.move.to });
                          }
                        }}
                        className={`min-h-[58px] px-4 py-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                          row.move ? 'cursor-pointer hover:border-white/20' : ''
                        } ${
                          isLatest && row.move
                            ? 'bg-amber-400/10 border-amber-400/35'
                            : 'bg-[#12151A] border-white/8'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg border p-1 shrink-0 ${
                              row.side === 'b'
                                ? 'bg-[#F4F4F5] border-white/30 shadow-xs'
                                : 'bg-[#12151A] border-white/15'
                            }`}
                          >
                            <ChessPiece
                              type={row.move ? row.move.piece : 'k'}
                              color={row.side}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-100 truncate">
                              {row.label}
                            </p>
                            <p className="text-xs text-gray-400 truncate">
                              {row.move
                                ? capturedPiece
                                  ? `${PIECE_NAMES_TR[row.move.piece]} · ${PIECE_NAMES_TR[capturedPiece]} aldı`
                                  : PIECE_NAMES_TR[row.move.piece]
                                : 'Henüz hamle yok'}
                            </p>
                          </div>
                        </div>

                        {row.move ? (
                          <div className="flex items-center gap-2 font-mono-tabular text-base font-semibold text-amber-300 shrink-0">
                            <span>{row.move.from}</span>
                            <ArrowRight className="w-4 h-4 text-gray-400" />
                            <span>{row.move.to}</span>
                            {capturedPiece && (
                              <span
                                title={`Alınan taş: ${PIECE_NAMES_TR[capturedPiece]}`}
                                aria-label={`Alınan taş: ${PIECE_NAMES_TR[capturedPiece]}`}
                                className={`inline-flex items-center justify-center w-6 h-6 rounded-md border p-0.5 ml-0.5 ${
                                  capturedPieceColor === 'b'
                                    ? 'bg-[#F4F4F5] border-white/30 shadow-xs'
                                    : 'bg-[#12151A] border-white/15'
                                }`}
                              >
                                <ChessPiece type={capturedPiece} color={capturedPieceColor} />
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-500 shrink-0">—</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="px-4 py-2.5 border-t border-white/8 bg-[#171B22] flex items-center justify-center">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      disabled={effectiveHistory.length === 0 || reviewIndex === -1}
                      onClick={() => setReviewIndex(-1)}
                      className="min-w-[42px] min-h-[40px] flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      aria-label="İlk konum"
                    >
                      <ChevronFirst className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={effectiveHistory.length === 0 || reviewIndex === -1}
                      onClick={() => {
                        if (reviewIndex === null) {
                          setReviewIndex(
                            effectiveHistory.length >= 2 ? effectiveHistory.length - 2 : -1,
                          );
                        } else {
                          setReviewIndex(reviewIndex <= 0 ? -1 : reviewIndex - 1);
                        }
                      }}
                      className="min-w-[42px] min-h-[40px] flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      aria-label="Önceki hamle"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={reviewIndex === null}
                      onClick={() => {
                        if (reviewIndex === null) return;
                        if (reviewIndex + 1 >= effectiveHistory.length - 1) {
                          setReviewIndex(null);
                        } else {
                          setReviewIndex(reviewIndex + 1);
                        }
                      }}
                      className="min-w-[42px] min-h-[40px] flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      aria-label="Sonraki hamle"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={reviewIndex === null}
                      onClick={() => setReviewIndex(null)}
                      className="min-w-[42px] min-h-[40px] flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      aria-label="Son hamle"
                    >
                      <ChevronLast className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <Suspense fallback={null}>
                <DetailedInfoPanel
                  fen={displayedFen}
                  pgnText={pgnText}
                  priorMoves={(reviewIndex === null
                    ? effectiveHistory
                    : reviewIndex === -1
                      ? []
                      : effectiveHistory.slice(0, reviewIndex + 1)
                  ).map((m) => m.uci)}
                  moveCount={
                    reviewIndex === null
                      ? effectiveHistory.length
                      : reviewIndex === -1
                        ? 0
                        : reviewIndex + 1
                  }
                  maiaElo={config.maiaElo}
                  maiaState={maiaState}
                  maiaProgress={maiaProgress}
                  lastWdl={lastAnalysisFen === displayedFen ? lastWdl : null}
                  lastCandidates={lastAnalysisFen === displayedFen ? lastCandidates : []}
                  lastEngineSource={lastEngineSource}
                  startedAtMs={gameStartedAtMs}
                  endedAtMs={gameEndedAtMs}
                  isGameOver={effectiveStatus === 'GAME_OVER'}
                  onHighlightMove={(from, to) => setHintMove({ from, to })}
                />
              </Suspense>
            )}
                  </aside>

                {/* Short-landscape & Desktop Share Action inside side column */}
                <div className="hidden short-landscape:flex desktop:flex items-center justify-center text-xs pt-0.5 pb-1 desktop:pb-0">
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1C2129] hover:bg-[#262C36] border border-white/10 text-xs font-medium text-gray-100 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Paylaş</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Compact Bottom Share Action in Play view (non-desktop, non-short-landscape) */}
            <div className="mt-3 desktop:hidden short-landscape:hidden flex items-center justify-center text-xs pb-1">
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1C2129] hover:bg-[#262C36] border border-white/10 text-xs font-medium text-gray-100 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Paylaş</span>
              </button>
            </div>
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (All views except Home) */}
      {screen !== 'home' && (
        <nav
          aria-label="Ana gezinme"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 h-[calc(4rem+env(safe-area-inset-bottom))] short-landscape:h-[calc(3rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-[#171B22]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-4"
        >
          <button
            type="button"
            onClick={() => navigateToScreen('home')}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-gray-400 active:text-gray-200 transition-colors"
          >
            <Home className="w-5 h-5" />
            <span>Ana Sayfa</span>
          </button>

          <button
            type="button"
            onClick={() => navigateToScreen('games')}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              screen === 'games' ? 'text-amber-300' : 'text-gray-400 active:text-gray-200'
            }`}
          >
            <div className="relative">
              <Gamepad2 className="w-5 h-5" />
              {myTurnGamesCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-amber-400"
                />
              )}
            </div>
            <span>Oyunlarım</span>
          </button>

          <button
            type="button"
            onClick={() => navigateToScreen('friends')}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              screen === 'friends' ? 'text-amber-300' : 'text-gray-400 active:text-gray-200'
            }`}
          >
            <div className="relative">
              <Users className="w-5 h-5" />
              {pendingNotificationsCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-amber-400"
                />
              )}
            </div>
            <span>Arkadaşlar</span>
          </button>

          <button
            type="button"
            onClick={() => navigateToScreen('profile')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              screen === 'profile' ? 'text-amber-300' : 'text-gray-400 active:text-gray-200'
            }`}
          >
            <UserIcon className="w-5 h-5" />
            <span>Profilim</span>
          </button>
        </nav>
      )}

      {shareOpen && (
        <div
          onClick={() => setShareOpen(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl p-5 space-y-3 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2
                id="share-modal-title"
                className="font-display text-lg sm:text-xl font-semibold text-gray-100"
              >
                Uygulamayı Paylaş
              </h2>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="text-xs text-gray-400 hover:text-white px-2 py-1 rounded-md cursor-pointer"
              >
                Kapat
              </button>
            </div>

            <div className="space-y-2">
              <a
                href={whatsappShareHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShareOpen(false)}
                className="min-h-[46px] w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-sm font-medium text-emerald-300 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>WhatsApp&apos;ta Paylaş</span>
              </a>

              <button
                type="button"
                onClick={handleCopyAppLink}
                className="min-h-[46px] w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#12151A] hover:bg-[#262C36] border border-white/10 text-sm font-medium text-gray-200 transition-colors cursor-pointer"
              >
                {copiedAppLink ? (
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 shrink-0" />
                )}
                <span>{copiedAppLink ? 'Bağlantı Kopyalandı' : 'Bağlantıyı Kopyala'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {newGameOpen && (
        <Suspense fallback={null}>
          <NewGameModal
            open={newGameOpen}
            guestName={guestName}
            currentConfig={config}
            initialFriend={inviteFriendTarget}
            onClose={() => {
              setNewGameOpen(false);
              setInviteFriendTarget(null);
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenFriends={() => {
              setNewGameOpen(false);
              setInviteFriendTarget(null);
              navigateToScreen('friends');
            }}
            onStartLocalOrBot={startNewGame}
            onEnterOnlineGame={enterOnlineGame}
          />
        </Suspense>
      )}

      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            open={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            defaultGuestName={guestName}
          />
        </Suspense>
      )}

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            open={settingsOpen}
            settings={settings}
            onChange={handleSettingsChange}
            onOpenInfo={(topic) => setInfoTopic(topic)}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}

      {infoTopic !== null && (
        <Suspense fallback={null}>
          <InfoModal topic={infoTopic} onClose={() => setInfoTopic(null)} />
        </Suspense>
      )}
      <InviteToast
        currentOnlineGameId={onlineGameId}
        hasBottomNav={screen !== 'home'}
        onJoinedGame={(gameId) => {
          if (profile) {
            void joinOnlineRoom(gameId, profile)
              .then((g) => enterOnlineGame(g.id, g.timeControl, g))
              .catch(() => {});
          }
        }}
        onOpenFriends={() => navigateToScreen('friends')}
      />
      <OfflineIndicator />
    </div>
      </PieceSetProvider>
    </BoardThemeProvider>
  );
}

export default App;
