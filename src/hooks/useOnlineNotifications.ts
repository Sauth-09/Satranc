import { useEffect, useRef } from 'react';
import { Color } from 'chess.js';
import {
  closeAbandonedOnlineGame,
  getOnlineAbandonState,
} from '../services/onlineService';
import {
  FriendRequestDoc,
  GameInviteDoc,
  OnlineGameDoc,
  PublicProfile,
} from '../types/online';
import { showAppNotification } from '../utils/notifications';

interface SyncReadyState {
  requests: boolean;
  invites: boolean;
  games: boolean;
}

interface UseOnlineNotificationsParams {
  uid: string | null;
  profile: PublicProfile | null;
  syncReady: SyncReadyState;
  incomingRequests: FriendRequestDoc[];
  incomingInvites: GameInviteDoc[];
  myOnlineGames: OnlineGameDoc[];
  notificationsEnabled: boolean;
  onlineAutoCloseHours: number;
  screen: string;
  configMode: string;
  onlineGameId: string | null;
}

export function useOnlineNotifications({
  uid,
  profile,
  syncReady,
  incomingRequests,
  incomingInvites,
  myOnlineGames,
  notificationsEnabled,
  onlineAutoCloseHours,
  screen,
  configMode,
  onlineGameId,
}: UseOnlineNotificationsParams): void {
  const notificationsEnabledRef = useRef(notificationsEnabled);
  const screenRef = useRef(screen);
  const configModeRef = useRef(configMode);
  const onlineGameIdRef = useRef(onlineGameId);

  const reqInitUidRef = useRef<string | null>(null);
  const seenReqIdsRef = useRef<Set<string>>(new Set());
  const inviteInitUidRef = useRef<string | null>(null);
  const seenInviteIdsRef = useRef<Set<string>>(new Set());
  const gamesInitUidRef = useRef<string | null>(null);
  const prevGameStatesRef = useRef<
    Map<string, { status: OnlineGameDoc['status']; turn: Color; movesLen: number }>
  >(new Map());
  const autoExpiredGamesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
  }, [notificationsEnabled]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    configModeRef.current = configMode;
  }, [configMode]);

  useEffect(() => {
    onlineGameIdRef.current = onlineGameId;
  }, [onlineGameId]);

  // 1. Notification when a new incoming friend request arrives
  useEffect(() => {
    if (!uid || !syncReady.requests) {
      reqInitUidRef.current = null;
      seenReqIdsRef.current.clear();
      return;
    }

    if (reqInitUidRef.current !== uid) {
      reqInitUidRef.current = uid;
      seenReqIdsRef.current = new Set(incomingRequests.map((r) => r.id));
      return;
    }

    const added = incomingRequests.filter((r) => !seenReqIdsRef.current.has(r.id));
    seenReqIdsRef.current = new Set(incomingRequests.map((r) => r.id));

    if (added.length === 0 || !notificationsEnabledRef.current) return;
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
  }, [incomingRequests, syncReady.requests, uid]);

  // 2. Notification when a new game invite arrives (while backgrounded; foreground shows InviteToast)
  useEffect(() => {
    if (!uid || !syncReady.invites) {
      inviteInitUidRef.current = null;
      seenInviteIdsRef.current.clear();
      return;
    }

    if (inviteInitUidRef.current !== uid) {
      inviteInitUidRef.current = uid;
      seenInviteIdsRef.current = new Set(incomingInvites.map((inv) => inv.id));
      return;
    }

    const added = incomingInvites.filter((inv) => !seenInviteIdsRef.current.has(inv.id));
    seenInviteIdsRef.current = new Set(incomingInvites.map((inv) => inv.id));

    if (added.length === 0 || !notificationsEnabledRef.current) return;
    if (document.visibilityState === 'visible' && screenRef.current === 'games') return;

    const first = added[0];
    const senderName = first.fromName?.trim() || 'Bir arkadaşın';
    void showAppNotification({
      title: 'Satranç Maçı Daveti',
      body: `${senderName} seni satranç maçına davet ediyor.`,
      tag: `game-invite-${first.id}`,
    });
  }, [incomingInvites, syncReady.invites, uid]);

  // 3. Notifications when a sent invite is accepted or when it becomes your turn in an active game
  useEffect(() => {
    if (!uid || !profile || !syncReady.games) {
      gamesInitUidRef.current = null;
      prevGameStatesRef.current.clear();
      return;
    }

    if (gamesInitUidRef.current !== uid) {
      gamesInitUidRef.current = uid;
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
        if (notificationsEnabledRef.current && !isViewingThisMatch) {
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

      if (turnBecameMine && notificationsEnabledRef.current && !isViewingThisMatch) {
        void showAppNotification({
          title: 'Sıra Sende',
          body: `${oppName} hamlesini yaptı, hamle sırası sende.`,
          tag: `turn-${g.id}`,
        });
      }
    }

    prevGameStatesRef.current = nextMap;
  }, [myOnlineGames, profile, syncReady.games, uid]);

  // 4. Automatically close online games inactive for the configured duration (72h–168h)
  useEffect(() => {
    if (!uid || !syncReady.games) return;
    const nowMs = Date.now();
    const thresholdHours = onlineAutoCloseHours ?? 72;
    for (const g of myOnlineGames) {
      if (g.status !== 'playing' || autoExpiredGamesRef.current.has(g.id)) continue;
      const state = getOnlineAbandonState(g, uid, thresholdHours, nowMs);
      if (state.isStaleAutoExpire) {
        autoExpiredGamesRef.current.add(g.id);
        void closeAbandonedOnlineGame(g.id, uid, thresholdHours).catch(() => {});
      }
    }
  }, [myOnlineGames, onlineAutoCloseHours, syncReady.games, uid]);
}
