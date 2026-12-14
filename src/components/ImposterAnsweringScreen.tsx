import { useState, type FormEvent } from 'react';
import { Check, Clock, FastForward, HelpCircle, Send, WifiOff } from 'lucide-react';
import {
  MAX_ANSWER_LENGTH,
  getAllPlayers,
  getConnectedPlayers,
  getEffectiveSettings,
  validateImposterAnswer,
} from '../game/rules';
import type { RoomData } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface ImposterAnsweringScreenProps {
  room: RoomData;
  myPlayerId: string;
  isBusy: boolean;
  error: string | null;
  onSubmitAnswer: (answer: string) => Promise<void>;
  onForceAdvance: () => Promise<void>;
}

export function ImposterAnsweringScreen({
  room,
  myPlayerId,
  isBusy,
  error,
  onSubmitAnswer,
  onForceAdvance,
}: ImposterAnsweringScreenProps) {
  const [answer, setAnswer] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const round = room.currentRound;
  if (!round) return null;

  const settings = getEffectiveSettings(room);
  const isImposter = round.imposterId === myPlayerId;
  // IMPORTANT: The UI must be 100% identical for Imposter and normal players!
  const privateQuestion = isImposter ? round.imposterQuestion : round.normalQuestion;

  const answers = round.answers ?? {};
  const mySubmittedAnswer = answers[myPlayerId];
  const hasSubmitted = typeof mySubmittedAnswer === 'string' && mySubmittedAnswer.trim().length > 0;

  const isHost = room.hostId === myPlayerId;
  const allPlayers = getAllPlayers(room.players);
  const connectedPlayers = getConnectedPlayers(room.players);
  const submittedConnectedCount = connectedPlayers.filter(
    (p) => typeof answers[p.id] === 'string' && answers[p.id].trim().length > 0
  ).length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const check = validateImposterAnswer(answer);
    if (!check.ok) {
      setLocalError(check.error);
      return;
    }

    await onSubmitAnswer(check.value);
  };

  const displayError = localError || error;

  return (
    <div className="space-y-6">
      {/* Private Question & Answer Card — 100% identical appearance for every player */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
            <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              الجولة <span className="tabular-nums">{round.roundNumber}</span> من{' '}
              <span className="tabular-nums">{settings.maxRounds}</span> · الإجابة السرية
            </span>
          </div>
          <h1
            data-testid="imposter-private-question"
            className="font-display text-2xl font-extrabold leading-snug text-[#F5F2EB] sm:text-3xl"
          >
            {privateQuestion}
          </h1>
          <p className="text-sm text-slate-400">
            اكتب إجابة قصيرة وصريحة على سؤالك. ستُعرض إجابات الجميع في مرحلة النقاش والتصويت.
          </p>
        </div>

        {hasSubmitted ? (
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>تم إرسال إجابتك بنجاح</span>
            </div>
            <p className="text-base font-semibold text-[#F5F2EB]">{mySubmittedAnswer}</p>
            <p className="text-xs text-slate-300">
              بانتظار بقية اللاعبين لإرسال إجاباتهم...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="imposter-answer-input"
                  className="text-sm font-semibold text-slate-200"
                >
                  إجابتك القصيرة
                </label>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {answer.trim().length}/{MAX_ANSWER_LENGTH}
                </span>
              </div>
              <input
                id="imposter-answer-input"
                name="answer"
                type="text"
                autoComplete="off"
                maxLength={MAX_ANSWER_LENGTH}
                value={answer}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="اكتب إجابتك هنا..."
                className="w-full min-h-[52px] rounded-xl border border-white/12 bg-[#0B0D14] px-4 py-3 text-base text-[#F5F2EB] placeholder:text-slate-500 transition-colors focus:border-amber-400 focus:outline-none"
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
              <span>{isBusy ? 'جاري الإرسال...' : 'إرسال الإجابة'}</span>
            </button>
          </form>
        )}
      </section>

      {/* Live Submission Status List + Host Force-Advance for AFK Players */}
      <section
        aria-label="حالة إجابات اللاعبين"
        className="rounded-3xl border border-white/10 bg-[#121623] p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#F5F2EB]">
            حالة الإجابات
          </h2>
          <span
            data-testid="answering-progress"
            className="text-sm font-medium text-slate-400 tabular-nums"
          >
            أجاب {submittedConnectedCount} من {connectedPlayers.length}
          </span>
        </div>

        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {allPlayers.map((player) => {
            const done = typeof answers[player.id] === 'string' && answers[player.id].trim().length > 0;
            return (
              <li
                key={player.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#171C2C] px-4 py-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerAvatar
                    name={player.name}
                    avatarIndex={player.avatarIndex}
                    size="sm"
                    dimmed={!player.connected}
                  />
                  <span
                    className={`truncate text-sm font-semibold ${
                      player.connected ? 'text-[#F5F2EB]' : 'text-slate-500 line-through'
                    }`}
                  >
                    {player.name}
                    {player.id === myPlayerId && (
                      <span className="mr-1 text-xs text-amber-400">(أنت)</span>
                    )}
                  </span>
                </div>

                <span className="text-xs font-semibold whitespace-nowrap shrink-0">
                  {!player.connected ? (
                    <span className="inline-flex items-center gap-1 text-rose-400">
                      <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                      غير متصل
                    </span>
                  ) : done ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      تم الإرسال
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      يكتب الآن...
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>

        {isHost && (
          <div className="border-t border-white/8 pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-400">
              هل تأخر أحد اللاعبين؟ يمكنك الانتقال مباشرة لمرحلة النقاش والتصويت.
            </p>
            <button
              type="button"
              disabled={isBusy}
              onClick={onForceAdvance}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-2 text-sm font-bold text-amber-300 transition-colors hover:bg-amber-400/20 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FastForward className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>إنهاء الإجابات والانتقال للتصويت</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
