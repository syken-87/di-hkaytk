import { useState } from 'react';
import {
  Flag,
  ImageOff,
  Minus,
  Plus,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  SEEN_JEEM_CATEGORY_BY_ID,
  type SeenJeemCategory,
  type SeenJeemQuestion,
} from '../game/seenJeemData';
import {
  SEEN_JEEM_MANUAL_SCORE_STEP,
  SEEN_JEEM_TOTAL_QUESTIONS,
  normalizeSeenJeemState,
} from '../game/seenJeemRules';
import type {
  RoomData,
  SeenJeemLifelineKey,
  SeenJeemTeamId,
  SeenJeemTeamLifelines,
} from '../game/types';
import { SeenJeemQuestionModal } from './SeenJeemQuestionModal';

interface SeenJeemBoardScreenProps {
  room: RoomData;
  myPlayerId: string;
  serverTimeOffset: number;
  isBusy: boolean;
  error: string | null;
  onOpenQuestion: (categoryId: string, questionId: string) => Promise<void>;
  onActivateLifeline: (team: SeenJeemTeamId, lifeline: SeenJeemLifelineKey) => Promise<void>;
  onRevealAnswer: () => Promise<void>;
  onAwardQuestion: (winner: SeenJeemTeamId | 'none') => Promise<void>;
  onAdjustScore: (team: SeenJeemTeamId, delta: number) => Promise<void>;
  onFinishMatch: () => Promise<void>;
}

const POINT_ORDER: ReadonlyArray<200 | 400 | 600> = [200, 400, 600];

function CategoryCoverImage({ category }: { category: SeenJeemCategory }) {
  const [broken, setBroken] = useState(false);

  if (broken) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#161C2E] px-2 text-center text-slate-400">
        <ImageOff className="w-6 h-6 text-slate-500" aria-hidden="true" />
        <span className="text-xs font-bold text-slate-300">{category.title}</span>
      </div>
    );
  }

  return (
    <img
      src={category.cover}
      alt={category.title}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
}

