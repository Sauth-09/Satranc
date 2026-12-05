import { Timestamp } from 'firebase/firestore';
import { TimeControlOption } from '../components/NewGameModal';

export interface PublicProfile {
  uid: string;
  displayName: string;
  photoUrl: string;
  friendCode: string;
  isOnline: boolean;
  lastSeenAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FriendEntry {
  friendUid: string;
  displayName: string;
  photoUrl: string;
  friendCode: string;
  requestId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FriendRequestDoc {
  id: string;
  fromUid: string;
  fromName: string;
  fromPhoto: string;
  fromCode: string;
  toUid: string;
  toName: string;
  toCode: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface GameInviteDoc {
  id: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  gameId: string;
  timeControl: TimeControlOption;
  hostColorPreference: 'w' | 'b' | 'random';
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface OnlineGameDoc {
  id: string;
  hostUid: string;
  whiteUid: string;
  whiteName: string;
  blackUid: string;
  blackName: string;
  invitedUid: string;
  status: 'waiting' | 'playing' | 'finished';
  fen: string;
  turn: 'w' | 'b';
  moves: string[];
  timeControl: TimeControlOption;
  whiteTimeMs: number;
  blackTimeMs: number;
  lastMoveAt: Timestamp | null;
  drawOfferBy: '' | 'w' | 'b';
  winner: '' | 'w' | 'b' | 'draw';
  endReason: string;
  rematchRequestedBy: '' | 'w' | 'b';
  rematchGameId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface GameMessageDoc {
  id: string;
  senderUid: string;
  senderName: string;
  whiteUid: string;
  blackUid: string;
  text: string;
  isPreset: boolean;
  createdAt: Timestamp | null;
}

export interface AppStatsDoc {
  registeredUsers: number;
  guestUsers: number;
  onlineUsers: number;
  totalGames: number;
  updatedAt: Timestamp | null;
}

export function isProfileOnline(profile: PublicProfile | null | undefined): boolean {
  if (!profile || !profile.isOnline || !profile.lastSeenAt) return false;
  const ageMs = Date.now() - profile.lastSeenAt.toMillis();
  return ageMs <= 180_000;
}
