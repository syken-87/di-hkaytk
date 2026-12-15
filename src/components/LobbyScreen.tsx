import { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Drama,
  Gamepad2,
  Hash,
  Link2,
  Minus,
  Play,
  Plus,
  Shield,
  Sparkles,
  Swords,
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
import type {
  CardSubMode,
  GameMode,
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
  const cardSubMode: CardSubMode = settings.cardSubMode ?? '1v1';
  const cardLobbyCheck = validateCardBattleLobbyReady(room.players, cardSubMode);
  const canStart = isCardBattle
    ? cardLobbyCheck.ok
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

  return (
    <div className="mx-auto max-w-5xl space-y-6">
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
                ? 'اضبط نوع اللعبة، عدد الجولات، ووقت النقاش ثم اضغط على بدء اللعبة.'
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

          {/* 1. Game Mode Selector */}
          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-slate-200">اختيار اللعبة</p>
            <div
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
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

          {/* 2. Conditional: Card Battle Sub-Mode (1v1 / 2v2) OR Number of Rounds (1 - 15) */}
          {isCardBattle ? (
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

          {/* 3. Timer Selector */}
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
              const showTeamTag = isCardBattle && cardSubMode === '2v2';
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
                              ? 'الفريق الأحمر'
                              : player.team === 'blue'
                                ? 'الفريق الأزرق'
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
                    {isCardBattle && !cardLobbyCheck.ok
                      ? cardLobbyCheck.reason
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
    </div>
  );
}
