import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  activateSeenJeemLifelineTx,
  adjustSeenJeemScoreTx,
  advanceCardBattleRound,
  advanceImposterAnswering,
  advanceLiarsRoundTx,
  awardSeenJeemQuestionTx,
  castImposterVote,
  castVote,
  challengeLiarsPlayTx,
  createRoom,
  ensureActiveHost,
  finalizeCardShopByTimeout,
  finalizeImposterVotingPhase,
  finalizeVotingPhase,
  finishSeenJeemMatchTx,
  joinRoom,
  leaveRoom,
  lockCardBattlePick,
  openSeenJeemQuestionTx,
  playLiarsCardsTx,
  reassignStoryteller,
  resolveLiarsTimeoutTx,
  returnToLobby,
  revealSeenJeemAnswerTx,
  selectPlayerTeam,
  sendLiarsReactionTx,
  setupPlayerPresence,
  showFinalPodium,
  startCardBattleFromRoulette,
  startGameOrNextRound,
  submitImposterAnswer,
  submitStories,
  subscribeConnectionState,
  subscribeServerTimeOffset,
  subscribeToRoom,
  syncCardBattleLoadout,
  updateRoomSettings,
} from './firebase/roomService';
import { CARD_BATTLE_TOTAL_ROUNDS } from './game/cardBattleRules';
import {
  getEffectiveSettings,
  haveAllConnectedAnswered,
  haveAllConnectedVotedImposter,
  haveAllEligibleVoted,
  normalizeRoomCode,
} from './game/rules';
import type {
  GamePhase,
  PlayerCardLoadout,
  RoomData,
  RoomSettings,
  SeenJeemLifelineKey,
  SeenJeemTeamId,
  TeamColor,
} from './game/types';
import { CardBattleScreen } from './components/CardBattleScreen';
import { CardRouletteScreen } from './components/CardRouletteScreen';
import { CardShopScreen } from './components/CardShopScreen';
import { EntryScreen } from './components/EntryScreen';
import { ImposterAnsweringScreen } from './components/ImposterAnsweringScreen';
import { ImposterResultsScreen } from './components/ImposterResultsScreen';
import { ImposterVotingScreen } from './components/ImposterVotingScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { PlayersSidebar } from './components/PlayersSidebar';
import { PodiumScreen } from './components/PodiumScreen';
import { ResultsScreen } from './components/ResultsScreen';
import { RoomHeader } from './components/RoomHeader';
import { SeenJeemBoardScreen } from './components/SeenJeemBoardScreen';
import { LiarsTableScreen } from './components/LiarsTableScreen';
import { SubmissionScreen } from './components/SubmissionScreen';
import { VotingScreen } from './components/VotingScreen';
import {
  isSoundMuted,
  playBluffAlarmSound,
  playCardDealSound,
  playCardPlaySound,
  playHeartBreakSound,
  playPhaseChangeSound,
  playRevealSound,
  playVictoryFanfareSound,
  playVoteSound,
  setSoundMuted,
} from './utils/sound';

const SESSION_PLAYER_ID_KEY = 'two_lies_player_id';
const SESSION_NICKNAME_KEY = 'two_lies_nickname';
const SESSION_ROOM_KEY = 'two_lies_room_code';

