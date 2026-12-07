import { Chess, Color } from 'chess.js';
import { getOnlineAbandonState } from '../services/onlineService';
import { LocalGameSlot, PlayerStatsSummary } from '../types/localGames';
import { OnlineGameDoc } from '../types/online';
import { getDifficultyLabel } from './difficulty';

const GAMES_STORAGE_KEY = 'satranc_local_games_v1';
const STATS_STORAGE_KEY = 'satranc_local_stats_v1';
const GUEST_NAME_KEY = 'satranc_guest_display_name_v1';
const DISMISSED_ONLINE_KEY = 'satranc_dismissed_online_v1';
const MAX_LOCAL_SLOTS = 20;

export const EMPTY_STATS: PlayerStatsSummary = {
  played: 0,
  wins: 0,
  draws: 0,
  losses: 0,
};

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function createLocalGameId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `loc_${Date.now().toString(36)}_${rand}`;
}

export function loadLocalGames(): LocalGameSlot[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(GAMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as LocalGameSlot[])
      .filter((item) => item && typeof item.id === 'string' && typeof item.fen === 'string')
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

function persistLocalGames(slots: LocalGameSlot[]): LocalGameSlot[] {
  const sorted = [...slots].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'PLAYING' ? -1 : 1;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
  const trimmed = sorted.slice(0, MAX_LOCAL_SLOTS);
  if (hasStorage()) {
    try {
      window.localStorage.setItem(GAMES_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage quota errors
    }
  }
  return trimmed;
}

export function upsertLocalGame(slot: LocalGameSlot): LocalGameSlot[] {
  const existing = loadLocalGames();
  const idx = existing.findIndex((g) => g.id === slot.id);
  const next =
    idx >= 0
      ? existing.map((g, i) => (i === idx ? slot : g))
      : [slot, ...existing];
  return persistLocalGames(next);
}

export function deleteLocalGame(gameId: string): LocalGameSlot[] {
  const existing = loadLocalGames();
  return persistLocalGames(existing.filter((g) => g.id !== gameId));
}

export function loadLocalStats(): PlayerStatsSummary {
  if (!hasStorage()) return { ...EMPTY_STATS };
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { ...EMPTY_STATS };
    const parsed = JSON.parse(raw) as Partial<PlayerStatsSummary>;
    return {
      played: Number.isFinite(parsed.played) ? Math.max(0, Number(parsed.played)) : 0,
      wins: Number.isFinite(parsed.wins) ? Math.max(0, Number(parsed.wins)) : 0,
      draws: Number.isFinite(parsed.draws) ? Math.max(0, Number(parsed.draws)) : 0,
      losses: Number.isFinite(parsed.losses) ? Math.max(0, Number(parsed.losses)) : 0,
    };
  } catch {
    return { ...EMPTY_STATS };
  }
}

export function recordLocalBotResult(slot: LocalGameSlot): {
  stats: PlayerStatsSummary;
  updatedSlot: LocalGameSlot;
} {
  const current = loadLocalStats();
  if (slot.mode !== 'bot' || slot.status !== 'GAME_OVER' || !slot.result || slot.countedInStats) {
    return { stats: current, updatedSlot: slot };
  }

  const next: PlayerStatsSummary = {
    played: current.played + 1,
    wins: current.wins + (slot.result.winner === slot.humanColor ? 1 : 0),
    draws: current.draws + (slot.result.winner === 'draw' ? 1 : 0),
    losses:
      current.losses +
      (slot.result.winner !== 'draw' && slot.result.winner !== slot.humanColor ? 1 : 0),
  };

  if (hasStorage()) {
    try {
      window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const updatedSlot: LocalGameSlot = { ...slot, countedInStats: true };
  upsertLocalGame(updatedSlot);
  return { stats: next, updatedSlot };
}

export function loadGuestDisplayName(): string {
  if (!hasStorage()) return 'Misafir Oyuncu';
  try {
    const raw = window.localStorage.getItem(GUEST_NAME_KEY);
    const trimmed = raw?.trim() || '';
    return trimmed.length >= 1 ? trimmed.slice(0, 60) : 'Misafir Oyuncu';
  } catch {
    return 'Misafir Oyuncu';
  }
}

export function saveGuestDisplayName(name: string): string {
  const clean = name.trim().slice(0, 60) || 'Misafir Oyuncu';
  if (hasStorage()) {
    try {
      window.localStorage.setItem(GUEST_NAME_KEY, clean);
    } catch {
      // ignore
    }
  }
  return clean;
}

export function computeOnlineStats(games: OnlineGameDoc[], uid: string | null): PlayerStatsSummary {
  if (!uid) return { ...EMPTY_STATS };
  const stats: PlayerStatsSummary = { ...EMPTY_STATS };
  for (const g of games) {
    if (g.status !== 'finished' || !g.winner) continue;
    const isWhite = g.whiteUid === uid;
    const isBlack = g.blackUid === uid;
    if (!isWhite && !isBlack) continue;
    stats.played += 1;
    if (g.winner === 'draw') {
      stats.draws += 1;
    } else if ((isWhite && g.winner === 'w') || (isBlack && g.winner === 'b')) {
      stats.wins += 1;
    } else {
      stats.losses += 1;
    }
  }
  return stats;
}

export function mergeStats(a: PlayerStatsSummary, b: PlayerStatsSummary): PlayerStatsSummary {
  return {
    played: a.played + b.played,
    wins: a.wins + b.wins,
    draws: a.draws + b.draws,
    losses: a.losses + b.losses,
  };
}

export function isMyTurnInLocalSlot(slot: LocalGameSlot): boolean {
  if (slot.status !== 'PLAYING') return false;
  if (slot.mode === 'local') return true;
  try {
    const turn = new Chess(slot.fen).turn();
    return turn === slot.humanColor;
  } catch {
    return false;
  }
}

export function isMyTurnInOnlineGame(game: OnlineGameDoc, uid: string | null): boolean {
  if (!uid || game.status !== 'playing') return false;
  if (game.turn === 'w') return game.whiteUid === uid;
  return game.blackUid === uid;
}

export function loadDismissedOnlineGames(): Record<string, number> {
  if (!hasStorage()) return {};
  try {
    const raw = window.localStorage.getItem(DISMISSED_ONLINE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function dismissOnlineGame(gameId: string, updatedAtMs: number): Record<string, number> {
  const current = loadDismissedOnlineGames();
  const next = { ...current, [gameId]: Math.max(updatedAtMs, Date.now()) };
  if (hasStorage()) {
    try {
      window.localStorage.setItem(DISMISSED_ONLINE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export interface UnifiedGameCardItem {
  key: string;
  source: 'local' | 'online';
  mode: 'bot' | 'local' | 'online';
  title: string;
  subtitle: string;
  statusLabel: string;
  isMyTurn: boolean;
  isWaitingOpponent: boolean;
  fen: string;
  flipped: boolean;
  moveCount: number;
  updatedAtMs: number;
  timedOutSide?: Color | null;
  canClaimTimeoutWin?: boolean;
  canCloseNeutrally?: boolean;
  localSlot?: LocalGameSlot;
  onlineGame?: OnlineGameDoc;
}

export function buildUnifiedActiveGames(
  localSlots: LocalGameSlot[],
  onlineGames: OnlineGameDoc[],
  uid: string | null,
  dismissedOnlineMap: Record<string, number> = {},
): UnifiedGameCardItem[] {
  const items: UnifiedGameCardItem[] = [];

  for (const slot of localSlots) {
    if (slot.status !== 'PLAYING') continue;
    const turn = (() => {
      try {
        return new Chess(slot.fen).turn();
      } catch {
        return 'w';
      }
    })();
    const myTurn = isMyTurnInLocalSlot(slot);
    const diffLabel = getDifficultyLabel(slot.maiaElo);
    const title = slot.mode === 'bot' ? `Bilgisayar · ${diffLabel}` : 'Aynı Ekran (2 Kişilik)';
    const colorText =
      slot.mode === 'bot'
        ? slot.humanColor === 'w'
          ? 'Beyaz sensin'
          : 'Siyah sensin'
        : turn === 'w'
          ? 'Sıra Beyazda'
          : 'Sıra Siyahta';
    items.push({
      key: `local:${slot.id}`,
      source: 'local',
      mode: slot.mode,
      title,
      subtitle: `${colorText} · ${slot.moves.length} hamle`,
      statusLabel:
        slot.mode === 'local'
          ? turn === 'w'
            ? 'Beyaz Sırada'
            : 'Siyah Sırada'
          : myTurn
            ? 'Sıra Sende'
            : 'Bilgisayar Bekleniyor',
      isMyTurn: myTurn,
      isWaitingOpponent: false,
      fen: slot.fen,
      flipped: slot.mode === 'bot' && slot.humanColor === 'b',
      moveCount: slot.moves.length,
      updatedAtMs: slot.updatedAt || slot.createdAt || 0,
      localSlot: slot,
    });
  }

  const nowMs = Date.now();
  for (const game of onlineGames) {
    if (game.status === 'finished') continue;
    const updatedAtMs = game.updatedAt?.toMillis() ?? game.createdAt?.toMillis() ?? 0;
    const dismissedAt = dismissedOnlineMap[game.id];
    if (dismissedAt !== undefined && updatedAtMs <= dismissedAt) {
      continue;
    }

    const amWhite = Boolean(uid && game.whiteUid === uid);
    const myColor: Color = amWhite ? 'w' : 'b';
    const opponentName = amWhite
      ? game.blackName || 'Rakip bekleniyor...'
      : game.whiteName || 'Rakip bekleniyor...';
    const isWaiting = game.status === 'waiting';
    const myTurn = isMyTurnInOnlineGame(game, uid);
    const abandon = getOnlineAbandonState(game, uid, nowMs);

    let statusLabel = isWaiting
      ? 'Rakip Katılımı Bekleniyor'
      : myTurn
        ? 'Sıra Sende'
        : 'Rakip Bekleniyor';

    if (!isWaiting) {
      if (abandon.canClaimTimeoutWin) {
        statusLabel = 'Rakibin Süresi Doldu';
      } else if (abandon.timedOutSide === myColor) {
        statusLabel = 'Süren Doldu';
      } else if (!myTurn && abandon.inactiveMs >= 24 * 60 * 60 * 1000) {
        const days = Math.floor(abandon.inactiveMs / (24 * 60 * 60 * 1000));
        statusLabel = days >= 2 ? `Rakip ${days} gündür yanıt vermedi` : 'Rakip 1+ gündür yanıt vermedi';
      }
    }

    items.push({
      key: `online:${game.id}`,
      source: 'online',
      mode: 'online',
      title: isWaiting ? `Online Oda (${game.id})` : opponentName,
      subtitle: `${amWhite ? 'Beyaz sensin' : 'Siyah sensin'} · ${game.moves.length} hamle`,
      statusLabel,
      isMyTurn: myTurn,
      isWaitingOpponent: isWaiting,
      fen: game.fen,
      flipped: !amWhite,
      moveCount: game.moves.length,
      updatedAtMs,
      timedOutSide: abandon.timedOutSide,
      canClaimTimeoutWin: abandon.canClaimTimeoutWin,
      canCloseNeutrally: abandon.canCloseNeutrally,
      onlineGame: game,
    });
  }

  items.sort((a, b) => {
    if (Boolean(a.canClaimTimeoutWin) !== Boolean(b.canClaimTimeoutWin)) {
      return a.canClaimTimeoutWin ? -1 : 1;
    }
    if (a.isMyTurn !== b.isMyTurn) return a.isMyTurn ? -1 : 1;
    if (a.isWaitingOpponent !== b.isWaitingOpponent) return a.isWaitingOpponent ? 1 : -1;
    return b.updatedAtMs - a.updatedAtMs;
  });

  return items;
}
