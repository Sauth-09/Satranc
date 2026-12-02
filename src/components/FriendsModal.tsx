import React from 'react';
import { Users, X } from 'lucide-react';
import { FriendEntry } from '../types/online';
import { FriendsPanel } from './FriendsPanel';

interface FriendsModalProps {
  open: boolean;
  guestName?: string;
  onClose: () => void;
  onInviteFriend: (friend: FriendEntry) => void;
  onJoinedGame: (gameId: string) => void;
}

export const FriendsModal: React.FC<FriendsModalProps> = ({
  open,
  guestName,
  onClose,
  onInviteFriend,
  onJoinedGame,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="friends-modal-title"
        className="w-full max-w-lg bg-[#1C2129] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90dvh]"
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-amber-400" />
            <h2 id="friends-modal-title" className="font-display text-lg sm:text-xl font-semibold text-gray-100">
              Arkadaşlar
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-100 hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto">
          <FriendsPanel
            guestName={guestName}
            onInviteFriend={onInviteFriend}
            onJoinedGame={onJoinedGame}
            onAfterNavigate={onClose}
          />
        </div>
      </div>
    </div>
  );
};
