import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, OperationType, reportFirestoreError } from '../firebase';
import {
  deleteUserAccountData,
  ensureUserProfile,
  sanitizeDisplayName,
  sanitizePhotoUrl,
  syncFriendEntryProfile,
  syncPresenceTransition,
  updatePresence,
  updateProfileDisplayName,
} from '../services/onlineService';
import {
  FriendEntry,
  FriendRequestDoc,
  GameInviteDoc,
  isProfileOnline,
  OnlineGameDoc,
  PublicProfile,
} from '../types/online';
import { isAndroidWebViewEnvironment } from '../utils/notifications';

type AuthProviderKind = 'anonymous' | 'password' | 'google';
type AuthStateHint = 'signed_in' | 'signed_out' | null;

interface CachedAuthProfile {
  uid: string;
  displayName: string;
  friendCode?: string;
  photoUrl?: string;
  isAnonymous?: boolean;
}

const CACHED_PROFILE_KEY = 'satranc_cached_profile_v1';
const AUTH_HINT_KEY = 'satranc_auth_hint_v1';

function loadCachedAuthProfile(): CachedAuthProfile | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAuthProfile>;
    if (!parsed?.uid || !parsed?.displayName) return null;
    return {
      uid: String(parsed.uid),
      displayName: sanitizeDisplayName(String(parsed.displayName)),
      friendCode: typeof parsed.friendCode === 'string' ? parsed.friendCode : undefined,
      photoUrl: sanitizePhotoUrl(parsed.photoUrl),
      isAnonymous: Boolean(parsed.isAnonymous),
    };
  } catch {
    return null;
  }
}

function saveCachedAuthProfile(next: CachedAuthProfile | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!next) {
      window.localStorage.removeItem(CACHED_PROFILE_KEY);
      return;
    }
    window.localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function loadAuthHint(): AuthStateHint {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(AUTH_HINT_KEY);
    return raw === 'signed_in' || raw === 'signed_out' ? raw : null;
  } catch {
    return null;
  }
}

function saveAuthHint(next: Exclude<AuthStateHint, null>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(AUTH_HINT_KEY, next);
  } catch {
    // ignore storage errors
  }
}

interface AuthContextValue {
  user: User | null;
  profile: PublicProfile | null;
  cachedProfile: CachedAuthProfile | null;
  authHint: AuthStateHint;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  authProviderType: AuthProviderKind | null;
  isAnonymousGuest: boolean;
  friends: FriendEntry[];
  friendProfiles: Record<string, PublicProfile>;
  incomingRequests: FriendRequestDoc[];
  outgoingRequests: FriendRequestDoc[];
  incomingInvites: GameInviteDoc[];
  myOnlineGames: OnlineGameDoc[];
  syncReady: {
    requests: boolean;
    invites: boolean;
    games: boolean;
  };
  isFriendOnline: (uid: string) => boolean;
  signInAsGuest: (displayName: string) => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  sendVerificationEmail: () => Promise<boolean>;
  linkGuestWithEmail: (email: string, password: string) => Promise<boolean>;
  linkGuestWithGoogle: () => Promise<boolean>;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  deleteAccount: (currentPassword?: string) => Promise<boolean>;
  updateDisplayName: (nextName: string) => Promise<string>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapFirebaseAuthError(error: unknown, fallbackMessage: string): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Bu giriş yöntemi henüz Firebase Console ayarlarından etkinleştirilmemiş.';
    case 'auth/invalid-email':
      return 'Lütfen geçerli bir e-posta adresi girin.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-posta adresi veya şifre hatalı.';
    case 'auth/email-already-in-use':
      return 'Bu e-posta adresi zaten kayıtlı. Giriş Yap sekmesini kullanabilirsiniz.';
    case 'auth/credential-already-in-use':
      return 'Bu hesap başka bir kullanıcıya bağlı. Doğrudan o hesapla giriş yapabilirsiniz.';
    case 'auth/weak-password':
      return 'Şifreniz en az 6 karakter olmalıdır.';
    case 'auth/too-many-requests':
      return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.';
    case 'auth/network-request-failed':
      return 'Ağ bağlantısı kurulamadı. İnternet bağlantınızı kontrol edin.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Giriş penceresi kapatıldı. İstediğiniz zaman tekrar deneyebilirsiniz.';
    case 'auth/popup-blocked':
      return isAndroidWebViewEnvironment()
        ? 'APK içinde Google açılır penceresi desteklenmiyor. E-posta ve şifreyle veya misafir olarak giriş yapabilirsiniz.'
        : 'Tarayıcı açılır pencereyi engelledi. Lütfen açılır pencerelere izin verin.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Bu ortamda açılır pencere ile Google girişi desteklenmiyor. E-posta ve şifreyle veya misafir olarak giriş yapabilirsiniz.';
    case 'auth/unauthorized-domain':
      return `Bu alan adı (${window.location.hostname}) henüz Firebase Yetkili Alan Adları listesinde değil.`;
    case 'auth/requires-recent-login':
      return 'Güvenlik için bu işlemden önce yeniden giriş yapmanız gerekiyor.';
    case 'auth/provider-already-linked':
      return 'Bu hesap zaten başka bir giriş yöntemine bağlı.';
    default:
      return fallbackMessage;
  }
}

