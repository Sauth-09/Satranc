import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedActiveGames,
  computeOnlineStats,
  mergeStats,
} from './localGamesStorage';
import { LocalGameSlot } from '../types/localGames';
import { OnlineGameDoc } from '../types/online';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

test('computeOnlineStats counts wins, draws, losses and ignores cancelled waiting rooms', () => {
  const games: OnlineGameDoc[] = [
    {
      id: 'g1',
      hostUid: 'u1',
      whiteUid: 'u1',
      whiteName: 'Ali',
      blackUid: 'u2',
      blackName: 'Veli',
      invitedUid: '',
      status: 'finished',
      fen: START_FEN,
      turn: 'w',
      moves: [],
      timeControl: 'untimed',
      whiteTimeMs: 0,
      blackTimeMs: 0,
      lastMoveAt: null,
      drawOfferBy: '',
      winner: 'w',
      endReason: 'Şah Mat',
      rematchRequestedBy: '',
      rematchGameId: '',
      createdAt: null,
      updatedAt: null,
    },
    {
      id: 'g2',
      hostUid: 'u2',
      whiteUid: 'u2',
      whiteName: 'Veli',
      blackUid: 'u1',
      blackName: 'Ali',
      invitedUid: '',
      status: 'finished',
      fen: START_FEN,
      turn: 'w',
      moves: [],
      timeControl: 'untimed',
      whiteTimeMs: 0,
      blackTimeMs: 0,
      lastMoveAt: null,
      drawOfferBy: '',
      winner: 'draw',
      endReason: 'Pat',
      rematchRequestedBy: '',
      rematchGameId: '',
      createdAt: null,
      updatedAt: null,
    },
    {
      id: 'g3',
      hostUid: 'u1',
      whiteUid: 'u1',
      whiteName: 'Ali',
      blackUid: '',
      blackName: '',
      invitedUid: '',
      status: 'finished',
      fen: START_FEN,
      turn: 'w',
      moves: [],
      timeControl: 'untimed',
      whiteTimeMs: 0,
      blackTimeMs: 0,
      lastMoveAt: null,
      drawOfferBy: '',
      winner: '',
      endReason: 'Oda İptal Edildi',
      rematchRequestedBy: '',
      rematchGameId: '',
      createdAt: null,
      updatedAt: null,
    },
    {
      id: 'g4',
      hostUid: 'u2',
      whiteUid: 'u2',
      whiteName: 'Veli',
      blackUid: 'u1',
      blackName: 'Ali',
      invitedUid: '',
      status: 'finished',
      fen: START_FEN,
      turn: 'w',
      moves: [],
      timeControl: 'untimed',
      whiteTimeMs: 0,
      blackTimeMs: 0,
      lastMoveAt: null,
      drawOfferBy: '',
      winner: 'w',
      endReason: 'Terk',
      rematchRequestedBy: '',
      rematchGameId: '',
      createdAt: null,
      updatedAt: null,
    },
  ];

  const online = computeOnlineStats(games, 'u1');
  assert.deepEqual(online, { played: 3, wins: 1, draws: 1, losses: 1 });

  const combined = mergeStats({ played: 2, wins: 2, draws: 0, losses: 0 }, online);
  assert.deepEqual(combined, { played: 5, wins: 3, draws: 1, losses: 1 });
});

test('buildUnifiedActiveGames prioritizes games where it is the user turn across local and online', () => {
  const localSlots: LocalGameSlot[] = [
    {
      id: 'loc1',
      mode: 'bot',
      humanColor: 'w',
      maiaElo: 1500,
      timeControl: 'untimed',
      fen: AFTER_E4_FEN, // black turn, not human's turn
      moves: [],
      whiteTimeMs: 0,
      blackTimeMs: 0,
      status: 'PLAYING',
      result: null,
      createdAt: 100,
      updatedAt: 500,
    },
    {
      id: 'loc2',
      mode: 'bot',
      humanColor: 'w',
      maiaElo: 1200,
      timeControl: 'untimed',
      fen: START_FEN, // white turn, human's turn!
      moves: [],
      whiteTimeMs: 0,
      blackTimeMs: 0,
      status: 'PLAYING',
      result: null,
      createdAt: 100,
      updatedAt: 200,
    },
  ];

  const onlineGames: OnlineGameDoc[] = [
    {
      id: 'room1',
      hostUid: 'u2',
      whiteUid: 'u2',
      whiteName: 'Zeynep',
      blackUid: 'u1',
      blackName: 'Ali',
      invitedUid: '',
      status: 'playing',
      fen: AFTER_E4_FEN,
      turn: 'b', // u1 is black -> u1's turn!
      moves: ['e2e4|e4'],
      timeControl: 'untimed',
      whiteTimeMs: 0,
      blackTimeMs: 0,
      lastMoveAt: null,
      drawOfferBy: '',
      winner: '',
      endReason: '',
      rematchRequestedBy: '',
      rematchGameId: '',
      createdAt: null,
      updatedAt: null,
    },
  ];

  const list = buildUnifiedActiveGames(localSlots, onlineGames, 'u1');
  assert.equal(list.length, 3);
  assert.equal(list[0].isMyTurn, true);
  assert.equal(list[1].isMyTurn, true);
  assert.equal(list[2].isMyTurn, false);
  assert.equal(list[2].key, 'local:loc1');
});