function getOrCreatePlayerId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_PLAYER_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_PLAYER_ID_KEY, generated);
    return generated;
  } catch {
    return `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function readSessionValue(key: string): string {
  try {
    return window.sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeSessionValue(key: string, value: string): void {
  try {
    if (value) {
      window.sessionStorage.setItem(key, value);
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // ignore storage limits
  }
}

function getRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const param = params.get('room');
    return param ? normalizeRoomCode(param) : '';
  } catch {
    return '';
  }
}

export default function App() {
  const playerId = useMemo(() => getOrCreatePlayerId(), []);
  const urlRoomCode = useMemo(() => getRoomCodeFromUrl(), []);

  const [savedNickname, setSavedNickname] = useState<string>(() => readSessionValue(SESSION_NICKNAME_KEY));
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(() => {
    const stored = readSessionValue(SESSION_ROOM_KEY);
    return stored ? normalizeRoomCode(stored) : null;
  });
  const [room, setRoom] = useState<RoomData | null>(null);
  const [roomLoading, setRoomLoading] = useState<boolean>(Boolean(activeRoomCode));
  const [serverTimeOffset, setServerTimeOffset] = useState<number>(0);
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());

  const prevPhaseRef = useRef<GamePhase | null>(null);

  // Sync Firebase server clock offset & network connectivity
  useEffect(() => {
    const unsubOffset = subscribeServerTimeOffset(setServerTimeOffset);
    const unsubConn = subscribeConnectionState(setIsConnected);
    return () => {
      unsubOffset();
      unsubConn();
    };
  }, []);

  // Subscribe to active room + setup player onDisconnect presence
  useEffect(() => {
    if (!activeRoomCode) {
      setRoom(null);
      setRoomLoading(false);
      document.body.dataset.state = 'entry';
      return;
    }

    setRoomLoading(true);
    let cancelled = false;

    const unsubRoom = subscribeToRoom(
      activeRoomCode,
      (nextRoom) => {
        if (cancelled) return;
        setRoomLoading(false);

        if (!nextRoom || !nextRoom.players?.[playerId]) {
          setRoom(null);
          setActiveRoomCode(null);
          writeSessionValue(SESSION_ROOM_KEY, '');
          return;
        }

        setRoom(nextRoom);
        document.body.dataset.state = nextRoom.phase;
      },
      () => {
        if (cancelled) return;
        setRoomLoading(false);
        setError('تعذر الاتصال بقاعدة البيانات. يرجى المحاولة مرة أخرى.');
      }
    );

    const unsubPresence = setupPlayerPresence(activeRoomCode, playerId);

    return () => {
      cancelled = true;
      unsubRoom();
      unsubPresence();
    };
  }, [activeRoomCode, playerId]);

  // Audio cues on phase transitions
  useEffect(() => {
    const phase = room?.phase ?? null;
    if (phase && prevPhaseRef.current && phase !== prevPhaseRef.current) {
      if (phase === 'podium' && room?.liarsTable) {
        playVictoryFanfareSound();
      } else if (phase === 'results' || phase === 'podium' || phase === 'card_roulette') {
        playRevealSound();
      } else if (phase === 'liars_table') {
        playCardDealSound();
      } else {
        playPhaseChangeSound();
      }
    }
    prevPhaseRef.current = phase;
  }, [room?.phase, room?.liarsTable]);

  // Liar's Table live audio cues synced across all devices
  const prevLiarsRef = useRef<{ stage: string; round: number; turnId: number } | null>(null);
  useEffect(() => {
    const lt = room?.liarsTable;
    if (room?.phase !== 'liars_table' || !lt) {
      prevLiarsRef.current = null;
      return;
    }
    const prev = prevLiarsRef.current;
    let heartTimeoutId: number | undefined;
    if (prev) {
      if (lt.roundNumber > prev.round) {
        playCardDealSound();
      } else if (lt.stage === 'reveal' && prev.stage !== 'reveal') {
        playBluffAlarmSound();
        heartTimeoutId = window.setTimeout(() => playHeartBreakSound(), 280);
      } else if (lt.stage === 'playing' && lt.turnId > prev.turnId && lt.lastPlay) {
        playCardPlaySound(lt.lastPlay.count);
      }
    }
    prevLiarsRef.current = { stage: lt.stage, round: lt.roundNumber, turnId: lt.turnId };
    return () => {
      if (heartTimeoutId !== undefined) window.clearTimeout(heartTimeoutId);
    };
  }, [room?.phase, room?.liarsTable]);

  const prevCardStageRef = useRef<string | null>(null);
  useEffect(() => {
    const stage = room?.cardBattle?.round?.stage ?? null;
    if (stage === 'clash' && prevCardStageRef.current === 'picking') {
      playRevealSound();
    }
    prevCardStageRef.current = stage;
  }, [room?.cardBattle?.round?.stage]);

  // Automatic host failover if host disconnects
  useEffect(() => {
    if (!room) return;
    const hostPlayer = room.players?.[room.hostId];
    if (hostPlayer && !hostPlayer.connected) {
      ensureActiveHost(room.code).catch(() => {});
    }
  }, [room]);

  // Automatic Two Lies voting completion if a non-voted player disconnects mid-voting
  useEffect(() => {
    if (!room || room.phase !== 'voting' || !room.currentRound || room.currentRound.scored) {
      return;
    }
    const { storytellerId, votes } = room.currentRound;
    if (storytellerId && haveAllEligibleVoted(room.players, storytellerId, votes)) {
      finalizeVotingPhase(room.code, 'all_voted').catch(() => {});
    }
  }, [room]);

  // Automatic Imposter answering advance if remaining connected players all answered
  useEffect(() => {
    if (!room || room.phase !== 'answering' || !room.currentRound) {
      return;
    }
    if (haveAllConnectedAnswered(room.players, room.currentRound.answers)) {
      advanceImposterAnswering(room.code, null, false, serverTimeOffset).catch(() => {});
    }
  }, [room, serverTimeOffset]);

  // Automatic Imposter voting completion if remaining connected players all voted
  useEffect(() => {
    if (!room || room.phase !== 'imposter_voting' || !room.currentRound || room.currentRound.scored) {
      return;
    }
    if (haveAllConnectedVotedImposter(room.players, room.currentRound.imposterVotes)) {
      finalizeImposterVotingPhase(room.code, 'all_voted').catch(() => {});
    }
  }, [room]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  }, [muted]);

  const handleCreateRoom = useCallback(
    async (nickname: string) => {
      setIsBusy(true);
      setError(null);
      try {
        const code = await createRoom(playerId, nickname, serverTimeOffset);
        setSavedNickname(nickname);
        writeSessionValue(SESSION_NICKNAME_KEY, nickname);
        writeSessionValue(SESSION_ROOM_KEY, code);
        setActiveRoomCode(code);
        if (window.location.search) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'حدث خطأ أثناء إنشاء الغرفة.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, serverTimeOffset]
  );

  const handleJoinRoom = useCallback(
    async (nickname: string, roomCode: string) => {
      setIsBusy(true);
      setError(null);
      try {
        const code = await joinRoom(roomCode, playerId, nickname, serverTimeOffset);
        setSavedNickname(nickname);
        writeSessionValue(SESSION_NICKNAME_KEY, nickname);
        writeSessionValue(SESSION_ROOM_KEY, code);
        setActiveRoomCode(code);
        if (window.location.search) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر الانضمام إلى الغرفة.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, serverTimeOffset]
  );

  const handleLeaveRoom = useCallback(async () => {
    if (!activeRoomCode) return;
    const code = activeRoomCode;
    const isLobby = room?.phase === 'lobby';
    setActiveRoomCode(null);
    setRoom(null);
    setError(null);
    writeSessionValue(SESSION_ROOM_KEY, '');
    try {
      await leaveRoom(code, playerId, Boolean(isLobby));
    } catch {
      // ignore network error on leave
    }
  }, [activeRoomCode, playerId, room?.phase]);

  const handleUpdateSettings = useCallback(
    async (partial: Partial<RoomSettings>) => {
      if (!room) return;
      setError(null);
      try {
        await updateRoomSettings(room.code, playerId, partial);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر تحديث الإعدادات.');
      }
    },
    [playerId, room]
  );

  const handleSelectTeam = useCallback(
    async (team: TeamColor) => {
      if (!room) return;
      setError(null);
      try {
        await selectPlayerTeam(room.code, playerId, team);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر اختيار الفريق.');
      }
    },
    [playerId, room]
  );

  const handleStartOrNextRound = useCallback(async () => {
    if (!room) return;
    setIsBusy(true);
    setError(null);
    try {
      await startGameOrNextRound(room.code, playerId, serverTimeOffset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر بدء الجولة.');
    } finally {
      setIsBusy(false);
    }
  }, [playerId, room, serverTimeOffset]);

  const handleShowPodium = useCallback(async () => {
    if (!room) return;
    setIsBusy(true);
    setError(null);
    try {
      await showFinalPodium(room.code, playerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر عرض النتيجة النهائية.');
    } finally {
      setIsBusy(false);
    }
  }, [playerId, room]);

  const handleReturnToLobby = useCallback(async () => {
    if (!room) return;
    setIsBusy(true);
    setError(null);
    try {
      await returnToLobby(room.code, playerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر العودة للوبي.');
    } finally {
      setIsBusy(false);
    }
  }, [playerId, room]);

  const handleReassignStoryteller = useCallback(async () => {
    if (!room) return;
    setIsBusy(true);
    setError(null);
    try {
      await reassignStoryteller(room.code, playerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تبديل الراوي.');
    } finally {
      setIsBusy(false);
    }
  }, [playerId, room]);

  const handleSubmitStories = useCallback(
    async (lie1: string, lie2: string, truth: string) => {
      if (!room) return;
      setIsBusy(true);
      setError(null);
      try {
        await submitStories(room.code, playerId, lie1, lie2, truth, serverTimeOffset);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر إرسال القصص.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, room, serverTimeOffset]
  );

  const handleCastVote = useCallback(
    async (storyIndex: number) => {
      if (!room) return;
      setIsBusy(true);
      setError(null);
      try {
        await castVote(room.code, playerId, storyIndex);
        playVoteSound();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر تسجيل صوتك.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, room]
  );

  const handleTwoLiesTimerExpired = useCallback(async () => {
    if (!room) return;
    try {
      await finalizeVotingPhase(room.code, 'timeout');
    } catch {
      // another client may have finalized simultaneously
    }
  }, [room]);

  const handleSubmitImposterAnswer = useCallback(
    async (answer: string) => {
      if (!room) return;
      setIsBusy(true);
      setError(null);
      try {
        await submitImposterAnswer(room.code, playerId, answer, serverTimeOffset);
        playVoteSound();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر إرسال إجابتك.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, room, serverTimeOffset]
  );

  const handleForceAdvanceAnswering = useCallback(async () => {
    if (!room) return;
    setIsBusy(true);
    setError(null);
    try {
      await advanceImposterAnswering(room.code, playerId, true, serverTimeOffset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الانتقال للتصويت.');
    } finally {
      setIsBusy(false);
    }
  }, [playerId, room, serverTimeOffset]);

  const handleCastImposterVote = useCallback(
    async (targetPlayerId: string) => {
      if (!room) return;
      setIsBusy(true);
      setError(null);
      try {
        await castImposterVote(room.code, playerId, targetPlayerId);
        playVoteSound();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر تسجيل صوتك.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, room]
  );

  const handleImposterTimerExpired = useCallback(async () => {
    if (!room) return;
    try {
      await finalizeImposterVotingPhase(room.code, 'timeout');
    } catch {
      // another client may have finalized simultaneously
    }
  }, [room]);

  const handleSyncCardLoadout = useCallback(
    async (loadout: PlayerCardLoadout) => {
      if (!room) return;
      setError(null);
      try {
        await syncCardBattleLoadout(room.code, playerId, loadout, serverTimeOffset);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر حفظ تشكيلتك.');
      }
    },
    [playerId, room, serverTimeOffset]
  );

  const handleCardShopTimerExpired = useCallback(async () => {
    if (!room) return;
    try {
      await finalizeCardShopByTimeout(room.code, serverTimeOffset);
    } catch {
      // another client may have finalized simultaneously
    }
  }, [room, serverTimeOffset]);

  const handleRouletteComplete = useCallback(async () => {
    if (!room) return;
    try {
      await startCardBattleFromRoulette(room.code);
    } catch {
      // another client may have started simultaneously
    }
  }, [room]);

  const handleLockCardPick = useCallback(
    async (cardId: string) => {
      if (!room) return;
      setIsBusy(true);
      setError(null);
      try {
        await lockCardBattlePick(room.code, playerId, cardId, serverTimeOffset);
        playVoteSound();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر تثبيت البطاقة.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, room, serverTimeOffset]
  );

  const handleAdvanceCardRound = useCallback(async () => {
    if (!room) return;
    setIsBusy(true);
    setError(null);
    try {
      await advanceCardBattleRound(room.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الانتقال للجولة التالية.');
    } finally {
      setIsBusy(false);
    }
  }, [room]);

  const handleOpenSeenJeemQuestion = useCallback(
    async (categoryId: string, questionId: string) => {
      if (!room) return;
      setIsBusy(true);
      setError(null);
      try {
        await openSeenJeemQuestionTx(room.code, playerId, categoryId, questionId, serverTimeOffset);
        playPhaseChangeSound();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر فتح السؤال.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, room, serverTimeOffset]
  );

  const handleActivateSeenJeemLifeline = useCallback(
    async (team: SeenJeemTeamId, lifeline: SeenJeemLifelineKey) => {
      if (!room) return;
      setIsBusy(true);
      setError(null);
      try {
        await activateSeenJeemLifelineTx(room.code, playerId, team, lifeline, serverTimeOffset);
        playVoteSound();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر تفعيل وسيلة المساعدة.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, room, serverTimeOffset]
  );

  const handleRevealSeenJeemAnswer = useCallback(async () => {
    if (!room) return;
    setIsBusy(true);
    setError(null);
    try {
      await revealSeenJeemAnswerTx(room.code, playerId);
      playRevealSound();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إظهار الإجابة.');
    } finally {
      setIsBusy(false);
    }
  }, [playerId, room]);

  const handleAwardSeenJeemQuestion = useCallback(
    async (winner: SeenJeemTeamId | 'none') => {
      if (!room) return;
      setIsBusy(true);
      setError(null);
      try {
        await awardSeenJeemQuestionTx(room.code, playerId, winner);
        playVoteSound();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر احتساب النقاط.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, room]
  );

  const handleAdjustSeenJeemScore = useCallback(
    async (team: SeenJeemTeamId, delta: number) => {
      if (!room) return;
      setError(null);
      try {
        await adjustSeenJeemScoreTx(room.code, playerId, team, delta);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر تعديل النقاط.');
      }
    },
    [playerId, room]
  );

  const handleFinishSeenJeemMatch = useCallback(async () => {
    if (!room) return;
    setIsBusy(true);
    setError(null);
    try {
      await finishSeenJeemMatchTx(room.code, playerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنهاء المباراة.');
    } finally {
      setIsBusy(false);
    }
  }, [playerId, room]);

  const handleLiarsPlayCards = useCallback(
    async (cardIds: string[]) => {
      if (!room) return;
      setIsBusy(true);
      setError(null);
      try {
        await playLiarsCardsTx(room.code, playerId, cardIds, serverTimeOffset);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر لعب الأوراق.');
      } finally {
        setIsBusy(false);
      }
    },
    [playerId, room, serverTimeOffset]
  );

  const handleLiarsCallBluff = useCallback(async () => {
    if (!room) return;
    setIsBusy(true);
    setError(null);
    try {
      await challengeLiarsPlayTx(room.code, playerId, serverTimeOffset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ التحدي.');
    } finally {
      setIsBusy(false);
    }
  }, [playerId, room, serverTimeOffset]);

  const handleLiarsTimeout = useCallback(
    async (expectedTurnId: number) => {
      if (!room) return;
      try {
        await resolveLiarsTimeoutTx(room.code, expectedTurnId, serverTimeOffset);
      } catch {
        // another client may have resolved the timeout simultaneously
      }
    },
    [room, serverTimeOffset]
  );

  const handleLiarsAdvanceAfterReveal = useCallback(
    async (forceByHost: boolean) => {
      if (!room) return;
      if (forceByHost) setIsBusy(true);
      try {
        await advanceLiarsRoundTx(room.code, playerId, forceByHost, serverTimeOffset);
      } catch (err) {
        if (forceByHost) {
          setError(err instanceof Error ? err.message : 'تعذر الانتقال للجولة التالية.');
        }
      } finally {
        if (forceByHost) setIsBusy(false);
      }
    },
    [playerId, room, serverTimeOffset]
  );

  const handleLiarsSendReaction = useCallback(
    async (text: string) => {
      if (!room) return;
      try {
        await sendLiarsReactionTx(room.code, playerId, text, serverTimeOffset);
      } catch {
        // non-blocking reaction
      }
    },
    [playerId, room, serverTimeOffset]
  );

  if (!activeRoomCode) {
    return (
      <EntryScreen
        initialNickname={savedNickname}
        initialRoomCode={urlRoomCode}
        isLoading={isBusy}
        externalError={error}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
      />
    );
  }

  if (roomLoading || !room) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
        <div
          className="h-10 w-10 animate-spin rounded-full border-2 border-amber-400 border-t-transparent"
          aria-hidden="true"
        />
        <p className="font-display text-lg font-bold text-[#F5F2EB]">
          جاري الاتصال بالغرفة...
        </p>
      </main>
    );
  }

  const settings = getEffectiveSettings(room);
  const isSeenJeemPhase = room.phase === 'seen_jeem_board';
  const isLiarsTablePhase = room.phase === 'liars_table';
  const isCardBattlePhase =
    room.phase === 'card_shop' ||
    room.phase === 'card_roulette' ||
    room.phase === 'card_battle';
  const activeMode =
    isLiarsTablePhase || (room.phase === 'podium' && Boolean(room.liarsTable))
      ? 'liars_table'
      : isSeenJeemPhase || (room.phase === 'podium' && Boolean(room.seenJeem))
        ? 'seen_jeem'
        : isCardBattlePhase || (room.phase === 'podium' && Boolean(room.cardBattle))
          ? 'card_battle'
          : (room.currentRound?.gameMode ?? settings.gameMode);

  const headerRoundNumber =
    room.phase === 'card_battle'
      ? room.cardBattle?.round?.roundNumber
      : room.phase === 'liars_table'
        ? room.liarsTable?.roundNumber
        : room.phase === 'lobby' ||
            room.phase === 'card_shop' ||
            room.phase === 'card_roulette' ||
            room.phase === 'seen_jeem_board'
          ? undefined
          : room.currentRound?.roundNumber;

  const headerMaxRounds =
    activeMode === 'card_battle'
      ? CARD_BATTLE_TOTAL_ROUNDS
      : activeMode === 'liars_table'
        ? undefined
        : settings.maxRounds;

  const showSidebar =
    room.phase === 'submission' ||
    room.phase === 'voting' ||
    room.phase === 'answering' ||
    room.phase === 'imposter_voting';

  return (
    <div className="min-h-dvh flex flex-col">
      <RoomHeader
        roomCode={room.code}
        gameMode={activeMode}
        roundNumber={headerRoundNumber}
        maxRounds={headerMaxRounds}
        isMuted={muted}
        isConnected={isConnected}
        onToggleMute={handleToggleMute}
        onLeaveRoom={handleLeaveRoom}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {showSidebar ? (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${room.phase}-${room.currentRound?.roundNumber ?? 0}-${room.currentRound?.storytellerId ?? room.currentRound?.questionId ?? ''}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                >
                  {room.phase === 'submission' && (
                    <SubmissionScreen
                      room={room}
                      myPlayerId={playerId}
                      isBusy={isBusy}
                      error={error}
                      onSubmitStories={handleSubmitStories}
                      onReassignStoryteller={handleReassignStoryteller}
                    />
                  )}

                  {room.phase === 'voting' && (
                    <VotingScreen
                      room={room}
                      myPlayerId={playerId}
                      serverTimeOffset={serverTimeOffset}
                      isBusy={isBusy}
                      error={error}
                      onCastVote={handleCastVote}
                      onTimerExpired={handleTwoLiesTimerExpired}
                    />
                  )}

                  {room.phase === 'answering' && (
                    <ImposterAnsweringScreen
                      room={room}
                      myPlayerId={playerId}
                      isBusy={isBusy}
                      error={error}
                      onSubmitAnswer={handleSubmitImposterAnswer}
                      onForceAdvance={handleForceAdvanceAnswering}
                    />
                  )}

                  {room.phase === 'imposter_voting' && (
                    <ImposterVotingScreen
                      room={room}
                      myPlayerId={playerId}
                      serverTimeOffset={serverTimeOffset}
                      isBusy={isBusy}
                      error={error}
                      onCastImposterVote={handleCastImposterVote}
                      onTimerExpired={handleImposterTimerExpired}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="lg:col-span-4">
              <PlayersSidebar room={room} myPlayerId={playerId} />
            </div>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${room.phase}-${room.currentRound?.roundNumber ?? room.cardBattle?.round?.roundNumber ?? 0}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {room.phase === 'lobby' && (
                <LobbyScreen
                  room={room}
                  myPlayerId={playerId}
                  isBusy={isBusy}
                  error={error}
                  onUpdateSettings={handleUpdateSettings}
                  onSelectTeam={handleSelectTeam}
                  onStartGame={handleStartOrNextRound}
                />
              )}

              {room.phase === 'card_shop' && (
                <CardShopScreen
                  room={room}
                  myPlayerId={playerId}
                  serverTimeOffset={serverTimeOffset}
                  isBusy={isBusy}
                  error={error}
                  onSyncLoadout={handleSyncCardLoadout}
                  onShopTimerExpired={handleCardShopTimerExpired}
                />
              )}

              {room.phase === 'card_roulette' && (
                <CardRouletteScreen
                  room={room}
                  serverTimeOffset={serverTimeOffset}
                  onRouletteComplete={handleRouletteComplete}
                />
              )}

              {room.phase === 'card_battle' && (
                <CardBattleScreen
                  room={room}
                  myPlayerId={playerId}
                  serverTimeOffset={serverTimeOffset}
                  isBusy={isBusy}
                  error={error}
                  onLockPick={handleLockCardPick}
                  onAdvanceRound={handleAdvanceCardRound}
                />
              )}

              {room.phase === 'seen_jeem_board' && (
                <SeenJeemBoardScreen
                  room={room}
                  myPlayerId={playerId}
                  serverTimeOffset={serverTimeOffset}
                  isBusy={isBusy}
                  error={error}
                  onOpenQuestion={handleOpenSeenJeemQuestion}
                  onActivateLifeline={handleActivateSeenJeemLifeline}
                  onRevealAnswer={handleRevealSeenJeemAnswer}
                  onAwardQuestion={handleAwardSeenJeemQuestion}
                  onAdjustScore={handleAdjustSeenJeemScore}
                  onFinishMatch={handleFinishSeenJeemMatch}
                />
              )}

              {room.phase === 'liars_table' && (
                <LiarsTableScreen
                  room={room}
                  myPlayerId={playerId}
                  serverTimeOffset={serverTimeOffset}
                  isBusy={isBusy}
                  error={error}
                  onPlayCards={handleLiarsPlayCards}
                  onCallBluff={handleLiarsCallBluff}
                  onTimeout={handleLiarsTimeout}
                  onAdvanceAfterReveal={handleLiarsAdvanceAfterReveal}
                  onSendReaction={handleLiarsSendReaction}
                />
              )}

              {room.phase === 'results' && activeMode === 'two_lies' && (
                <ResultsScreen
                  room={room}
                  myPlayerId={playerId}
                  isBusy={isBusy}
                  error={error}
                  onNextRound={handleStartOrNextRound}
                  onShowPodium={handleShowPodium}
                />
              )}

              {room.phase === 'results' && activeMode === 'imposter' && (
                <ImposterResultsScreen
                  room={room}
                  myPlayerId={playerId}
                  isBusy={isBusy}
                  error={error}
                  onNextRound={handleStartOrNextRound}
                  onShowPodium={handleShowPodium}
                />
              )}

              {room.phase === 'podium' && (
                <PodiumScreen
                  room={room}
                  myPlayerId={playerId}
                  isBusy={isBusy}
                  error={error}
                  onReturnToLobby={handleReturnToLobby}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
    </div>
  );
}