function LifelineStatusRow({
  lifelines,
  teamTestPrefix,
}: {
  lifelines: SeenJeemTeamLifelines;
  teamTestPrefix: string;
}) {
  const items: Array<{
    key: SeenJeemLifelineKey;
    label: string;
    used: boolean;
    icon: 'double' | 'pit' | 'call';
  }> = [
    { key: 'double', label: '×2 دبل النقاط', used: lifelines.double, icon: 'double' },
    { key: 'pit', label: '🕳️ الحفرة', used: lifelines.pit, icon: 'pit' },
    { key: 'callFriend', label: '📞 اتصال بصديق', used: lifelines.callFriend, icon: 'call' },
  ];

  return (
    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/8">
      {items.map((item) => (
        <div
          key={item.key}
          data-testid={`${teamTestPrefix}-lifeline-${item.key}`}
          data-used={item.used ? 'true' : 'false'}
          className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition-opacity ${
            item.used
              ? 'border-white/5 bg-[#0B0D14]/60 text-slate-500 opacity-40 line-through'
              : 'border-white/12 bg-[#161C2E] text-slate-100'
          }`}
        >
          <div className="flex items-center gap-1 text-[11px] sm:text-xs font-bold whitespace-nowrap">
            {item.icon === 'double' && (
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{item.label}</span>
          </div>
          <span className="text-[10px] font-medium text-slate-400">
            {item.used ? 'مُستخدم' : 'متاح'}
          </span>
        </div>
      ))}
    </div>
  );
}

export function SeenJeemBoardScreen({
  room,
  myPlayerId,
  serverTimeOffset,
  isBusy,
  error,
  onOpenQuestion,
  onActivateLifeline,
  onRevealAnswer,
  onAwardQuestion,
  onAdjustScore,
  onFinishMatch,
}: SeenJeemBoardScreenProps) {
  const seenJeem = normalizeSeenJeemState(room.seenJeem);
  const isHost = room.hostId === myPlayerId;
  const hostName = room.players[room.hostId]?.name ?? 'المضيف';

  const categories = seenJeem.selectedCategoryIds
    .map((id) => SEEN_JEEM_CATEGORY_BY_ID[id])
    .filter((cat): cat is SeenJeemCategory => Boolean(cat));

  const answeredSet = new Set(seenJeem.answeredQuestionIds);
  const answeredCount = seenJeem.answeredQuestionIds.length;
  const currentTurnName =
    seenJeem.currentTurn === 'team1' ? seenJeem.team1Name : seenJeem.team2Name;

  const findQuestion = (
    cat: SeenJeemCategory,
    side: 'right' | 'left',
    points: 200 | 400 | 600
  ): SeenJeemQuestion | undefined =>
    cat.questions.find((q) => q.side === side && q.points === points);

  return (
    <div className="space-y-5" data-testid="seen-jeem-board">
      {/* Compact Board Status Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#121623] px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <Trophy
              className={`w-5 h-5 shrink-0 ${
                seenJeem.currentTurn === 'team1' ? 'text-rose-400' : 'text-sky-400'
              }`}
              aria-hidden="true"
            />
            <span className="text-sm font-medium text-slate-300">الدور الحالي:</span>
            <strong
              data-testid="sj-current-turn"
              className={`font-display text-base sm:text-lg font-black ${
                seenJeem.currentTurn === 'team1' ? 'text-rose-300' : 'text-sky-300'
              }`}
            >
              {currentTurnName}
            </strong>
          </div>

          <span aria-hidden="true" className="hidden sm:inline text-slate-600">
            ·
          </span>

          <span
            data-testid="sj-progress-count"
            className="text-xs sm:text-sm font-semibold text-slate-300 tabular-nums"
          >
            {answeredCount} / {SEEN_JEEM_TOTAL_QUESTIONS} سؤال
          </span>

          {seenJeem.lastAwardSummary && (
            <>
              <span aria-hidden="true" className="hidden md:inline text-slate-600">
                ·
              </span>
              <span className="text-xs font-medium text-amber-300 truncate max-w-xs sm:max-w-md">
                {seenJeem.lastAwardSummary}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isHost && (
            <span className="text-xs text-slate-400">
              يتحكم الليدر ({hostName}) باللوحة
            </span>
          )}
          {isHost && (
            <button
              type="button"
              disabled={isBusy || Boolean(seenJeem.activeQuestion)}
              onClick={onFinishMatch}
              data-testid="sj-finish-btn"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-1.5 text-xs sm:text-sm font-bold text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-45 whitespace-nowrap"
            >
              <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>إنهاء المباراة</span>
            </button>
          )}
        </div>
      </section>

      {error && !seenJeem.activeQuestion && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Main 3x2 Seen Jeem Category Grid */}
      <section
        aria-label="لوحة فئات سين جيم"
        className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {categories.map((cat, idx) => {
          const ownerTeamLabel = idx < 3 ? seenJeem.team1Name : seenJeem.team2Name;
          return (
            <article
              key={cat.id}
              data-testid={`sj-category-tile-${cat.id}`}
              className="group grid grid-cols-[68px_1fr_68px] sm:grid-cols-[74px_1fr_74px] items-stretch gap-2 rounded-2xl border border-white/10 bg-[#121623] p-2.5 shadow-lg shadow-black/25"
            >
              {/* Right Column (Question Set A — first in RTL grid) */}
              <div className="flex flex-col justify-between gap-2">
                {POINT_ORDER.map((pts) => {
                  const q = findQuestion(cat, 'right', pts);
                  if (!q) return null;
                  const played = answeredSet.has(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      data-testid={`sj-q-${q.id}`}
                      aria-label={`${cat.title} - ${pts} نقطة يمين`}
                      disabled={played || !isHost || isBusy || Boolean(seenJeem.activeQuestion)}
                      onClick={() => onOpenQuestion(cat.id, q.id)}
                      className={`flex min-h-[54px] flex-1 items-center justify-center rounded-xl border font-mono text-lg font-black tabular-nums transition-all ${
                        played
                          ? 'border-white/5 bg-[#0B0D14] text-slate-600 line-through opacity-35 cursor-not-allowed'
                          : isHost
                            ? 'border-amber-400/30 bg-[#181E30] text-amber-300 hover:border-amber-300 hover:bg-amber-400 hover:text-[#0B0D14] active:scale-[0.97]'
                            : 'border-white/10 bg-[#181E30] text-amber-300 cursor-default'
                      }`}
                    >
                      {pts}
                    </button>
                  );
                })}
              </div>

              {/* Center: Category Cover Image + Bold Red Ribbon Banner */}
              <div className="relative flex min-h-[180px] flex-col overflow-hidden rounded-xl border border-white/12 bg-[#0B0D14]">
                <div className="relative flex-1 overflow-hidden">
                  <CategoryCoverImage category={cat} />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/35"
                  />
                  <span className="absolute top-2 right-2 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-bold text-slate-200 backdrop-blur-xs">
                    {ownerTeamLabel}
                  </span>
                </div>

                <div className="relative z-10 border-t border-rose-300/25 bg-gradient-to-l from-rose-700 via-red-600 to-rose-700 px-2.5 py-2 text-center shadow-inner">
                  <h2 className="font-display text-sm sm:text-[15px] font-black tracking-tight text-white truncate">
                    {cat.title}
                  </h2>
                </div>
              </div>

              {/* Left Column (Question Set B — third in RTL grid) */}
              <div className="flex flex-col justify-between gap-2">
                {POINT_ORDER.map((pts) => {
                  const q = findQuestion(cat, 'left', pts);
                  if (!q) return null;
                  const played = answeredSet.has(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      data-testid={`sj-q-${q.id}`}
                      aria-label={`${cat.title} - ${pts} نقطة يسار`}
                      disabled={played || !isHost || isBusy || Boolean(seenJeem.activeQuestion)}
                      onClick={() => onOpenQuestion(cat.id, q.id)}
                      className={`flex min-h-[54px] flex-1 items-center justify-center rounded-xl border font-mono text-lg font-black tabular-nums transition-all ${
                        played
                          ? 'border-white/5 bg-[#0B0D14] text-slate-600 line-through opacity-35 cursor-not-allowed'
                          : isHost
                            ? 'border-amber-400/30 bg-[#181E30] text-amber-300 hover:border-amber-300 hover:bg-amber-400 hover:text-[#0B0D14] active:scale-[0.97]'
                            : 'border-white/10 bg-[#181E30] text-amber-300 cursor-default'
                      }`}
                    >
                      {pts}
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
      </section>

      {/* Bottom Control Bar: Team 1 & Team 2 Scores + Manual +/- + 3 Lifelines Each */}
      <section
        aria-label="لوحة نقاط الفريقين ووسائل المساعدة"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        {/* Team 1 Card */}
        <div
          data-testid="sj-team1-panel"
          data-active-turn={seenJeem.currentTurn === 'team1' ? 'true' : 'false'}
          className={`rounded-3xl border p-5 space-y-4 transition-all ${
            seenJeem.currentTurn === 'team1'
              ? 'border-rose-400 bg-rose-500/12 shadow-xl shadow-rose-500/15'
              : 'border-white/10 bg-[#121623]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg sm:text-xl font-black text-rose-100 truncate">
                  {seenJeem.team1Name}
                </h3>
                {seenJeem.currentTurn === 'team1' && (
                  <span className="text-xs font-extrabold text-amber-300 whitespace-nowrap">
                    · الدور الحالي
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                فئات الفريق الأول (٣ فئات)
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isHost && (
                <button
                  type="button"
                  data-testid="sj-minus-team1"
                  aria-label={`إنقاص نقاط ${seenJeem.team1Name}`}
                  disabled={isBusy}
                  onClick={() => onAdjustScore('team1', -SEEN_JEEM_MANUAL_SCORE_STEP)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D14] text-slate-200 transition-colors hover:border-rose-400/50 hover:text-rose-300 disabled:opacity-45"
                >
                  <Minus className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              <div
                data-testid="sj-score-team1"
                className="min-w-[88px] rounded-2xl border border-rose-400/35 bg-[#0B0D14] px-4 py-2 text-center font-mono text-3xl font-black text-rose-300 tabular-nums"
              >
                {seenJeem.team1Score}
              </div>

              {isHost && (
                <button
                  type="button"
                  data-testid="sj-plus-team1"
                  aria-label={`زيادة نقاط ${seenJeem.team1Name}`}
                  disabled={isBusy}
                  onClick={() => onAdjustScore('team1', SEEN_JEEM_MANUAL_SCORE_STEP)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D14] text-slate-200 transition-colors hover:border-emerald-400/50 hover:text-emerald-300 disabled:opacity-45"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <LifelineStatusRow
            lifelines={seenJeem.lifelines.team1}
            teamTestPrefix="sj-team1"
          />
        </div>

        {/* Team 2 Card */}
        <div
          data-testid="sj-team2-panel"
          data-active-turn={seenJeem.currentTurn === 'team2' ? 'true' : 'false'}
          className={`rounded-3xl border p-5 space-y-4 transition-all ${
            seenJeem.currentTurn === 'team2'
              ? 'border-sky-400 bg-sky-500/12 shadow-xl shadow-sky-500/15'
              : 'border-white/10 bg-[#121623]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg sm:text-xl font-black text-sky-100 truncate">
                  {seenJeem.team2Name}
                </h3>
                {seenJeem.currentTurn === 'team2' && (
                  <span className="text-xs font-extrabold text-amber-300 whitespace-nowrap">
                    · الدور الحالي
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                فئات الفريق الثاني (٣ فئات)
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isHost && (
                <button
                  type="button"
                  data-testid="sj-minus-team2"
                  aria-label={`إنقاص نقاط ${seenJeem.team2Name}`}
                  disabled={isBusy}
                  onClick={() => onAdjustScore('team2', -SEEN_JEEM_MANUAL_SCORE_STEP)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D14] text-slate-200 transition-colors hover:border-rose-400/50 hover:text-rose-300 disabled:opacity-45"
                >
                  <Minus className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              <div
                data-testid="sj-score-team2"
                className="min-w-[88px] rounded-2xl border border-sky-400/35 bg-[#0B0D14] px-4 py-2 text-center font-mono text-3xl font-black text-sky-300 tabular-nums"
              >
                {seenJeem.team2Score}
              </div>

              {isHost && (
                <button
                  type="button"
                  data-testid="sj-plus-team2"
                  aria-label={`زيادة نقاط ${seenJeem.team2Name}`}
                  disabled={isBusy}
                  onClick={() => onAdjustScore('team2', SEEN_JEEM_MANUAL_SCORE_STEP)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D14] text-slate-200 transition-colors hover:border-emerald-400/50 hover:text-emerald-300 disabled:opacity-45"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <LifelineStatusRow
            lifelines={seenJeem.lifelines.team2}
            teamTestPrefix="sj-team2"
          />
        </div>
      </section>

      {/* Full-Screen Synced Question Modal */}
      <SeenJeemQuestionModal
        seenJeem={seenJeem}
        isHost={isHost}
        hostName={hostName}
        serverTimeOffset={serverTimeOffset}
        isBusy={isBusy}
        error={error}
        onActivateLifeline={onActivateLifeline}
        onRevealAnswer={onRevealAnswer}
        onAwardQuestion={onAwardQuestion}
      />
    </div>
  );
}
