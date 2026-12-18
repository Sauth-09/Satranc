import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ColorPreference, TimeControlOption } from '../components/NewGameModal';
import {
  AppStatsDoc,
  FriendEntry,
  FriendRequestDoc,
  GameInviteDoc,
  OnlineGameDoc,
  PublicProfile,
} from '../types/online';

interface AppStatsDelta {
  registeredUsers?: number;
  guestUsers?: number;
  onlineUsers?: number;
  totalGames?: number;
  ensureOnlineAtLeastOne?: boolean;
}

function clampDelta(value: number | undefined, minDelta: number, maxDelta: number): number {
  if (!value) return 0;
  return Math.max(minDelta, Math.min(maxDelta, Math.trunc(value)));
}

async function adjustAppStats(deltas: AppStatsDelta): Promise<void> {
  const dReg = clampDelta(deltas.registeredUsers, 0, 1);
  const dGuest = clampDelta(deltas.guestUsers, -1, 1);
  const dOnline = clampDelta(deltas.onlineUsers, -1, 1);
  const dGames = clampDelta(deltas.totalGames, 0, 1);
  const ensureOnline = Boolean(deltas.ensureOnlineAtLeastOne);
  if (dReg === 0 && dGuest === 0 && dOnline === 0 && dGames === 0 && !ensureOnline) return;

  const statsRef = doc(db, 'appStats', 'global');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(statsRef);
      if (!snap.exists()) {
        const initOnline = Math.max(ensureOnline ? 1 : 0, Math.min(1, dOnline));
        tx.set(statsRef, {
          registeredUsers: Math.max(0, Math.min(1, dReg)),
          guestUsers: Math.max(0, Math.min(1, dGuest)),
          onlineUsers: initOnline,
          totalGames: Math.max(0, Math.min(1, dGames)),
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const cur = snap.data() as Partial<AppStatsDoc>;
      const nextReg = Math.max(0, Math.min(10_000_000, (cur.registeredUsers ?? 0) + dReg));
      const nextGuest = Math.max(0, Math.min(10_000_000, (cur.guestUsers ?? 0) + dGuest));
      const curOnline = cur.onlineUsers ?? 0;
      const computedOnline = Math.max(0, Math.min(10_000_000, curOnline + dOnline));
      const nextOnline = ensureOnline && computedOnline === 0 ? 1 : computedOnline;
      const nextGames = Math.max(0, Math.min(100_000_000, (cur.totalGames ?? 0) + dGames));

      tx.update(statsRef, {
        registeredUsers: nextReg,
        guestUsers: nextGuest,
        onlineUsers: nextOnline,
        totalGames: nextGames,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Best-effort global counter update; never disrupt core flows
  }
}

export async function recordGlobalGamePlayed(): Promise<void> {
  await adjustAppStats({ totalGames: 1 });
}

export async function saveAdminGlobalStats(values: {
  registeredUsers: number;
  guestUsers: number;
  onlineUsers: number;
  totalGames: number;
}): Promise<void> {
  const path = 'appStats/global';
  const clampCount = (n: number, max: number) =>
    Number.isFinite(n) ? Math.max(0, Math.min(max, Math.trunc(n))) : 0;
  try {
    await setDoc(doc(db, 'appStats', 'global'), {
      registeredUsers: clampCount(values.registeredUsers, 10_000_000),
      guestUsers: clampCount(values.guestUsers, 10_000_000),
      onlineUsers: clampCount(values.onlineUsers, 10_000_000),
      totalGames: clampCount(values.totalGames, 100_000_000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRandomCode(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  }
  return out;
}

export function sanitizeDisplayName(name: string | null | undefined, email?: string | null): string {
  const raw = (name || email?.split('@')[0] || 'Oyuncu').trim();
  const sliced = raw.slice(0, 60);
  return sliced.length >= 1 ? sliced : 'Oyuncu';
}

export function sanitizePhotoUrl(url: string | null | undefined): string {
  const raw = (url || '').trim().slice(0, 500);
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return raw;
    }
  } catch {
    // Reject malformed or non-HTTP(S) URLs
  }
  return '';
}

function parseTimeControlMs(tc: TimeControlOption): { initialMs: number; incrementMs: number } {
  if (tc === 'untimed') return { initialMs: 0, incrementMs: 0 };
  const [baseSec, incSec] = tc.split('+').map(Number);
  return { initialMs: baseSec * 1000, incrementMs: incSec * 1000 };
}

const ensureProfileInFlight = new Map<string, Promise<PublicProfile>>();

export async function ensureUserProfile(
  user: User,
  preferredName?: string,
): Promise<PublicProfile> {
  const uid = user.uid;
  const inFlight = ensureProfileInFlight.get(uid);
  if (inFlight) {
    try {
      const resolved = await inFlight;
      const desiredName = preferredName ? sanitizeDisplayName(preferredName, user.email) : null;
      const needsNameSync = Boolean(desiredName && resolved.displayName !== desiredName);
      if (!needsNameSync) {
        return resolved;
      }
    } catch {
      // Previous in-flight attempt failed; fall through to retry cleanly
    }
  }

  const run = ensureUserProfileInternal(user, preferredName).finally(() => {
    if (ensureProfileInFlight.get(uid) === run) {
      ensureProfileInFlight.delete(uid);
    }
  });
  ensureProfileInFlight.set(uid, run);
  return run;
}

async function ensureUserProfileInternal(
  user: User,
  preferredName?: string,
): Promise<PublicProfile> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const publicPath = `publicProfiles/${uid}`;
  const displayName = sanitizeDisplayName(preferredName || user.displayName, user.email);
  const photoUrl = sanitizePhotoUrl(user.photoURL);
  const email = (user.email || '').trim().slice(0, 200);

  let existingPrivate: Record<string, unknown> | null = null;
  let existingPublic: PublicProfile | null = null;

  try {
    const [privSnap, pubSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'publicProfiles', uid)),
    ]);
    if (privSnap.exists()) existingPrivate = privSnap.data();
    if (pubSnap.exists()) existingPublic = pubSnap.data() as PublicProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, publicPath);
  }

  if (existingPrivate && existingPublic) {
    const resolvedDisplayName = existingPublic.displayName?.trim()
      ? existingPublic.displayName.trim().slice(0, 60)
      : displayName;
    const prevEmail = typeof existingPrivate.email === 'string' ? existingPrivate.email : '';
    const alreadyCounted = existingPrivate.statsCounted === true;
    const needsAccountCount = !alreadyCounted;
    const upgradedFromGuest = alreadyCounted && prevEmail === '' && !user.isAnonymous && email !== '';
    const transitionedOnline = !existingPublic.isOnline;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'publicProfiles', uid), {
        displayName: resolvedDisplayName,
        photoUrl,
        isOnline: true,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (prevEmail !== email || needsAccountCount) {
        batch.update(doc(db, 'users', uid), {
          email,
          statsCounted: true,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, publicPath);
    }

    if (needsAccountCount || upgradedFromGuest || transitionedOnline) {
      await adjustAppStats({
        registeredUsers: (needsAccountCount && !user.isAnonymous) || upgradedFromGuest ? 1 : 0,
        guestUsers: needsAccountCount && user.isAnonymous ? 1 : upgradedFromGuest ? -1 : 0,
        onlineUsers: transitionedOnline ? 1 : 0,
        ensureOnlineAtLeastOne: true,
      });
    }

    return {
      ...existingPublic,
      displayName: resolvedDisplayName,
      photoUrl,
      isOnline: true,
    };
  }

  let assignedCode = (existingPrivate?.friendCode as string | undefined) || '';
  let friendCodeDocExists = false;
  if (!assignedCode) {
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = generateRandomCode(6);
      try {
        const snap = await getDoc(doc(db, 'friendCodes', candidate));
        if (!snap.exists()) {
          assignedCode = candidate;
          break;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `friendCodes/${candidate}`);
      }
    }
    if (!assignedCode) {
      assignedCode = generateRandomCode(6);
    }
  } else {
    try {
      const snap = await getDoc(doc(db, 'friendCodes', assignedCode));
      friendCodeDocExists = snap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `friendCodes/${assignedCode}`);
    }
  }

  try {
    const batch = writeBatch(db);
    if (!existingPrivate) {
      batch.set(doc(db, 'users', uid), {
        uid,
        email,
        friendCode: assignedCode,
        statsCounted: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (existingPrivate.statsCounted !== true) {
      batch.update(doc(db, 'users', uid), {
        email,
        statsCounted: true,
        updatedAt: serverTimestamp(),
      });
    }
    if (!existingPublic) {
      batch.set(doc(db, 'publicProfiles', uid), {
        uid,
        displayName,
        photoUrl,
        friendCode: assignedCode,
        isOnline: true,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (!friendCodeDocExists) {
      batch.set(doc(db, 'friendCodes', assignedCode), {
        code: assignedCode,
        uid,
        displayName,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  const needsAccountCount = !existingPrivate || existingPrivate.statsCounted !== true;
  if (needsAccountCount || !existingPublic?.isOnline) {
    const isGuest = user.isAnonymous;
    await adjustAppStats({
      registeredUsers: needsAccountCount && !isGuest ? 1 : 0,
      guestUsers: needsAccountCount && isGuest ? 1 : 0,
      onlineUsers: !existingPublic?.isOnline ? 1 : 0,
      ensureOnlineAtLeastOne: true,
    });
  }

  return {
    uid,
    displayName,
    photoUrl,
    friendCode: assignedCode,
    isOnline: true,
    lastSeenAt: null,
    updatedAt: null,
  };
}

export async function updatePresence(profile: PublicProfile, isOnline: boolean): Promise<void> {
  const path = `publicProfiles/${profile.uid}`;
  try {
    await updateDoc(doc(db, 'publicProfiles', profile.uid), {
      displayName: profile.displayName.slice(0, 60),
      photoUrl: profile.photoUrl.slice(0, 500),
      isOnline,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncPresenceTransition(
  profile: PublicProfile,
  isOnline: boolean,
): Promise<void> {
  const pubRef = doc(db, 'publicProfiles', profile.uid);
  const statsRef = doc(db, 'appStats', 'global');
  try {
    await runTransaction(db, async (tx) => {
      const [pubSnap, statsSnap] = await Promise.all([tx.get(pubRef), tx.get(statsRef)]);
      if (!pubSnap.exists()) return;
      const prevOnline = Boolean((pubSnap.data() as Partial<PublicProfile>).isOnline);

      tx.update(pubRef, {
        displayName: profile.displayName.slice(0, 60),
        photoUrl: profile.photoUrl.slice(0, 500),
        isOnline,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const curOnline = statsSnap.exists()
        ? Math.max(0, Number((statsSnap.data() as Partial<AppStatsDoc>).onlineUsers ?? 0))
        : 0;
      const shouldHealOnline = isOnline && (!statsSnap.exists() || curOnline === 0);
      if (prevOnline === isOnline && !shouldHealOnline) return;

      const delta = prevOnline === isOnline ? 1 : isOnline ? 1 : -1;
      if (!statsSnap.exists()) {
        tx.set(statsRef, {
          registeredUsers: 0,
          guestUsers: 0,
          onlineUsers: isOnline ? 1 : 0,
          totalGames: 0,
          updatedAt: serverTimestamp(),
        });
      } else {
        const cur = statsSnap.data() as Partial<AppStatsDoc>;
        const nextOnline = Math.max(0, Math.min(10_000_000, curOnline + delta));
        tx.update(statsRef, {
          registeredUsers: cur.registeredUsers ?? 0,
          guestUsers: cur.guestUsers ?? 0,
          onlineUsers: nextOnline,
          totalGames: cur.totalGames ?? 0,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch {
    // Fallback to direct presence write if transaction fails
    await updatePresence(profile, isOnline).catch(() => {});
  }
}

export async function updateProfileDisplayName(
  profile: PublicProfile,
  rawName: string,
): Promise<string> {
  const clean = rawName.trim();
  if (clean.length < 1) {
    throw new Error('Lütfen en az 1 karakterlik bir görünen ad girin.');
  }
  if (clean.length > 60) {
    throw new Error('Görünen ad en fazla 60 karakter olabilir.');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'publicProfiles', profile.uid), {
    displayName: clean,
    isOnline: true,
    lastSeenAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (/^[A-Z2-9]{6}$/.test(profile.friendCode)) {
    batch.update(doc(db, 'friendCodes', profile.friendCode), {
      displayName: clean,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicProfiles/${profile.uid}`);
  }

  return clean;
}

export async function sendFriendRequestByCode(
  myProfile: PublicProfile,
  rawCode: string,
): Promise<string> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(code)) {
    throw new Error('Lütfen 6 haneli geçerli bir arkadaş kodu girin.');
  }

  if (code === myProfile.friendCode) {
    throw new Error('Kendi arkadaş kodunuzu ekleyemezsiniz.');
  }

  let lookupSnap;
  try {
    lookupSnap = await getDoc(doc(db, 'friendCodes', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `friendCodes/${code}`);
  }

  if (!lookupSnap.exists()) {
    throw new Error('Bu arkadaş koduna sahip bir oyuncu bulunamadı.');
  }

  const targetUid = lookupSnap.data().uid as string;
  if (targetUid === myProfile.uid) {
    throw new Error('Kendi arkadaş kodunuzu ekleyemezsiniz.');
  }

  let alreadyFriendSnap;
  try {
    alreadyFriendSnap = await getDoc(doc(db, 'users', myProfile.uid, 'friends', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${myProfile.uid}/friends/${targetUid}`);
  }
  if (alreadyFriendSnap.exists()) {
    throw new Error('Bu oyuncu zaten arkadaş listenizde.');
  }

  // Check if there is already a pending request between these two users (single-field queries avoid composite index requirements)
  try {
    const qOut = query(
      collection(db, 'friendRequests'),
      where('fromUid', '==', myProfile.uid),
      limit(50),
    );
    const qIn = query(
      collection(db, 'friendRequests'),
      where('toUid', '==', myProfile.uid),
      limit(50),
    );
    const [outSnap, inSnap] = await Promise.all([getDocs(qOut), getDocs(qIn)]);
    const hasOutPending = outSnap.docs.some((d) => {
      const data = d.data();
      return data.toUid === targetUid && data.status === 'pending';
    });
    const hasInPending = inSnap.docs.some((d) => {
      const data = d.data();
      return data.fromUid === targetUid && data.status === 'pending';
    });
    if (hasOutPending) {
      throw new Error('Bu oyuncuya zaten arkadaşlık isteği gönderdiniz.');
    }
    if (hasInPending) {
      throw new Error('Bu oyuncudan zaten bekleyen bir arkadaşlık isteğiniz var.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('zaten')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, 'friendRequests');
  }

  let targetProfileSnap;
  try {
    targetProfileSnap = await getDoc(doc(db, 'publicProfiles', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `publicProfiles/${targetUid}`);
  }
  if (!targetProfileSnap.exists()) {
    throw new Error('Oyuncu profili bulunamadı.');
  }
  const targetProfile = targetProfileSnap.data() as PublicProfile;

  const reqRef = doc(collection(db, 'friendRequests'));
  try {
    await writeBatch(db)
      .set(reqRef, {
        fromUid: myProfile.uid,
        fromName: myProfile.displayName.slice(0, 60),
        fromPhoto: myProfile.photoUrl.slice(0, 500),
        fromCode: myProfile.friendCode,
        toUid: targetUid,
        toName: sanitizeDisplayName(targetProfile.displayName),
        toCode: targetProfile.friendCode,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      .commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `friendRequests/${reqRef.id}`);
  }

  return sanitizeDisplayName(targetProfile.displayName);
}

export async function acceptFriendRequest(
  myProfile: PublicProfile,
  req: FriendRequestDoc,
): Promise<void> {
  let latestFromName = sanitizeDisplayName(req.fromName);
  let latestFromPhoto = sanitizePhotoUrl(req.fromPhoto);

  try {
    const senderSnap = await getDoc(doc(db, 'publicProfiles', req.fromUid));
    if (senderSnap.exists()) {
      const senderData = senderSnap.data() as PublicProfile;
      latestFromName = sanitizeDisplayName(senderData.displayName || req.fromName);
      latestFromPhoto = sanitizePhotoUrl(senderData.photoUrl ?? req.fromPhoto);
    }
  } catch {
    // Fallback to request snapshot if profile lookup fails
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'friendRequests', req.id), {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', myProfile.uid, 'friends', req.fromUid), {
    friendUid: req.fromUid,
    displayName: latestFromName,
    photoUrl: latestFromPhoto,
    friendCode: req.fromCode,
    requestId: req.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', req.fromUid, 'friends', myProfile.uid), {
    friendUid: myProfile.uid,
    displayName: myProfile.displayName.slice(0, 60),
    photoUrl: myProfile.photoUrl.slice(0, 500),
    friendCode: myProfile.friendCode,
    requestId: req.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `friendRequests/${req.id}`);
  }
}

export async function syncFriendEntryProfile(
  myUid: string,
  friendUid: string,
  displayName: string,
  photoUrl: string,
): Promise<void> {
  await updateDoc(doc(db, 'users', myUid, 'friends', friendUid), {
    displayName: sanitizeDisplayName(displayName),
    photoUrl: sanitizePhotoUrl(photoUrl),
    updatedAt: serverTimestamp(),
  });
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendRequests/${requestId}`);
  }
}

export async function removeFriend(myUid: string, friendUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', myUid, 'friends', friendUid));
  batch.delete(doc(db, 'users', friendUid, 'friends', myUid));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${myUid}/friends/${friendUid}`);
  }
}

export async function createOnlineRoom(params: {
  hostProfile: PublicProfile;
  colorPref: ColorPreference;
  timeControl: TimeControlOption;
  invitedFriend?: FriendEntry | null;
}): Promise<string> {
  const { hostProfile, colorPref, timeControl, invitedFriend } = params;
  const gameId = generateRandomCode(8);
  const resolvedHostColor: Color =
    colorPref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorPref;
  const { initialMs } = parseTimeControlMs(timeControl);
  const initialFen = new Chess().fen();

  const batch = writeBatch(db);
  batch.set(doc(db, 'games', gameId), {
    hostUid: hostProfile.uid,
    whiteUid: resolvedHostColor === 'w' ? hostProfile.uid : '',
    whiteName: resolvedHostColor === 'w' ? hostProfile.displayName.slice(0, 60) : '',
    blackUid: resolvedHostColor === 'b' ? hostProfile.uid : '',
    blackName: resolvedHostColor === 'b' ? hostProfile.displayName.slice(0, 60) : '',
    invitedUid: invitedFriend ? invitedFriend.friendUid : '',
    status: 'waiting',
    fen: initialFen,
    turn: 'w',
    moves: [],
    timeControl,
    whiteTimeMs: initialMs,
    blackTimeMs: initialMs,
    lastMoveAt: serverTimestamp(),
    drawOfferBy: '',
    winner: '',
    endReason: '',
    rematchRequestedBy: '',
    rematchGameId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (invitedFriend) {
    const inviteRef = doc(collection(db, 'gameInvites'));
    batch.set(inviteRef, {
      fromUid: hostProfile.uid,
      fromName: hostProfile.displayName.slice(0, 60),
      toUid: invitedFriend.friendUid,
      toName: invitedFriend.displayName.slice(0, 60),
      gameId,
      timeControl,
      hostColorPreference: colorPref,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `games/${gameId}`);
  }

  return gameId;
}

export async function joinOnlineRoom(gameId: string, myProfile: PublicProfile): Promise<OnlineGameDoc> {
  const cleanId = gameId.trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(cleanId)) {
    throw new Error('Geçersiz oda kodu.');
  }

  const gameRef = doc(db, 'games', cleanId);
  let didStartMatch = false;
  try {
    const joined = await runTransaction<OnlineGameDoc>(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) {
        throw new Error('Oyun odası bulunamadı.');
      }
      const data = snap.data() as Omit<OnlineGameDoc, 'id'>;

      if (data.whiteUid === myProfile.uid || data.blackUid === myProfile.uid) {
        return { id: snap.id, ...data };
      }

      if (data.status !== 'waiting') {
        throw new Error('Bu maç odası dolmuş veya sona ermiş.');
      }

      if (data.invitedUid && data.invitedUid !== myProfile.uid) {
        throw new Error('Bu oda yalnızca davet edilen oyuncuya özel.');
      }

      if (data.whiteUid === '') {
        didStartMatch = true;
        tx.update(gameRef, {
          whiteUid: myProfile.uid,
          whiteName: myProfile.displayName.slice(0, 60),
          status: 'playing',
          lastMoveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          id: snap.id,
          ...data,
          whiteUid: myProfile.uid,
          whiteName: myProfile.displayName.slice(0, 60),
          status: 'playing',
        };
      }

      if (data.blackUid === '') {
        didStartMatch = true;
        tx.update(gameRef, {
          blackUid: myProfile.uid,
          blackName: myProfile.displayName.slice(0, 60),
          status: 'playing',
          lastMoveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          id: snap.id,
          ...data,
          blackUid: myProfile.uid,
          blackName: myProfile.displayName.slice(0, 60),
          status: 'playing',
        };
      }

      throw new Error('Bu oyun odasında boş koltuk yok.');
    });

    if (didStartMatch) {
      void adjustAppStats({ totalGames: 1 });
    }
    return joined;
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes('oda') ||
        error.message.includes('koltuk') ||
        error.message.includes('özel')
      ) {
        throw error;
      }
      if (error.message.includes('permission-denied') || error.message.includes('Missing or insufficient permissions')) {
        throw new Error('Bu oyun odası sona ermiş veya erişiminiz yok.');
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, `games/${cleanId}`);
  }
}

export async function acceptGameInvite(
  invite: GameInviteDoc,
  myProfile: PublicProfile,
): Promise<string> {
  await joinOnlineRoom(invite.gameId, myProfile);
  try {
    await updateDoc(doc(db, 'gameInvites', invite.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gameInvites/${invite.id}`);
  }
  return invite.gameId;
}

export async function declineGameInvite(inviteId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'gameInvites', inviteId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gameInvites/${inviteId}`);
  }
}

export async function cancelWaitingRoom(gameId: string): Promise<void> {
  const gameRef = doc(db, 'games', gameId);
  let cancelledHostUid: string | null = null;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) return;
      const data = snap.data() as Omit<OnlineGameDoc, 'id'>;
      if (data.status !== 'waiting') return;
      cancelledHostUid = data.hostUid;
      tx.update(gameRef, {
        status: 'finished',
        winner: '',
        endReason: 'Oda İptal Edildi',
        drawOfferBy: '',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${gameId}`);
  }

  if (cancelledHostUid) {
    try {
      const q = query(
        collection(db, 'gameInvites'),
        where('fromUid', '==', cancelledHostUid),
        limit(25),
      );
      const snap = await getDocs(q);
      const pendingForRoom = snap.docs.filter((d) => {
        const inv = d.data();
        return inv.gameId === gameId && inv.status === 'pending';
      });
      if (pendingForRoom.length > 0) {
        const batch = writeBatch(db);
        for (const d of pendingForRoom) {
          batch.update(d.ref, {
            status: 'cancelled',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch {
      // Best-effort invite cleanup
    }
  }
}

export async function submitOnlineMove(params: {
  gameId: string;
  uid: string;
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
}): Promise<boolean> {
  const { gameId, uid, from, to, promotion = 'q' } = params;
  const gameRef = doc(db, 'games', gameId);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) return false;
      const data = snap.data() as Omit<OnlineGameDoc, 'id'>;
      if (data.status !== 'playing') return false;

      const isPlayersTurn =
        (data.turn === 'w' && data.whiteUid === uid) ||
        (data.turn === 'b' && data.blackUid === uid);
      if (!isPlayersTurn) return false;

      const chess = new Chess(data.fen);
      let move;
      try {
        move = chess.move({ from, to, promotion });
      } catch {
        return false;
      }

      const { incrementMs } = parseTimeControlMs(data.timeControl);
      let nextWhiteMs = data.whiteTimeMs;
      let nextBlackMs = data.blackTimeMs;
      let timedOutWinner: '' | 'w' | 'b' = '';

      if (data.timeControl !== 'untimed' && data.moves.length >= 1 && data.lastMoveAt) {
        const elapsedMs = Math.max(0, Date.now() - data.lastMoveAt.toMillis());
        if (move.color === 'w') {
          nextWhiteMs = Math.max(0, data.whiteTimeMs - elapsedMs);
          if (nextWhiteMs === 0) {
            timedOutWinner = 'b';
          } else {
            nextWhiteMs = Math.min(3_600_000, nextWhiteMs + incrementMs);
          }
        } else {
          nextBlackMs = Math.max(0, data.blackTimeMs - elapsedMs);
          if (nextBlackMs === 0) {
            timedOutWinner = 'w';
          } else {
            nextBlackMs = Math.min(3_600_000, nextBlackMs + incrementMs);
          }
        }
      }

      let nextStatus: 'playing' | 'finished' = 'playing';
      let nextWinner: '' | 'w' | 'b' | 'draw' = '';
      let nextEndReason = '';

      if (timedOutWinner) {
        nextStatus = 'finished';
        nextWinner = timedOutWinner;
        nextEndReason = 'Süre Doldu';
      } else if (chess.isGameOver()) {
        nextStatus = 'finished';
        if (chess.isCheckmate()) {
          nextWinner = chess.turn() === 'w' ? 'b' : 'w';
          nextEndReason = 'Şah Mat';
        } else if (chess.isStalemate()) {
          nextWinner = 'draw';
          nextEndReason = 'Pat';
        } else if (chess.isThreefoldRepetition()) {
          nextWinner = 'draw';
          nextEndReason = 'Üçlü Konum Tekrarı';
        } else if (chess.isInsufficientMaterial()) {
          nextWinner = 'draw';
          nextEndReason = 'Yetersiz Materyal';
        } else {
          nextWinner = 'draw';
          nextEndReason = '50 Hamle Kuralı';
        }
      }

      const moveEntry = `${move.from}${move.to}${move.promotion ?? ''}|${move.san}`;
      const nextMoves = [...data.moves, moveEntry].slice(0, 400);

      tx.update(gameRef, {
        fen: chess.fen(),
        turn: chess.turn(),
        moves: nextMoves,
        whiteTimeMs: nextWhiteMs,
        blackTimeMs: nextBlackMs,
        lastMoveAt: serverTimestamp(),
        drawOfferBy: '',
        status: nextStatus,
        winner: nextWinner,
        endReason: nextEndReason,
        updatedAt: serverTimestamp(),
      });

      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${gameId}`);
  }
}

export async function offerDrawOnline(gameId: string, myColor: Color): Promise<void> {
  const gameRef = doc(db, 'games', gameId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) return;
      const data = snap.data() as Omit<OnlineGameDoc, 'id'>;
      if (data.status !== 'playing') return;
      tx.update(gameRef, {
        drawOfferBy: myColor,
        status: 'playing',
        winner: '',
        endReason: '',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${gameId}`);
  }
}

export async function respondDrawOnline(gameId: string, accept: boolean): Promise<void> {
  const gameRef = doc(db, 'games', gameId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) return;
      const data = snap.data() as Omit<OnlineGameDoc, 'id'>;
      if (data.status !== 'playing' || !data.drawOfferBy) return;
      if (accept) {
        tx.update(gameRef, {
          drawOfferBy: '',
          status: 'finished',
          winner: 'draw',
          endReason: 'Anlaşmalı Beraberlik',
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(gameRef, {
          drawOfferBy: '',
          status: 'playing',
          winner: '',
          endReason: '',
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${gameId}`);
  }
}

export async function resignOnline(gameId: string, myColor: Color): Promise<void> {
  const gameRef = doc(db, 'games', gameId);
  const winner: Color = myColor === 'w' ? 'b' : 'w';
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) return;
      const data = snap.data() as Omit<OnlineGameDoc, 'id'>;
      if (data.status !== 'playing') return;
      tx.update(gameRef, {
        status: 'finished',
        winner,
        endReason: 'Terk',
        drawOfferBy: '',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${gameId}`);
  }
}

export async function claimTimeoutOnline(gameId: string, loserColor: Color): Promise<void> {
  const gameRef = doc(db, 'games', gameId);
  const winner: Color = loserColor === 'w' ? 'b' : 'w';
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) return;
      const data = snap.data() as Omit<OnlineGameDoc, 'id'>;
      if (data.status !== 'playing' || data.timeControl === 'untimed' || data.moves.length === 0) {
        return;
      }
      if (!data.lastMoveAt) return;
      const elapsed = Date.now() - data.lastMoveAt.toMillis();
      const remaining = loserColor === 'w' ? data.whiteTimeMs - elapsed : data.blackTimeMs - elapsed;
      if (remaining > 500) return;

      tx.update(gameRef, {
        status: 'finished',
        winner,
        endReason: 'Süre Doldu',
        whiteTimeMs: loserColor === 'w' ? 0 : data.whiteTimeMs,
        blackTimeMs: loserColor === 'b' ? 0 : data.blackTimeMs,
        drawOfferBy: '',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${gameId}`);
  }
}

export const DEFAULT_AUTO_CLOSE_HOURS = 72;
const MAX_AUTO_CLOSE_HOURS = 168;

function clampAutoCloseHours(hours?: number): number {
  if (!Number.isFinite(hours)) return DEFAULT_AUTO_CLOSE_HOURS;
  return Math.min(MAX_AUTO_CLOSE_HOURS, Math.max(DEFAULT_AUTO_CLOSE_HOURS, Math.round(Number(hours))));
}

interface OnlineAbandonState {
  timedOutSide: Color | null;
  canClaimTimeoutWin: boolean;
  isStaleAutoExpire: boolean;
  inactiveMs: number;
}

export function getOnlineAbandonState(
  game: OnlineGameDoc,
  uid: string | null,
  autoCloseHours: number = DEFAULT_AUTO_CLOSE_HOURS,
  nowMs: number = Date.now(),
): OnlineAbandonState {
  if (game.status !== 'playing' || !uid) {
    return {
      timedOutSide: null,
      canClaimTimeoutWin: false,
      isStaleAutoExpire: false,
      inactiveMs: 0,
    };
  }
  const myColor: Color | null =
    game.whiteUid === uid ? 'w' : game.blackUid === uid ? 'b' : null;
  if (!myColor) {
    return {
      timedOutSide: null,
      canClaimTimeoutWin: false,
      isStaleAutoExpire: false,
      inactiveMs: 0,
    };
  }

  const lastActivityMs =
    game.lastMoveAt?.toMillis() ??
    game.updatedAt?.toMillis() ??
    game.createdAt?.toMillis() ??
    nowMs;
  const inactiveMs = Math.max(0, nowMs - lastActivityMs);

  let timedOutSide: Color | null = null;
  if (game.timeControl !== 'untimed' && game.moves.length >= 1 && game.lastMoveAt) {
    const elapsed = Math.max(0, nowMs - game.lastMoveAt.toMillis());
    const activeClockMs = game.turn === 'w' ? game.whiteTimeMs : game.blackTimeMs;
    if (activeClockMs - elapsed <= 0) {
      timedOutSide = game.turn;
    }
  }

  const canClaimTimeoutWin = timedOutSide !== null && timedOutSide !== myColor;
  const thresholdHours = clampAutoCloseHours(autoCloseHours);
  const isStaleAutoExpire = inactiveMs >= thresholdHours * 60 * 60 * 1000;

  return {
    timedOutSide,
    canClaimTimeoutWin,
    isStaleAutoExpire,
    inactiveMs,
  };
}

export async function closeAbandonedOnlineGame(
  gameId: string,
  uid: string,
  autoCloseHours: number = DEFAULT_AUTO_CLOSE_HOURS,
): Promise<boolean> {
  const gameRef = doc(db, 'games', gameId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) return false;
      const data = snap.data() as Omit<OnlineGameDoc, 'id'>;
      const gameDoc: OnlineGameDoc = { id: snap.id, ...data };
      const state = getOnlineAbandonState(gameDoc, uid, autoCloseHours);
      if (data.status !== 'playing' || !state.isStaleAutoExpire) {
        return false;
      }

      tx.update(gameRef, {
        status: 'finished',
        winner: '',
        endReason: 'Uzun Süre Hamle Yapılmadı',
        drawOfferBy: '',
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${gameId}`);
  }
}

export async function requestOrAcceptRematch(
  game: OnlineGameDoc,
  myProfile: PublicProfile,
): Promise<string | null> {
  const myColor: Color = game.whiteUid === myProfile.uid ? 'w' : 'b';
  const opponentColor: Color = myColor === 'w' ? 'b' : 'w';

  if (game.rematchGameId) {
    return game.rematchGameId;
  }

  if (game.rematchRequestedBy === opponentColor) {
    const newGameId = generateRandomCode(8);
    const { initialMs } = parseTimeControlMs(game.timeControl);
    const myNextColor: Color = myColor === 'w' ? 'b' : 'w';
    const opponentUid = myColor === 'w' ? game.blackUid : game.whiteUid;

    const batch = writeBatch(db);
    batch.set(doc(db, 'games', newGameId), {
      hostUid: myProfile.uid,
      whiteUid: myNextColor === 'w' ? myProfile.uid : '',
      whiteName: myNextColor === 'w' ? myProfile.displayName.slice(0, 60) : '',
      blackUid: myNextColor === 'b' ? myProfile.uid : '',
      blackName: myNextColor === 'b' ? myProfile.displayName.slice(0, 60) : '',
      invitedUid: opponentUid,
      status: 'waiting',
      fen: new Chess().fen(),
      turn: 'w',
      moves: [],
      timeControl: game.timeControl,
      whiteTimeMs: initialMs,
      blackTimeMs: initialMs,
      lastMoveAt: serverTimestamp(),
      drawOfferBy: '',
      winner: '',
      endReason: '',
      rematchRequestedBy: '',
      rematchGameId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'games', game.id), {
      rematchRequestedBy: myColor,
      rematchGameId: newGameId,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `games/${game.id}`);
    }
    return newGameId;
  }

  try {
    await updateDoc(doc(db, 'games', game.id), {
      rematchRequestedBy: myColor,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${game.id}`);
  }
  return null;
}

export async function sendGameMessage(params: {
  game: OnlineGameDoc;
  sender: PublicProfile;
  text: string;
  isPreset: boolean;
}): Promise<void> {
  const { game, sender, text, isPreset } = params;
  const trimmed = text.trim().slice(0, 120);
  if (!trimmed || !game.whiteUid || !game.blackUid) return;

  const msgRef = doc(collection(db, 'games', game.id, 'messages'));
  try {
    await writeBatch(db)
      .set(msgRef, {
        senderUid: sender.uid,
        senderName: sender.displayName.slice(0, 60),
        whiteUid: game.whiteUid,
        blackUid: game.blackUid,
        text: trimmed,
        isPreset,
        createdAt: serverTimestamp(),
      })
      .commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `games/${game.id}/messages/${msgRef.id}`);
  }
}

export type AbuseReportReason = 'harassment' | 'spam' | 'inappropriate_name' | 'other';

export async function submitAbuseReport(params: {
  game: OnlineGameDoc;
  reporterUid: string;
  reportedUid: string;
  reason: AbuseReportReason;
  messageExcerpt?: string;
}): Promise<void> {
  const { game, reporterUid, reportedUid, reason, messageExcerpt } = params;
  if (!reporterUid || !reportedUid || reporterUid === reportedUid || !game.id) {
    throw new Error('Geçersiz bildirim bilgisi.');
  }

  const excerpt = (messageExcerpt ?? '').trim().slice(0, 120);
  const reportRef = doc(collection(db, 'abuseReports'));
  try {
    await writeBatch(db)
      .set(reportRef, {
        reporterUid,
        reportedUid,
        gameId: game.id,
        reason,
        messageExcerpt: excerpt,
        createdAt: serverTimestamp(),
      })
      .commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `abuseReports/${reportRef.id}`);
  }
}

export async function deleteUserAccountData(uid: string, friendCode?: string): Promise<void> {
  if (!uid) return;

  let resolvedCode = friendCode && /^[A-Z2-9]{6}$/.test(friendCode) ? friendCode : '';
  if (!resolvedCode) {
    try {
      const privSnap = await getDoc(doc(db, 'users', uid));
      const storedCode = privSnap.exists() ? (privSnap.data()?.friendCode as string | undefined) : '';
      if (storedCode && /^[A-Z2-9]{6}$/.test(storedCode)) {
        resolvedCode = storedCode;
      }
    } catch {
      // Proceed with cleanup even if private doc lookup fails
    }
  }

  const refsToDelete: ReturnType<typeof doc>[] = [];

  // 1. Accepted friends (both own subcollection and reciprocal friend entry)
  try {
    const friendsSnap = await getDocs(query(collection(db, 'users', uid, 'friends'), limit(200)));
    for (const d of friendsSnap.docs) {
      refsToDelete.push(d.ref);
      refsToDelete.push(doc(db, 'users', d.id, 'friends', uid));
    }
  } catch {
    // Best-effort subcollection cleanup
  }

  // 2. Friend requests (outgoing & incoming)
  try {
    const [outReqSnap, inReqSnap] = await Promise.all([
      getDocs(query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(200))),
      getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(200))),
    ]);
    for (const d of outReqSnap.docs) refsToDelete.push(d.ref);
    for (const d of inReqSnap.docs) refsToDelete.push(d.ref);
  } catch {
    // Best-effort request cleanup
  }

  // 3. Game invites (outgoing & incoming)
  try {
    const [outInvSnap, inInvSnap] = await Promise.all([
      getDocs(query(collection(db, 'gameInvites'), where('fromUid', '==', uid), limit(200))),
      getDocs(query(collection(db, 'gameInvites'), where('toUid', '==', uid), limit(200))),
    ]);
    for (const d of outInvSnap.docs) refsToDelete.push(d.ref);
    for (const d of inInvSnap.docs) refsToDelete.push(d.ref);
  } catch {
    // Best-effort invite cleanup
  }

  // Commit related records in bounded chunks (Firestore batch max is 500)
  const seenPaths = new Set<string>();
  const uniqueRefs = refsToDelete.filter((ref) => {
    if (seenPaths.has(ref.path)) return false;
    seenPaths.add(ref.path);
    return true;
  });

  const CHUNK_SIZE = 350;
  for (let i = 0; i < uniqueRefs.length; i += CHUNK_SIZE) {
    const chunk = uniqueRefs.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    try {
      await batch.commit();
    } catch {
      // Continue deleting primary account documents even if a reciprocal cleanup fails
    }
  }

  // 4. Delete friendCode lookup, public profile, and private user record last
  const finalBatch = writeBatch(db);
  if (resolvedCode) {
    finalBatch.delete(doc(db, 'friendCodes', resolvedCode));
  }
  finalBatch.delete(doc(db, 'publicProfiles', uid));
  finalBatch.delete(doc(db, 'users', uid));

  try {
    await finalBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

