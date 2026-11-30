import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { ensureUserProfile, updatePresence } from '../services/onlineService';
import {
  FriendEntry,
  FriendRequestDoc,
  GameInviteDoc,
  isProfileOnline,
  PublicProfile,
} from '../types/online';

interface AuthContextValue {
  user: User | null;
  profile: PublicProfile | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  friends: FriendEntry[];
  friendProfiles: Record<string, PublicProfile>;
  incomingRequests: FriendRequestDoc[];
  outgoingRequests: FriendRequestDoc[];
  incomingInvites: GameInviteDoc[];
  isFriendOnline: (uid: string) => boolean;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<Record<string, PublicProfile>>({});
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestDoc[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestDoc[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<GameInviteDoc[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setFriends([]);
        setFriendProfiles({});
        setIncomingRequests([]);
        setOutgoingRequests([]);
        setIncomingInvites([]);
        setAuthReady(true);
        return;
      }

      try {
        const ensured = await ensureUserProfile(nextUser);
        setProfile(ensured);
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

    const unsubProfile = onSnapshot(
      doc(db, 'publicProfiles', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as PublicProfile);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `publicProfiles/${uid}`),
    );

    const unsubFriends = onSnapshot(
      collection(db, 'users', uid, 'friends'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as FriendEntry);
        list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'tr'));
        setFriends(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/friends`),
    );

    const unsubInReq = onSnapshot(
      query(collection(db, 'friendRequests'), where('toUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) }))
          .filter((r) => r.status === 'pending');
        setIncomingRequests(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'friendRequests'),
    );

    const unsubOutReq = onSnapshot(
      query(collection(db, 'friendRequests'), where('fromUid', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) }))
          .filter((r) => r.status === 'pending');
        setOutgoingRequests(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'friendRequests'),
    );

    const unsubInvites = onSnapshot(
      query(collection(db, 'gameInvites'), where('toUid', '==', uid)),
      (snap) => {
        const now = Date.now();
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<GameInviteDoc, 'id'>) }))
          .filter((inv) => {
            if (inv.status !== 'pending') return false;
            if (!inv.createdAt) return true;
            return now - inv.createdAt.toMillis() < 15 * 60 * 1000;
          });
        setIncomingInvites(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'gameInvites'),
    );

    return () => {
      unsubProfile();
      unsubFriends();
      unsubInReq();
      unsubOutReq();
      unsubInvites();
    };
  }, [user]);

  // Subscribe to each accepted friend's public profile for real-time online status
  useEffect(() => {
    if (!user || friends.length === 0) {
      setFriendProfiles({});
      return;
    }

    const unsubs = friends.map((f) =>
      onSnapshot(
        doc(db, 'publicProfiles', f.friendUid),
        (snap) => {
          if (snap.exists()) {
            const p = snap.data() as PublicProfile;
            setFriendProfiles((prev) => ({ ...prev, [f.friendUid]: p }));
          }
        },
        (error) =>
          handleFirestoreError(error, OperationType.GET, `publicProfiles/${f.friendUid}`),
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [friends, user]);

  // Presence heartbeat every 40 seconds + visibility change handling
  useEffect(() => {
    if (!user || !profile) return;

    const beat = (online: boolean) => {
      updatePresence(profile, online).catch(() => {});
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        beat(true);
      }
    }, 40_000);

    const handleVisibility = () => {
      beat(document.visibilityState === 'visible');
    };

    const handlePageHide = () => {
      beat(false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [profile, user]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Giriş penceresi kapatıldı. İstediğiniz zaman tekrar deneyebilirsiniz.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Bu alan adı (${window.location.hostname}) henüz Firebase Yetkili Alan Adları listesinde değil.`,
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Tarayıcı açılır pencereyi engelledi. Lütfen açılır pencerelere izin verin.');
      } else {
        setAuthError('Google ile giriş yapılamadı. Lütfen tekrar deneyin.');
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (profile) {
      await updatePresence(profile, false).catch(() => {});
    }
    await signOut(auth);
  }, [profile]);

  const isFriendOnline = useCallback(
    (uid: string) => isProfileOnline(friendProfiles[uid]),
    [friendProfiles],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      signingIn,
      authError,
      friends,
      friendProfiles,
      incomingRequests,
      outgoingRequests,
      incomingInvites,
      isFriendOnline,
      signInWithGoogle,
      signOutUser,
      clearAuthError: () => setAuthError(null),
    }),
    [
      authError,
      authReady,
      friendProfiles,
      friends,
      incomingInvites,
      incomingRequests,
      isFriendOnline,
      outgoingRequests,
      profile,
      signInWithGoogle,
      signOutUser,
      signingIn,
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
