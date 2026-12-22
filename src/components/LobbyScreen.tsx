import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Drama,
  Gamepad2,
  Hash,
  Heart,
  LayoutGrid,
  Link2,
  Minus,
  Play,
  Plus,
  Shield,
  Shuffle,
  Spade,
  Sparkles,
  Swords,
  Trash2,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  CARD_BATTLE_INITIAL_BUDGET,
  CARD_BATTLE_TOTAL_ROUNDS,
  validateCardBattleLobbyReady,
} from '../game/cardBattleRules';
import {
  MAX_ROUNDS,
  MIN_PLAYERS_TO_START,
  MIN_ROUNDS,
  TIMER_OPTIONS,
  formatConnectedPlayersAr,
  formatTimerDurationAr,
  getAllPlayers,
  getConnectedPlayers,
  getEffectiveSettings,
  getGameModeLabel,
} from '../game/rules';
import { SEEN_JEEM_CATEGORIES } from '../game/seenJeemData';
import {
  DEFAULT_SEEN_JEEM_TEAM1_NAME,
  DEFAULT_SEEN_JEEM_TEAM2_NAME,
  SEEN_JEEM_REQUIRED_CATEGORIES,
  pickRandomSeenJeemCategories,
  validateSeenJeemSetup,
} from '../game/seenJeemRules';
import {
  LIARS_DEFAULT_LIVES,
  LIARS_DEFAULT_TURN_SECONDS,
  LIARS_LIVES_OPTIONS,
  LIARS_TURN_OPTIONS,
  validateLiarsLobbyReady,
} from '../game/liarsTableRules';
import type {
  CardSubMode,
  GameMode,
  LiarsStartingLives,
  LiarsTurnSeconds,
  RoomData,
  RoomSettings,
  TeamColor,
  TimerDurationSeconds,
} from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface LobbyScreenProps {
  room: RoomData;
  myPlayerId: string;
  isBusy: boolean;
  error: string | null;
  onUpdateSettings: (partial: Partial<RoomSettings>) => Promise<void>;
  onSelectTeam: (team: TeamColor) => Promise<void>;
  onStartGame: () => Promise<void>;
}

const GAME_MODE_OPTIONS: ReadonlyArray<{
  mode: GameMode;
  title: string;
  subtitle: string;
}> = [
  {
    mode: 'two_lies',
    title: 'كذبتين وحقيقة',
    subtitle: 'الراوي يكتب قصتين كاذبتين وحقيقة والجميع يخمّن الصادقة.',
  },
  {
    mode: 'imposter',
    title: 'سؤال الإمبوستر',
    subtitle: 'سؤال سري مختلف لشخص واحد — ناقشوا الإجابات واكشفوه!',
  },
  {
    mode: 'card_battle',
    title: 'معركة البطاقات DZ',
    subtitle: 'اشترِ 6 بطاقات ميمز جزائرية وأسلحة بـ 5000 دج وخض القتال!',
  },
  {
    mode: 'seen_jeem',
    title: 'سين جيم DZ',
    subtitle: 'لوحة أسئلة ثقافية وترفيهية بـ 6 فئات وفريقين و3 وسائل مساعدة!',
  },
  {
    mode: 'liars_table',
    title: 'طاولة الكذابين',
    subtitle: 'لعبة أوراق الخرطي والكذب (2–4 لاعبين) — «راك تخرط! 🚨» أو تحط أوراقك!',
  },
];

