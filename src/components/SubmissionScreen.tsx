import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, PenLine, RefreshCw, Send, XCircle } from 'lucide-react';
import { getEffectiveSettings, MAX_STORY_LENGTH, validateStories } from '../game/rules';
import type { RoomData } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface SubmissionScreenProps {
  room: RoomData;
  myPlayerId: string;
  isBusy: boolean;
  error: string | null;
  onSubmitStories: (lie1: string, lie2: string, truth: string) => Promise<void>;
  onReassignStoryteller: () => Promise<void>;
}

export function SubmissionScreen({
  room,
  myPlayerId,
  isBusy,
  error,
  onSubmitStories,
  onReassignStoryteller,
}: SubmissionScreenProps) {
  const [lie1, setLie1] = useState('');
  const [lie2, setLie2] = useState('');
  const [truth, setTruth] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const round = room.currentRound;
  if (!round || !round.storytellerId) return null;

  const settings = getEffectiveSettings(room);
  const storyteller = room.players[round.storytellerId];
  const isStoryteller = round.storytellerId === myPlayerId;
  const isHost = room.hostId === myPlayerId;
  const storytellerOffline = storyteller ? !storyteller.connected : true;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const check = validateStories(lie1, lie2, truth);
    if (!check.ok) {
      setLocalError(check.error);
      return;
    }

    await onSubmitStories(check.values.lie1, check.values.lie2, check.values.truth);
  };

  if (!isStoryteller) {
    return (
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-10 text-center space-y-6">
        <div className="mx-auto flex flex-col items-center gap-4">
          <div className="relative">
            <PlayerAvatar
              name={storyteller?.name ?? 'الراوي'}
              avatarIndex={storyteller?.avatarIndex ?? 0}
              size="lg"
              dimmed={storytellerOffline}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-amber-400">
              الجولة <span className="tabular-nums">{round.roundNumber}</span> من{' '}
              <span className="tabular-nums">{settings.maxRounds}</span> · مرحلة كتابة القصص
            </p>
            <h1 className="font-display text-2xl font-extrabold text-[#F5F2EB] sm:text-3xl">
              دور <span className="text-amber-300">{storyteller?.name ?? 'الراوي'}</span> الآن
            </h1>
            <p className="mx-auto max-w-md text-sm sm:text-base leading-relaxed text-slate-400">
              يقوم الراوي حالياً بتأليف كذبتين محبوكتين وقصة واحدة حقيقية. استعد لاكتشاف الحقيقة فور ظهور القصص!
            </p>
          </div>
        </div>

        <div className="mx-auto inline-flex items-center gap-2 text-sm font-medium text-slate-300">
          <Clock className="w-4 h-4 text-amber-400" aria-hidden="true" />
          <span>جاري انتظار إرسال القصص...</span>
        </div>

        {storytellerOffline && (
          <div className="mx-auto max-w-md rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-3">
            <p className="text-sm font-medium text-rose-200">
              يبدو أن اتصال الراوي قد انقطع.
            </p>
            {isHost && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onReassignStoryteller}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-sm font-bold text-[#0B0D14] transition-colors hover:bg-amber-300 disabled:opacity-50"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>اختيار راوٍ آخر</span>
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  const displayError = localError || error;

  return (
    <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-8 space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
          <PenLine className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            الجولة <span className="tabular-nums">{round.roundNumber}</span> من{' '}
            <span className="tabular-nums">{settings.maxRounds}</span> · أنت الراوي في هذه الجولة
          </span>
        </div>
        <h1 className="font-display text-2xl font-extrabold text-[#F5F2EB] sm:text-3xl">
          اكتب كذبتين وحقيقة واحدة عنك
        </h1>
        <p className="text-sm text-slate-400">
          لا تقلق بشأن الترتيب — سنقوم بخلط القصص الثلاث عشوائياً تلقائياً عند الإرسال حتى لا يكشفك أحد!
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Lie 1 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="story-lie-1"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-300"
            >
              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>قصة كاذبة 1</span>
            </label>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {lie1.trim().length}/{MAX_STORY_LENGTH}
            </span>
          </div>
          <textarea
            id="story-lie-1"
            name="lie1"
            rows={2}
            maxLength={MAX_STORY_LENGTH}
            value={lie1}
            onChange={(e) => {
              setLie1(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder="اكتب قصة غير حقيقية لكنها تبدو مقنعة..."
            className="w-full resize-none rounded-xl border border-rose-400/25 bg-[#0B0D14] px-4 py-3 text-base text-[#F5F2EB] placeholder:text-slate-500 transition-colors focus:border-rose-400 focus:outline-none"
          />
        </div>

        {/* Lie 2 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="story-lie-2"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-300"
            >
              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>قصة كاذبة 2</span>
            </label>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {lie2.trim().length}/{MAX_STORY_LENGTH}
            </span>
          </div>
          <textarea
            id="story-lie-2"
            name="lie2"
            rows={2}
            maxLength={MAX_STORY_LENGTH}
            value={lie2}
            onChange={(e) => {
              setLie2(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder="اكتب كذبة ثانية لزيادة التحدي والتشويق..."
            className="w-full resize-none rounded-xl border border-rose-400/25 bg-[#0B0D14] px-4 py-3 text-base text-[#F5F2EB] placeholder:text-slate-500 transition-colors focus:border-rose-400 focus:outline-none"
          />
        </div>

        {/* Truth */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="story-truth"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-300"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>قصة حقيقية</span>
            </label>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {truth.trim().length}/{MAX_STORY_LENGTH}
            </span>
          </div>
          <textarea
            id="story-truth"
            name="truth"
            rows={2}
            maxLength={MAX_STORY_LENGTH}
            value={truth}
            onChange={(e) => {
              setTruth(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder="اكتب حقيقة حدثت معك فعلاً وقد لا يصدقها الآخرون..."
            className="w-full resize-none rounded-xl border border-emerald-400/30 bg-[#0B0D14] px-4 py-3 text-base text-[#F5F2EB] placeholder:text-slate-500 transition-colors focus:border-emerald-400 focus:outline-none"
          />
        </div>

        {displayError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
          >
            {displayError}
          </div>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55"
        >
          <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isBusy ? 'جاري الخلط والإرسال...' : 'إرسال القصص وبدء التصويت'}</span>
        </button>
      </form>
    </section>
  );
}