function resolveProviderKind(user: User | null): AuthProviderKind | null {
  if (!user) return null;
  if (user.isAnonymous) return 'anonymous';
  if (user.providerData.some((p) => p.providerId === 'google.com')) return 'google';
  return 'password';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [cachedProfile, setCachedProfile] = useState<CachedAuthProfile | null>(() =>
    loadCachedAuthProfile(),
  );
  const [authHint, setAuthHint] = useState<AuthStateHint>(() => loadAuthHint());
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const pendingDisplayNameRef = useRef<string | null>(null);

  const [rawFriends, setRawFriends] = useState<FriendEntry[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<Record<string, PublicProfile>>({});
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestDoc[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestDoc[]>([]);
  const [rawIncomingInvites, setRawIncomingInvites] = useState<GameInviteDoc[]>([]);
  const [rawOnlineGames, setRawOnlineGames] = useState<OnlineGameDoc[]>([]);
  const [syncReady, setSyncReady] = useState<{
    requests: boolean;
    invites: boolean;
    games: boolean;
  }>({ requests: false, invites: false, games: false });
  const syncedFriendProfileRef = useRef<Record<string, string>>({});
  const friendProfileUnsubsRef = useRef<Map<string, () => void>>(new Map());
  const profileRef = useRef<PublicProfile | null>(null);
  const lastPresenceRef = useRef<boolean | null>(null);

  useEffect(() => {
    profileRef.current = profile;
    if (profile) {
      const snapshot: CachedAuthProfile = {
        uid: profile.uid,
        displayName: sanitizeDisplayName(profile.displayName),
        friendCode: profile.friendCode,
        photoUrl: sanitizePhotoUrl(profile.photoUrl),
        isAnonymous: user?.isAnonymous ?? false,
      };
      setCachedProfile(snapshot);
      saveCachedAuthProfile(snapshot);
      setAuthHint('signed_in');
      saveAuthHint('signed_in');
    }
  }, [profile, user?.isAnonymous]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        profileRef.current = null;
        setCachedProfile(null);
        saveCachedAuthProfile(null);
        setAuthHint('signed_out');
        saveAuthHint('signed_out');
        lastPresenceRef.current = null;
        setRawFriends([]);
        setFriendProfiles({});
        setIncomingRequests([]);
        setOutgoingRequests([]);
        setRawIncomingInvites([]);
        setRawOnlineGames([]);
        setSyncReady({ requests: false, invites: false, games: false });
        syncedFriendProfileRef.current = {};
        setAuthReady(true);
        return;
      }

      setAuthHint('signed_in');
      saveAuthHint('signed_in');
      const preferred = pendingDisplayNameRef.current || undefined;
      pendingDisplayNameRef.current = null;
      try {
        const ensured = await ensureUserProfile(nextUser, preferred);
        setProfile(ensured);
        setAuthError(null);
        lastPresenceRef.current = ensured.isOnline;
      } catch (err) {
        console.error('Profil oluşturma hatası:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to own public profile + friends + requests + game invites when signed in
  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    setSyncReady({ requests: false, invites: false, games: false });

    let inReqReady = false;
    let invitesReady = false;
    let whiteReady = false;
    let blackReady = false;
    let hostReady = false;
    let gamesReady = false;

    const unsubProfile = onSnapshot(
      doc(db, 'publicProfiles', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as PublicProfile);
        }
      },
      (error) => reportFirestoreError(error, OperationType.GET, `publicProfiles/${uid}`),
    );

    const unsubFriends = onSnapshot(
      query(collection(db, 'users', uid, 'friends'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as FriendEntry);
        list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'tr'));
        setRawFriends(list);
      },
      (error) => reportFirestoreError(error, OperationType.LIST, `users/${uid}/friends`),
    );

    const unsubInReq = onSnapshot(
      query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) }))
          .filter((r) => r.status === 'pending');
        setIncomingRequests(list);
        if (!inReqReady) {
          inReqReady = true;
          setSyncReady((prev) => (prev.requests ? prev : { ...prev, requests: true }));
        }
      },
      (error) => reportFirestoreError(error, OperationType.LIST, 'friendRequests'),
    );

    const unsubOutReq = onSnapshot(
      query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) }))
          .filter((r) => r.status === 'pending');
        setOutgoingRequests(list);
      },
      (error) => reportFirestoreError(error, OperationType.LIST, 'friendRequests'),
    );

    const unsubInvites = onSnapshot(
      query(collection(db, 'gameInvites'), where('toUid', '==', uid), limit(50)),
      (snap) => {
        const now = Date.now();
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<GameInviteDoc, 'id'>) }))
          .filter((inv) => {
            if (inv.status !== 'pending') return false;
            if (!inv.createdAt) return true;
            return now - inv.createdAt.toMillis() < 24 * 60 * 60 * 1000;
          });
        setRawIncomingInvites(list);
        if (!invitesReady) {
          invitesReady = true;
          setSyncReady((prev) => (prev.invites ? prev : { ...prev, invites: true }));
        }
      },
      (error) => reportFirestoreError(error, OperationType.LIST, 'gameInvites'),
    );

    const whiteMap = new Map<string, OnlineGameDoc>();
    const blackMap = new Map<string, OnlineGameDoc>();
    const hostMap = new Map<string, OnlineGameDoc>();

    const syncMergedGames = () => {
      const merged = new Map<string, OnlineGameDoc>();
      for (const [id, g] of whiteMap) merged.set(id, g);
      for (const [id, g] of blackMap) merged.set(id, g);
      for (const [id, g] of hostMap) merged.set(id, g);
      const list = Array.from(merged.values()).sort(
        (a, b) =>
          (b.updatedAt?.toMillis() ?? b.createdAt?.toMillis() ?? 0) -
          (a.updatedAt?.toMillis() ?? a.createdAt?.toMillis() ?? 0),
      );
      setRawOnlineGames(list);
      if (!gamesReady && whiteReady && blackReady && hostReady) {
        gamesReady = true;
        setSyncReady((prev) => (prev.games ? prev : { ...prev, games: true }));
      }
    };

    const unsubWhiteGames = onSnapshot(
      query(collection(db, 'games'), where('whiteUid', '==', uid), limit(100)),
      (snap) => {
        whiteMap.clear();
        for (const d of snap.docs) {
          whiteMap.set(d.id, { id: d.id, ...(d.data() as Omit<OnlineGameDoc, 'id'>) });
        }
        whiteReady = true;
        syncMergedGames();
      },
      (error) => reportFirestoreError(error, OperationType.LIST, 'games'),
    );

    const unsubBlackGames = onSnapshot(
      query(collection(db, 'games'), where('blackUid', '==', uid), limit(100)),
      (snap) => {
        blackMap.clear();
        for (const d of snap.docs) {
          blackMap.set(d.id, { id: d.id, ...(d.data() as Omit<OnlineGameDoc, 'id'>) });
        }
        blackReady = true;
        syncMergedGames();
      },
      (error) => reportFirestoreError(error, OperationType.LIST, 'games'),
    );

    const unsubHostGames = onSnapshot(
      query(collection(db, 'games'), where('hostUid', '==', uid), limit(100)),
      (snap) => {
        hostMap.clear();
        for (const d of snap.docs) {
          hostMap.set(d.id, { id: d.id, ...(d.data() as Omit<OnlineGameDoc, 'id'>) });
        }
        hostReady = true;
        syncMergedGames();
      },
      (error) => reportFirestoreError(error, OperationType.LIST, 'games'),
    );

    return () => {
      setSyncReady({ requests: false, invites: false, games: false });
      unsubProfile();
      unsubFriends();
      unsubInReq();
      unsubOutReq();
      unsubInvites();
      unsubWhiteGames();
      unsubBlackGames();
      unsubHostGames();
    };
  }, [user]);

  // Subscribe incrementally to each accepted friend's public profile (avoids re-subscribing existing listeners)
  useEffect(() => {
    const unsubsMap = friendProfileUnsubsRef.current;

    if (!user || rawFriends.length === 0) {
      unsubsMap.forEach((unsub) => unsub());
      unsubsMap.clear();
      setFriendProfiles({});
      return;
    }

    const watchedFriends = rawFriends.slice(0, 50);
    const activeIds = new Set(watchedFriends.map((f) => f.friendUid));

    // Unsubscribe removed friends
    for (const [uidKey, unsub] of unsubsMap.entries()) {
      if (!activeIds.has(uidKey)) {
        unsub();
        unsubsMap.delete(uidKey);
      }
    }

    setFriendProfiles((prev) => {
      let changed = false;
      const next: Record<string, PublicProfile> = {};
      for (const [id, prof] of Object.entries(prev)) {
        if (activeIds.has(id)) {
          next[id] = prof;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    // Subscribe only to newly added friends (bounded)
    for (const f of watchedFriends) {
      if (unsubsMap.has(f.friendUid)) continue;
      const unsub = onSnapshot(
        doc(db, 'publicProfiles', f.friendUid),
        (snap) => {
          if (snap.exists()) {
            const p = snap.data() as PublicProfile;
            setFriendProfiles((prev) => ({ ...prev, [f.friendUid]: p }));
          }
        },
        (error) =>
          reportFirestoreError(error, OperationType.GET, `publicProfiles/${f.friendUid}`),
      );
      unsubsMap.set(f.friendUid, unsub);
    }
  }, [rawFriends, user]);

  // Cleanup all friend profile listeners only on unmount or user sign-out
  useEffect(() => {
    const unsubsMap = friendProfileUnsubsRef.current;
    return () => {
      unsubsMap.forEach((unsub) => unsub());
      unsubsMap.clear();
    };
  }, [user]);

  // Keep persisted users/{uid}/friends/{friendUid} docs synced with friends' latest public displayName/photoUrl
  useEffect(() => {
    if (!user || rawFriends.length === 0) return;

    for (const f of rawFriends) {
      const live = friendProfiles[f.friendUid];
      if (!live) continue;

      const liveName = sanitizeDisplayName(live.displayName);
      const livePhoto = sanitizePhotoUrl(live.photoUrl);
      if (liveName === f.displayName && livePhoto === f.photoUrl) continue;

      const syncKey = `${user.uid}:${f.friendUid}:${liveName}:${livePhoto}`;
      if (syncedFriendProfileRef.current[f.friendUid] === syncKey) continue;
      syncedFriendProfileRef.current[f.friendUid] = syncKey;

      syncFriendEntryProfile(user.uid, f.friendUid, liveName, livePhoto).catch(() => {
        delete syncedFriendProfileRef.current[f.friendUid];
      });
    }
  }, [friendProfiles, rawFriends, user]);

  // Presence heartbeat every 120 seconds (with freshness check) + visibility/pagehide transition tracking
  const hasProfile = Boolean(profile);
  useEffect(() => {
    if (!user || !hasProfile) return;

    const interval = window.setInterval(() => {
      const current = profileRef.current;
      if (!current) return;
      if (document.visibilityState === 'visible') {
        if (lastPresenceRef.current === false) {
          lastPresenceRef.current = true;
          void syncPresenceTransition(current, true);
        } else {
          const lastSeenMs = current.lastSeenAt?.toMillis?.() ?? 0;
          if (lastSeenMs > 0 && Date.now() - lastSeenMs < 100_000) return;
          lastPresenceRef.current = true;
          updatePresence(current, true).catch(() => {});
        }
      }
    }, 120_000);

    const handleVisibility = () => {
      const current = profileRef.current;
      if (!current) return;
      const nextOnline = document.visibilityState === 'visible';
      if (lastPresenceRef.current === nextOnline) return;
      lastPresenceRef.current = nextOnline;
      void syncPresenceTransition(current, nextOnline);
    };

    const handlePageHide = () => {
      const current = profileRef.current;
      if (!current || lastPresenceRef.current === false) return;
      lastPresenceRef.current = false;
      void syncPresenceTransition(current, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [hasProfile, user]);

  const signInAsGuest = useCallback(async (displayName: string): Promise<boolean> => {
    const clean = displayName.trim().slice(0, 60);
    if (!clean) {
      setAuthError('Lütfen devam etmeden önce bir takma ad girin.');
      return false;
    }
    setSigningIn(true);
    setAuthError(null);
    pendingDisplayNameRef.current = clean;
    try {
      const cred = await signInAnonymously(auth);
      await updateProfile(cred.user, { displayName: clean }).catch(() => {});
      const ensured = await ensureUserProfile(cred.user, clean);
      setProfile(ensured);
      setAuthError(null);
      lastPresenceRef.current = ensured.isOnline;
      return true;
    } catch (error: unknown) {
      pendingDisplayNameRef.current = null;
      setAuthError(
        mapFirebaseAuthError(error, 'Misafir oturumu başlatılamadı. Lütfen tekrar deneyin.'),
      );
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<boolean> => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('Lütfen e-posta adresinizi ve şifrenizi girin.');
      return false;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      return true;
    } catch (error: unknown) {
      setAuthError(
        mapFirebaseAuthError(error, 'E-posta ile giriş yapılamadı. Lütfen tekrar deneyin.'),
      );
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string): Promise<boolean> => {
      const cleanName = displayName.trim().slice(0, 60);
      const cleanEmail = email.trim();
      if (!cleanName) {
        setAuthError('Lütfen görünen adınızı girin.');
        return false;
      }
      if (!cleanEmail) {
        setAuthError('Lütfen geçerli bir e-posta adresi girin.');
        return false;
      }
      if (password.length < 6) {
        setAuthError('Şifreniz en az 6 karakter olmalıdır.');
        return false;
      }
      setSigningIn(true);
      setAuthError(null);
      pendingDisplayNameRef.current = cleanName;
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        await sendEmailVerification(cred.user).catch(() => {});
        const ensured = await ensureUserProfile(cred.user, cleanName);
        setProfile(ensured);
        setAuthError(null);
        lastPresenceRef.current = ensured.isOnline;
        return true;
      } catch (error: unknown) {
        pendingDisplayNameRef.current = null;
        setAuthError(
          mapFirebaseAuthError(error, 'Hesap oluşturulamadı. Lütfen tekrar deneyin.'),
        );
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError('Şifre sıfırlama bağlantısı için e-posta adresinizi girin.');
      return false;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return true;
    } catch (error: unknown) {
      setAuthError(
        mapFirebaseAuthError(error, 'Şifre sıfırlama e-postası gönderilemedi.'),
      );
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const sendVerificationEmail = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setSigningIn(true);
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (error: unknown) {
      setAuthError(
        mapFirebaseAuthError(error, 'Doğrulama e-postası gönderilemedi. Biraz sonra tekrar deneyin.'),
      );
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const linkGuestWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      const current = auth.currentUser;
      if (!current || !current.isAnonymous) return false;
      const cleanEmail = email.trim();
      if (!cleanEmail) {
        setAuthError('Lütfen geçerli bir e-posta adresi girin.');
        return false;
      }
      if (password.length < 6) {
        setAuthError('Şifreniz en az 6 karakter olmalıdır.');
        return false;
      }
      setSigningIn(true);
      setAuthError(null);
      try {
        const credential = EmailAuthProvider.credential(cleanEmail, password);
        const res = await linkWithCredential(current, credential);
        await res.user.reload().catch(() => {});
        await sendEmailVerification(res.user).catch(() => {});
        const refreshed = auth.currentUser ?? res.user;
        setUser(refreshed);
        const ensured = await ensureUserProfile(refreshed, profile?.displayName);
        setProfile(ensured);
        return true;
      } catch (error: unknown) {
        setAuthError(
          mapFirebaseAuthError(error, 'E-posta hesaba bağlanamadı. Lütfen tekrar deneyin.'),
        );
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [profile?.displayName],
  );

  const linkGuestWithGoogle = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current || !current.isAnonymous) return false;
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await linkWithPopup(current, googleProvider);
      await res.user.reload().catch(() => {});
      const refreshed = auth.currentUser ?? res.user;
      setUser(refreshed);
      const ensured = await ensureUserProfile(refreshed, profile?.displayName);
      setProfile(ensured);
      return true;
    } catch (error: unknown) {
      setAuthError(
        mapFirebaseAuthError(error, 'Google hesabı bağlanamadı. Lütfen tekrar deneyin.'),
      );
      return false;
    } finally {
      setSigningIn(false);
    }
  }, [profile?.displayName]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (error: unknown) {
      setAuthError(
        mapFirebaseAuthError(error, 'Google ile giriş yapılamadı. Lütfen tekrar deneyin.'),
      );
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (profile && lastPresenceRef.current !== false) {
      lastPresenceRef.current = false;
      await syncPresenceTransition(profile, false).catch(() => {});
    }
    setCachedProfile(null);
    saveCachedAuthProfile(null);
    setAuthHint('signed_out');
    saveAuthHint('signed_out');
    await signOut(auth);
  }, [profile]);

  const deleteAccount = useCallback(
    async (currentPassword?: string): Promise<boolean> => {
      const current = auth.currentUser;
      if (!current) return false;

      setSigningIn(true);
      setAuthError(null);

      try {
        const providerKind = resolveProviderKind(current);

        // Re-authenticate BEFORE deleting Firestore records so a failed credential check never orphans data
        if (providerKind === 'password') {
          if (!current.email || !currentPassword) {
            setAuthError('Hesabınızı silmek için mevcut şifrenizi girin.');
            return false;
          }
          const credential = EmailAuthProvider.credential(current.email, currentPassword);
          await reauthenticateWithCredential(current, credential);
        } else if (providerKind === 'google') {
          await reauthenticateWithPopup(current, googleProvider);
        }

        if (profile && lastPresenceRef.current !== false) {
          lastPresenceRef.current = false;
          await syncPresenceTransition(profile, false).catch(() => {});
        }

        await deleteUserAccountData(current.uid, profile?.friendCode);
        await deleteUser(current);

        setCachedProfile(null);
        saveCachedAuthProfile(null);
        setAuthHint('signed_out');
        saveAuthHint('signed_out');
        setProfile(null);
        setUser(null);
        return true;
      } catch (error: unknown) {
        setAuthError(
          mapFirebaseAuthError(
            error,
            'Hesap silinemedi. Lütfen yeniden giriş yapıp tekrar deneyin.',
          ),
        );
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [profile],
  );

  const updateDisplayName = useCallback(
    async (nextName: string): Promise<string> => {
      if (!profile) {
        throw new Error('Görünen ad güncellemek için giriş yapmalısınız.');
      }
      const saved = await updateProfileDisplayName(profile, nextName);
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: saved }).catch(() => {});
      }
      setProfile((prev) => (prev ? { ...prev, displayName: saved } : prev));
      return saved;
    },
    [profile],
  );

  const friends = useMemo<FriendEntry[]>(() => {
    return rawFriends
      .map((f) => {
        const live = friendProfiles[f.friendUid];
        if (!live) return f;
        const liveName = live.displayName?.trim()
          ? sanitizeDisplayName(live.displayName)
          : f.displayName;
        const livePhoto =
          live.photoUrl !== undefined ? sanitizePhotoUrl(live.photoUrl) : f.photoUrl;
        if (liveName === f.displayName && livePhoto === f.photoUrl) return f;
        return {
          ...f,
          displayName: liveName,
          photoUrl: livePhoto,
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'tr'));
  }, [friendProfiles, rawFriends]);

  const incomingInvites = useMemo<GameInviteDoc[]>(() => {
    return rawIncomingInvites.map((inv) => {
      const live = friendProfiles[inv.fromUid];
      if (!live?.displayName?.trim()) return inv;
      const liveName = sanitizeDisplayName(live.displayName);
      return liveName === inv.fromName ? inv : { ...inv, fromName: liveName };
    });
  }, [friendProfiles, rawIncomingInvites]);

  const myOnlineGames = useMemo<OnlineGameDoc[]>(() => {
    return rawOnlineGames.map((g) => {
      const nextWhiteName =
        g.whiteUid === profile?.uid && profile.displayName?.trim()
          ? sanitizeDisplayName(profile.displayName)
          : friendProfiles[g.whiteUid]?.displayName?.trim()
            ? sanitizeDisplayName(friendProfiles[g.whiteUid].displayName)
            : g.whiteName;
      const nextBlackName =
        g.blackUid === profile?.uid && profile.displayName?.trim()
          ? sanitizeDisplayName(profile.displayName)
          : friendProfiles[g.blackUid]?.displayName?.trim()
            ? sanitizeDisplayName(friendProfiles[g.blackUid].displayName)
            : g.blackName;
      if (nextWhiteName === g.whiteName && nextBlackName === g.blackName) return g;
      return {
        ...g,
        whiteName: nextWhiteName,
        blackName: nextBlackName,
      };
    });
  }, [friendProfiles, profile?.displayName, profile?.uid, rawOnlineGames]);

  const isFriendOnline = useCallback(
    (uid: string) => isProfileOnline(friendProfiles[uid]),
    [friendProfiles],
  );

  const authProviderType = useMemo(() => resolveProviderKind(user), [user]);
  const isAnonymousGuest = Boolean(user?.isAnonymous);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      cachedProfile,
      authHint,
      authReady,
      signingIn,
      authError,
      authProviderType,
      isAnonymousGuest,
      friends,
      friendProfiles,
      incomingRequests,
      outgoingRequests,
      incomingInvites,
      myOnlineGames,
      syncReady,
      isFriendOnline,
      signInAsGuest,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      sendVerificationEmail,
      linkGuestWithEmail,
      linkGuestWithGoogle,
      signInWithGoogle,
      signOutUser,
      deleteAccount,
      updateDisplayName,
      clearAuthError: () => setAuthError(null),
    }),
    [
      authError,
      authHint,
      authProviderType,
      authReady,
      cachedProfile,
      deleteAccount,
      friendProfiles,
      friends,
      incomingInvites,
      incomingRequests,
      isAnonymousGuest,
      isFriendOnline,
      linkGuestWithEmail,
      linkGuestWithGoogle,
      myOnlineGames,
      outgoingRequests,
      profile,
      registerWithEmail,
      sendPasswordReset,
      sendVerificationEmail,
      signInAsGuest,
      signInWithEmail,
      signInWithGoogle,
      signOutUser,
      signingIn,
      syncReady,
      updateDisplayName,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