export function LobbyScreen({
  room,
  myPlayerId,
  isBusy,
  error,
  onUpdateSettings,
  onSelectTeam,
  onStartGame,
}: LobbyScreenProps) {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const allPlayers = getAllPlayers(room.players);
  const connectedPlayers = getConnectedPlayers(room.players);
  const isHost = room.hostId === myPlayerId;
  const hostName = room.players[room.hostId]?.name ?? 'المضيف';
  const settings = getEffectiveSettings(room);
  const isCardBattle = settings.gameMode === 'card_battle';
  const isSeenJeem = settings.gameMode === 'seen_jeem';
  const isLiarsTable = settings.gameMode === 'liars_table';
  const cardSubMode: CardSubMode = settings.cardSubMode ?? '1v1';
  const cardLobbyCheck = validateCardBattleLobbyReady(room.players, cardSubMode);
  const liarsLobbyCheck = validateLiarsLobbyReady(room.players);
  const liarsLives: LiarsStartingLives = settings.liarsStartingLives ?? LIARS_DEFAULT_LIVES;
  const liarsTurnSeconds: LiarsTurnSeconds = settings.liarsTurnSeconds ?? LIARS_DEFAULT_TURN_SECONDS;

  const selectedCategoryIds = settings.seenJeemCategoryIds ?? [];
  const seenJeemCheck = validateSeenJeemSetup(selectedCategoryIds);

  const team1Label = settings.seenJeemTeam1Name ?? DEFAULT_SEEN_JEEM_TEAM1_NAME;
  const team2Label = settings.seenJeemTeam2Name ?? DEFAULT_SEEN_JEEM_TEAM2_NAME;

  const [team1Draft, setTeam1Draft] = useState<string>(team1Label);
  const [team2Draft, setTeam2Draft] = useState<string>(team2Label);
  const team1InputRef = useRef<HTMLInputElement | null>(null);
  const team2InputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (document.activeElement !== team1InputRef.current) {
      setTeam1Draft(team1Label);
    }
  }, [team1Label]);

  useEffect(() => {
    if (document.activeElement !== team2InputRef.current) {
      setTeam2Draft(team2Label);
    }
  }, [team2Label]);

  const canStart = isSeenJeem
    ? seenJeemCheck.ok && connectedPlayers.length >= 1
    : isCardBattle
      ? cardLobbyCheck.ok
      : isLiarsTable
        ? liarsLobbyCheck.ok
        : connectedPlayers.length >= MIN_PLAYERS_TO_START;

  const myPlayer = room.players[myPlayerId];
  const redCount = connectedPlayers.filter((p) => p.team === 'red').length;
  const blueCount = connectedPlayers.filter((p) => p.team === 'blue').length;

  const copyText = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${room.code}`
      : room.code;

  const handleSelectMode = (gameMode: GameMode) => {
    if (!isHost || settings.gameMode === gameMode) return;
    onUpdateSettings({ gameMode }).catch(() => {});
  };

  const handleSelectSubMode = (nextSubMode: CardSubMode) => {
    if (!isHost || cardSubMode === nextSubMode) return;
    onUpdateSettings({ cardSubMode: nextSubMode }).catch(() => {});
  };

  const handleChangeRounds = (nextRounds: number) => {
    if (!isHost) return;
    const clamped = Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, nextRounds));
    if (clamped === settings.maxRounds) return;
    onUpdateSettings({ maxRounds: clamped }).catch(() => {});
  };

  const handleSelectTimer = (timerDurationSeconds: TimerDurationSeconds) => {
    if (!isHost || settings.timerDurationSeconds === timerDurationSeconds) return;
    onUpdateSettings({ timerDurationSeconds }).catch(() => {});
  };

  const handleToggleSeenJeemCategory = (categoryId: string) => {
    if (!isHost) return;
    const exists = selectedCategoryIds.includes(categoryId);
    let nextIds: string[];
    if (exists) {
      nextIds = selectedCategoryIds.filter((id) => id !== categoryId);
    } else {
      if (selectedCategoryIds.length >= SEEN_JEEM_REQUIRED_CATEGORIES) {
        return;
      }
      nextIds = [...selectedCategoryIds, categoryId];
    }
    onUpdateSettings({ seenJeemCategoryIds: nextIds }).catch(() => {});
  };

  const handlePickRandomCategories = () => {
    if (!isHost) return;
    onUpdateSettings({ seenJeemCategoryIds: pickRandomSeenJeemCategories() }).catch(() => {});
  };

  const handleClearCategories = () => {
    if (!isHost || selectedCategoryIds.length === 0) return;
    onUpdateSettings({ seenJeemCategoryIds: [] }).catch(() => {});
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Room Code Showcase */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <p className="text-sm font-medium text-amber-400">
              غرفة الانتظار · شارك الرمز مع أصدقائك
            </p>
            <h1 className="font-display text-2xl font-extrabold text-[#F5F2EB] sm:text-3xl">
              استعدوا لبدء {getGameModeLabel(settings.gameMode)}
            </h1>
            <p className="text-sm text-slate-400">
              {isHost
                ? isSeenJeem
                  ? 'اختر أسماء الفريقين و6 فئات (3 لكل فريق) ثم اضغط ابدأ اللعبة — يمكن اللعب على شاشة واحدة أو مع أصدقائك.'
                  : isLiarsTable
                    ? 'اختر عدد الأرواح ووقت الدور (2 إلى 4 لاعبين) ثم اضغط ابدأ اللعبة.'
                    : 'اضبط نوع اللعبة، عدد الجولات، ووقت النقاش ثم اضغط على بدء اللعبة.'
                : `يضبط المضيف ${hostName} إعدادات الجولة الآن وستظهر لك التغييرات فوراً.`}
            </p>
          </div>

          <div className="flex flex-col items-center rounded-2xl border border-amber-400/25 bg-[#0B0D14] px-6 py-4 shrink-0">
            <span className="text-xs font-medium text-slate-400">رمز الغرفة</span>
            <span
              dir="ltr"
              data-testid="lobby-room-code"
              className="mt-1 pl-[0.28em] font-mono text-4xl font-bold tracking-[0.28em] text-amber-300 tabular-nums select-all"
            >
              {room.code}
            </span>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(room.code, 'code')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141827] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/40 hover:text-amber-300 whitespace-nowrap"
              >
                {copiedType === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    تم النسخ
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    نسخ الرمز
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => copyText(shareUrl, 'link')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141827] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/40 hover:text-amber-300 whitespace-nowrap"
              >
                {copiedType === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    تم نسخ الرابط
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    نسخ رابط الدعوة
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-column Lobby Body: Settings + Players */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Host Game Settings Panel (visible live to all players, editable only by Host) */}
        <section
          aria-label="إعدادات اللعبة"
          className="rounded-3xl border border-white/10 bg-[#121623] p-6 space-y-6 lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Gamepad2 className="w-5 h-5 text-amber-400" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[#F5F2EB]">
                إعدادات الغرفة
              </h2>
            </div>
            <span className="text-xs font-medium text-slate-400">
              {isHost ? 'أنت الليدر · يمكنك التعديل' : `تحكم الليدر (${hostName})`}
            </span>
          </div>

          {/* 1. Game Mode Selector (2x2 clean grid for all 4 games) */}
          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-slate-200">اختيار اللعبة</p>
            <div
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              role="radiogroup"
              aria-label="اختيار اللعبة"
            >
              {GAME_MODE_OPTIONS.map((option) => {
                const selected = settings.gameMode === option.mode;
                const Icon =
                  option.mode === 'imposter'
                    ? Drama
                    : option.mode === 'card_battle'
                      ? Swords
                      : option.mode === 'seen_jeem'
                        ? LayoutGrid
                        : option.mode === 'liars_table'
                          ? Spade
                          : Sparkles;

                if (isHost) {
                  return (
                    <button
                      key={option.mode}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`mode-option-${option.mode}`}
                      onClick={() => handleSelectMode(option.mode)}
                      className={`flex flex-col gap-1.5 rounded-2xl border p-3.5 text-right transition-colors ${
                        option.mode === 'liars_table' ? 'sm:col-span-2' : ''
                      } ${
                        selected
                          ? 'border-amber-400 bg-amber-400/12'
                          : 'border-white/10 bg-[#0B0D14] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 font-display text-sm sm:text-[15px] font-extrabold text-[#F5F2EB]">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              selected ? 'text-amber-300' : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          {option.title}
                        </span>
                        {selected && (
                          <Check className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-slate-400">{option.subtitle}</p>
                    </button>
                  );
                }

                return (
                  <div
                    key={option.mode}
                    data-testid={`mode-display-${option.mode}`}
                    data-selected={selected ? 'true' : 'false'}
                    className={`flex flex-col gap-1.5 rounded-2xl border p-3.5 text-right ${
                      option.mode === 'liars_table' ? 'sm:col-span-2' : ''
                    } ${
                      selected
                        ? 'border-amber-400/60 bg-amber-400/10'
                        : 'border-white/6 bg-[#0B0D14]/60 opacity-55'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 font-display text-sm sm:text-[15px] font-extrabold text-[#F5F2EB]">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            selected ? 'text-amber-300' : 'text-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                        {option.title}
                      </span>
                      {selected && (
                        <Check className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-400">{option.subtitle}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Mode-Specific Settings */}
          {isSeenJeem ? (
            <div className="space-y-4 border-t border-white/8 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-200">
                    إعداد الفريقين (سين جيم DZ)
                  </span>
                </div>
                <span className="text-xs text-slate-400">
                  ٦ فئات · ٣٦ سؤالاً · ٦٠ ثانية لكل سؤال
                </span>
              </div>

              {/* Team Name Inputs (Host editable, live-synced to all) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="sj-team1-name"
                    className="block text-xs font-bold text-rose-300"
                  >
                    اسم الفريق الأول
                  </label>
                  {isHost ? (
                    <input
                      ref={team1InputRef}
                      id="sj-team1-name"
                      data-testid="sj-team1-input"
                      type="text"
                      maxLength={24}
                      value={team1Draft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTeam1Draft(val);
                        const trimmed = val.trim();
                        if (trimmed.length > 0) {
                          onUpdateSettings({ seenJeemTeam1Name: trimmed }).catch(() => {});
                        }
                      }}
                      onBlur={() => {
                        const finalName = team1Draft.trim() || DEFAULT_SEEN_JEEM_TEAM1_NAME;
                        setTeam1Draft(finalName);
                        onUpdateSettings({ seenJeemTeam1Name: finalName }).catch(() => {});
                      }}
                      placeholder={DEFAULT_SEEN_JEEM_TEAM1_NAME}
                      className="w-full min-h-[44px] rounded-xl border border-rose-500/30 bg-[#0B0D14] px-3.5 py-2 text-sm font-bold text-[#F5F2EB] placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                    />
                  ) : (
                    <div className="flex min-h-[44px] items-center rounded-xl border border-rose-500/20 bg-[#0B0D14]/70 px-3.5 py-2 text-sm font-bold text-rose-200">
                      {team1Label}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sj-team2-name"
                    className="block text-xs font-bold text-sky-300"
                  >
                    اسم الفريق الثاني
                  </label>
                  {isHost ? (
                    <input
                      ref={team2InputRef}
                      id="sj-team2-name"
                      data-testid="sj-team2-input"
                      type="text"
                      maxLength={24}
                      value={team2Draft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTeam2Draft(val);
                        const trimmed = val.trim();
                        if (trimmed.length > 0) {
                          onUpdateSettings({ seenJeemTeam2Name: trimmed }).catch(() => {});
                        }
                      }}
                      onBlur={() => {
                        const finalName = team2Draft.trim() || DEFAULT_SEEN_JEEM_TEAM2_NAME;
                        setTeam2Draft(finalName);
                        onUpdateSettings({ seenJeemTeam2Name: finalName }).catch(() => {});
                      }}
                      placeholder={DEFAULT_SEEN_JEEM_TEAM2_NAME}
                      className="w-full min-h-[44px] rounded-xl border border-sky-500/30 bg-[#0B0D14] px-3.5 py-2 text-sm font-bold text-[#F5F2EB] placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  ) : (
                    <div className="flex min-h-[44px] items-center rounded-xl border border-sky-500/20 bg-[#0B0D14]/70 px-3.5 py-2 text-sm font-bold text-sky-200">
                      {team2Label}
                    </div>
                  )}
                </div>
              </div>

              {/* Optional Team Join Buttons for Multi-Device Play */}
              <div className="rounded-2xl border border-white/10 bg-[#0B0D14] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-200">
                    الانضمام لأحد الفريقين (اختياري)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    يمكن اللعب محلياً على شاشة واحدة أو عبر الهواتف
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    data-testid="sj-join-team1"
                    disabled={isBusy}
                    onClick={() => onSelectTeam('red')}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-extrabold transition-colors ${
                      myPlayer?.team === 'red'
                        ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                        : 'border-rose-500/25 bg-[#121623] text-rose-300 hover:border-rose-400/60'
                    }`}
                  >
                    <span className="truncate">{team1Label}</span>
                    <span className="font-mono text-xs tabular-nums shrink-0">{redCount}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="sj-join-team2"
                    disabled={isBusy}
                    onClick={() => onSelectTeam('blue')}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-extrabold transition-colors ${
                      myPlayer?.team === 'blue'
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-sky-500/25 bg-[#121623] text-sky-300 hover:border-sky-400/60'
                    }`}
                  >
                    <span className="truncate">{team2Label}</span>
                    <span className="font-mono text-xs tabular-nums shrink-0">{blueCount}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : isCardBattle ? (
            <div className="space-y-3 border-t border-white/8 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Swords className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-200">نظام المعركة</span>
                </div>
                <span className="text-xs font-medium text-slate-400 tabular-nums">
                  {CARD_BATTLE_TOTAL_ROUNDS} جولات قتالية · ميزانية {CARD_BATTLE_INITIAL_BUDGET} دج
                </span>
              </div>

              <div
                className="grid grid-cols-2 gap-3"
                role="radiogroup"
                aria-label="نظام معركة البطاقات"
              >
                {([
                  {
                    id: '1v1' as const,
                    label: '1v1 · مواجهة فردية',
                    desc: 'لاعبان يتنافسان على ٦ جولات',
                  },
                  {
                    id: '2v2' as const,
                    label: '2v2 · معركة الفرق',
                    desc: '٤ لاعبين (الفريق الأحمر ضد الأزرق)',
                  },
                ]).map((sub) => {
                  const selected = cardSubMode === sub.id;
                  if (isHost) {
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-testid={`card-submode-${sub.id}`}
                        onClick={() => handleSelectSubMode(sub.id)}
                        className={`flex flex-col gap-1 rounded-2xl border p-3.5 text-right transition-colors ${
                          selected
                            ? 'border-amber-400 bg-amber-400/12'
                            : 'border-white/10 bg-[#0B0D14] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-extrabold text-[#F5F2EB]">
                            {sub.label}
                          </span>
                          {selected && (
                            <Check className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          )}
                        </div>
                        <span className="text-xs text-slate-400">{sub.desc}</span>
                      </button>
                    );
                  }
                  return (
                    <div
                      key={sub.id}
                      data-testid={`card-submode-display-${sub.id}`}
                      data-selected={selected ? 'true' : 'false'}
                      className={`flex flex-col gap-1 rounded-2xl border p-3.5 text-right ${
                        selected
                          ? 'border-amber-400/60 bg-amber-400/10'
                          : 'border-white/6 bg-[#0B0D14]/60 opacity-55'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-extrabold text-[#F5F2EB]">
                          {sub.label}
                        </span>
                        {selected && (
                          <Check className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <span className="text-xs text-slate-400">{sub.desc}</span>
                    </div>
                  );
                })}
              </div>

              {/* 2v2 Team Selection Controls (interactive for ALL players) */}
              {cardSubMode === '2v2' && (
                <div className="rounded-2xl border border-white/10 bg-[#0B0D14] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
                      <Shield className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                      اختر فريقك (حد أقصى لاعبان لكل فريق)
                    </span>
                    <span className="text-[11px] text-slate-400">يمكن لأي لاعب اختيار فريقه</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      data-testid="join-team-red"
                      disabled={isBusy || (myPlayer?.team !== 'red' && redCount >= 2)}
                      onClick={() => onSelectTeam('red')}
                      className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-extrabold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        myPlayer?.team === 'red'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                          : 'border-rose-500/25 bg-[#121623] text-rose-300 hover:border-rose-400/60'
                      }`}
                    >
                      <span>الفريق الأحمر</span>
                      <span className="font-mono text-xs tabular-nums">{redCount}/2</span>
                    </button>

                    <button
                      type="button"
                      data-testid="join-team-blue"
                      disabled={isBusy || (myPlayer?.team !== 'blue' && blueCount >= 2)}
                      onClick={() => onSelectTeam('blue')}
                      className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-extrabold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        myPlayer?.team === 'blue'
                          ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                          : 'border-sky-500/25 bg-[#121623] text-sky-300 hover:border-sky-400/60'
                      }`}
                    >
                      <span>الفريق الأزرق</span>
                      <span className="font-mono text-xs tabular-nums">{blueCount}/2</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : isLiarsTable ? (
            <div className="space-y-4 border-t border-white/8 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-rose-400 fill-rose-500/40 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-200">
                    إعدادات طاولة الكذابين
                  </span>
                </div>
                <span className="text-xs text-slate-400">
                  2 إلى 4 لاعبين · 20 ورقة (6 آس، 6 ملك، 6 ملكة، 2 جوكر)
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Starting Lives */}
                <div className="space-y-2">
                  <span className="block text-xs font-bold text-slate-300">
                    عدد الأرواح لكل لاعب
                  </span>
                  <div
                    className="grid grid-cols-2 gap-2"
                    role="radiogroup"
                    aria-label="عدد الأرواح لكل لاعب"
                  >
                    {LIARS_LIVES_OPTIONS.map((opt) => {
                      const selected = liarsLives === opt.value;
                      if (isHost) {
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            data-testid={`liars-lives-${opt.value}`}
                            onClick={() => onUpdateSettings({ liarsStartingLives: opt.value })}
                            className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-extrabold transition-colors whitespace-nowrap ${
                              selected
                                ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                                : 'border-white/10 bg-[#0B0D14] text-slate-300 hover:border-white/25'
                            }`}
                          >
                            ❤️ {opt.label}
                          </button>
                        );
                      }
                      return (
                        <div
                          key={opt.value}
                          data-testid={`liars-lives-display-${opt.value}`}
                          data-selected={selected ? 'true' : 'false'}
                          className={`flex min-h-[44px] items-center justify-center rounded-xl border px-3 py-2 text-sm font-bold whitespace-nowrap ${
                            selected
                              ? 'border-rose-400/60 bg-rose-500/15 text-rose-200'
                              : 'border-white/6 bg-[#0B0D14]/60 text-slate-500'
                          }`}
                        >
                          ❤️ {opt.label}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Turn Timer */}
                <div className="space-y-2">
                  <span className="block text-xs font-bold text-slate-300">
                    وقت الدور الواحد
                  </span>
                  <div
                    className="grid grid-cols-2 gap-2"
                    role="radiogroup"
                    aria-label="وقت الدور في طاولة الكذابين"
                  >
                    {LIARS_TURN_OPTIONS.map((opt) => {
                      const selected = liarsTurnSeconds === opt.value;
                      if (isHost) {
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            data-testid={`liars-turn-${opt.value}`}
                            onClick={() => onUpdateSettings({ liarsTurnSeconds: opt.value })}
                            className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-extrabold transition-colors whitespace-nowrap ${
                              selected
                                ? 'border-amber-400 bg-amber-400 text-[#0B0D14]'
                                : 'border-white/10 bg-[#0B0D14] text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      }
                      return (
                        <div
                          key={opt.value}
                          data-testid={`liars-turn-display-${opt.value}`}
                          data-selected={selected ? 'true' : 'false'}
                          className={`flex min-h-[44px] items-center justify-center rounded-xl border px-3 py-2 text-sm font-bold whitespace-nowrap ${
                            selected
                              ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                              : 'border-white/6 bg-[#0B0D14]/60 text-slate-500'
                          }`}
                        >
                          {opt.label}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 border-t border-white/8 pt-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Hash className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <label htmlFor="rounds-select" className="text-sm font-semibold text-slate-200">
                    عدد الجولات (١ إلى ١٥)
                  </label>
                </div>

                {isHost ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="تقليل عدد الجولات"
                      disabled={settings.maxRounds <= MIN_ROUNDS}
                      onClick={() => handleChangeRounds(settings.maxRounds - 1)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D14] text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-300 disabled:opacity-35"
                    >
                      <Minus className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <select
                      id="rounds-select"
                      data-testid="rounds-select"
                      value={settings.maxRounds}
                      onChange={(e) => handleChangeRounds(Number(e.target.value))}
                      className="min-h-[40px] rounded-xl border border-amber-400/35 bg-[#0B0D14] px-3 py-1.5 text-center font-mono text-base font-bold text-amber-300 tabular-nums focus:border-amber-400 focus:outline-none"
                    >
                      {Array.from({ length: MAX_ROUNDS }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n} className="bg-[#121623] text-[#F5F2EB]">
                          {n} {n === 1 ? 'جولة' : n === 2 ? 'جولتان' : n <= 10 ? 'جولات' : 'جولة'}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label="زيادة عدد الجولات"
                      disabled={settings.maxRounds >= MAX_ROUNDS}
                      onClick={() => handleChangeRounds(settings.maxRounds + 1)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D14] text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-300 disabled:opacity-35"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <span
                    data-testid="rounds-readonly"
                    className="font-mono text-base font-bold text-amber-300 tabular-nums"
                  >
                    {settings.maxRounds}{' '}
                    <span className="font-sans text-xs font-medium text-slate-400">
                      {settings.maxRounds === 1
                        ? 'جولة'
                        : settings.maxRounds === 2
                          ? 'جولتان'
                          : settings.maxRounds <= 10
                            ? 'جولات'
                            : 'جولة'}
                    </span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 3. Timer Selector (hidden in Seen Jeem DZ and Liar's Table which have dedicated timers) */}
          {!isSeenJeem && !isLiarsTable && (
            <div className="space-y-3 border-t border-white/8 pt-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-200">
                    {isCardBattle ? 'وقت الميركاتو (تجهيز التشكيلة)' : 'وقت النقاش والتصويت'}
                  </span>
                </div>
                {!isHost && (
                  <span
                    data-testid="timer-readonly"
                    className="text-sm font-bold text-amber-300"
                  >
                    {formatTimerDurationAr(settings.timerDurationSeconds)}
                  </span>
                )}
              </div>

              <div
                className="grid grid-cols-3 gap-2 sm:grid-cols-5"
                role="radiogroup"
                aria-label={isCardBattle ? 'وقت الميركاتو' : 'وقت النقاش والتصويت'}
              >
                {TIMER_OPTIONS.map((opt) => {
                  const selected = settings.timerDurationSeconds === opt.seconds;
                  if (isHost) {
                    return (
                      <button
                        key={opt.seconds}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-testid={`timer-option-${opt.seconds}`}
                        onClick={() => handleSelectTimer(opt.seconds)}
                        className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                          selected
                            ? 'border-amber-400 bg-amber-400 text-[#0B0D14]'
                            : 'border-white/10 bg-[#0B0D14] text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={opt.seconds}
                      className={`flex min-h-[40px] items-center justify-center rounded-xl border px-2 py-1.5 text-xs font-bold whitespace-nowrap ${
                        selected
                          ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                          : 'border-white/6 bg-[#0B0D14]/60 text-slate-500'
                      }`}
                    >
                      {opt.label}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Live Joined Players & Start Button */}
        <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 space-y-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Users className="w-5 h-5 text-amber-400" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[#F5F2EB]">
                اللاعبون المنضمون
              </h2>
            </div>
            <span
              data-testid="lobby-player-count"
              data-count={connectedPlayers.length}
              className="text-xs sm:text-sm font-medium text-slate-400 tabular-nums"
            >
              {formatConnectedPlayersAr(connectedPlayers.length)}
            </span>
          </div>

          <ul className="space-y-2.5">
            {allPlayers.map((player) => {
              const isPlayerHost = player.id === room.hostId;
              const isMe = player.id === myPlayerId;
              const showTeamTag = (isCardBattle && cardSubMode === '2v2') || isSeenJeem;
              return (
                <li
                  key={player.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#171C2C] px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar
                      name={player.name}
                      avatarIndex={player.avatarIndex}
                      size="sm"
                      dimmed={!player.connected}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`truncate text-sm font-semibold ${
                            player.connected ? 'text-[#F5F2EB]' : 'text-slate-500 line-through'
                          }`}
                        >
                          {player.name}
                        </span>
                        {isMe && (
                          <span className="text-xs font-medium text-amber-400 shrink-0">
                            (أنت)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        {!player.connected ? (
                          <span className="inline-flex items-center gap-1 text-rose-400">
                            <WifiOff className="w-3 h-3" aria-hidden="true" />
                            انقطع اتصاله
                          </span>
                        ) : showTeamTag ? (
                          <span
                            className={
                              player.team === 'red'
                                ? 'font-bold text-rose-300'
                                : player.team === 'blue'
                                  ? 'font-bold text-sky-300'
                                  : 'text-slate-400'
                            }
                          >
                            {player.team === 'red'
                              ? isSeenJeem
                                ? team1Label
                                : 'الفريق الأحمر'
                              : player.team === 'blue'
                                ? isSeenJeem
                                  ? team2Label
                                  : 'الفريق الأزرق'
                                : 'لم يختر فريقاً بعد'}
                          </span>
                        ) : isPlayerHost ? (
                          'الليدر (مضيف الغرفة)'
                        ) : (
                          'جاهز للعب'
                        )}
                      </p>
                    </div>
                  </div>
                  {isPlayerHost && (
                    <Crown
                      className="w-4 h-4 text-amber-400 shrink-0"
                      aria-label="المضيف"
                    />
                  )}
                </li>
              );
            })}
          </ul>

          {settings.gameMode === 'imposter' && connectedPlayers.length === 2 && (
            <p className="text-xs text-amber-300/90">
              ملاحظة: لعبة «سؤال الإمبوستر» تكون أمتع بـ ٣ لاعبين أو أكثر، ويمكنك البدء الآن أيضاً.
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="border-t border-white/8 pt-5">
            {isHost ? (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={!canStart || isBusy}
                  onClick={onStartGame}
                  data-testid="lobby-start-btn"
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <Play className="w-5 h-5 fill-current shrink-0" aria-hidden="true" />
                  <span>{isBusy ? 'جاري البدء...' : 'ابدأ اللعبة'}</span>
                </button>
                {!canStart && (
                  <p className="text-center text-xs text-slate-400">
                    {isSeenJeem && !seenJeemCheck.ok
                      ? seenJeemCheck.reason
                      : isCardBattle && !cardLobbyCheck.ok
                        ? cardLobbyCheck.reason
                        : isLiarsTable && !liarsLobbyCheck.ok
                          ? liarsLobbyCheck.reason
                          : 'تحتاج إلى انضمام لاعب واحد آخر على الأقل لبدء اللعبة.'}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-center text-sm font-medium text-slate-300 py-1">
                بانتظار الليدر <span className="font-bold text-amber-300">{hostName}</span> لبدء
                اللعبة...
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Full-Width 18-Category Picker Grid when Seen Jeem DZ is selected */}
      {isSeenJeem && (
        <section
          aria-label="اختيار 6 فئات لسين جيم DZ"
          data-testid="sj-category-picker"
          className="rounded-3xl border border-white/10 bg-[#121623] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <LayoutGrid className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#F5F2EB]">
                  اختر ٦ فئات للمباراة (٣ لـ {team1Label} و ٣ لـ {team2Label})
                </h2>
              </div>
              <p className="text-xs text-slate-400">
                <span
                  data-testid="sj-selected-count"
                  className="font-mono font-bold text-amber-300 tabular-nums"
                >
                  {selectedCategoryIds.length} / {SEEN_JEEM_REQUIRED_CATEGORIES}
                </span>{' '}
                فئات مختارة · أول ٣ فئات تحسب لـ{' '}
                <span className="text-rose-300 font-semibold">{team1Label}</span> وآخر ٣ لـ{' '}
                <span className="text-sky-300 font-semibold">{team2Label}</span>.
              </p>
            </div>

            {isHost && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="sj-random-cats"
                  onClick={handlePickRandomCategories}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/12 px-3.5 py-2 text-xs font-extrabold text-amber-200 transition-colors hover:bg-amber-400/20 whitespace-nowrap"
                >
                  <Shuffle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>اختيار 6 عشوائية</span>
                </button>

                {selectedCategoryIds.length > 0 && (
                  <button
                    type="button"
                    data-testid="sj-clear-cats"
                    onClick={handleClearCategories}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#0B0D14] px-3 py-2 text-xs font-bold text-slate-300 transition-colors hover:border-rose-400/40 hover:text-rose-300 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>مسح</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {SEEN_JEEM_CATEGORIES.map((cat) => {
              const selectedIndex = selectedCategoryIds.indexOf(cat.id);
              const isSelected = selectedIndex !== -1;
              const isTeam1Pick = isSelected && selectedIndex < 3;
              const isMaxReached =
                !isSelected && selectedCategoryIds.length >= SEEN_JEEM_REQUIRED_CATEGORIES;

              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`sj-cat-${cat.id}`}
                  aria-pressed={isSelected}
                  disabled={!isHost || isMaxReached}
                  onClick={() => handleToggleSeenJeemCategory(cat.id)}
                  className={`group relative flex flex-col overflow-hidden rounded-2xl border text-right transition-all ${
                    isSelected
                      ? isTeam1Pick
                        ? 'border-rose-400 ring-2 ring-rose-400/45 shadow-lg shadow-rose-500/15'
                        : 'border-sky-400 ring-2 ring-sky-400/45 shadow-lg shadow-sky-500/15'
                      : isHost
                        ? 'border-white/10 bg-[#0B0D14] hover:border-amber-400/50 disabled:opacity-45 disabled:cursor-not-allowed'
                        : 'border-white/8 bg-[#0B0D14]/70 opacity-75 cursor-default'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0B0D14]">
                    <img
                      src={cat.cover}
                      alt={cat.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
                    />

                    {isSelected && (
                      <div
                        className={`absolute top-2 right-2 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-black text-white shadow ${
                          isTeam1Pick ? 'bg-rose-600' : 'bg-sky-600'
                        }`}
                      >
                        <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span className="truncate max-w-[82px]">
                          {isTeam1Pick ? team1Label : team2Label}
                        </span>
                      </div>
                    )}
                  </div>

                  <div
                    className={`px-2.5 py-2 text-center border-t ${
                      isSelected
                        ? isTeam1Pick
                          ? 'border-rose-400/30 bg-rose-950/80 text-rose-100'
                          : 'border-sky-400/30 bg-sky-950/80 text-sky-100'
                        : 'border-white/8 bg-[#151A2B] text-[#F5F2EB]'
                    }`}
                  >
                    <span className="block font-display text-xs sm:text-sm font-extrabold truncate">
                      {cat.title}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
