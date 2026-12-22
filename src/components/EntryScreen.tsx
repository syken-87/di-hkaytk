import { useState, type FormEvent } from 'react';
import { ArrowLeft, DoorOpen, PlusCircle, Sparkles } from 'lucide-react';
import {
  MAX_NICKNAME_LENGTH,
  normalizeRoomCode,
  validateNickname,
  validateRoomCodeInput,
} from '../game/rules';
import { BrandEmblem } from './BrandEmblem';

interface EntryScreenProps {
  initialNickname: string;
  initialRoomCode: string;
  isLoading: boolean;
  externalError: string | null;
  onCreateRoom: (nickname: string) => Promise<void>;
  onJoinRoom: (nickname: string, roomCode: string) => Promise<void>;
}

export function EntryScreen({
  initialNickname,
  initialRoomCode,
  isLoading,
  externalError,
  onCreateRoom,
  onJoinRoom,
}: EntryScreenProps) {
  const [mode, setMode] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [nickname, setNickname] = useState(initialNickname);
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [localError, setLocalError] = useState<string | null>(null);

  const errorMessage = localError || externalError;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const nickCheck = validateNickname(nickname);
    if (!nickCheck.ok) {
      setLocalError(nickCheck.error);
      return;
    }

    if (mode === 'create') {
      await onCreateRoom(nickCheck.value);
      return;
    }

    const codeCheck = validateRoomCodeInput(roomCode);
    if (!codeCheck.ok) {
      setLocalError(codeCheck.error);
      return;
    }

    await onJoinRoom(nickCheck.value, codeCheck.value);
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl items-center px-4 py-6 sm:px-6 lg:py-12">
      <div className="grid w-full grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-12">
        {/* Brand Intro */}
        <section className="space-y-4 lg:col-span-7 lg:row-start-1">
          <div className="flex items-center gap-3.5">
            <BrandEmblem className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" />
            <div>
              <p className="text-xs sm:text-sm font-medium text-amber-400">
                لعبة التحدي والذكاء الجماعية
              </p>
              <h1 className="font-display text-3xl font-black tracking-tight text-[#F5F2EB] sm:text-5xl">
                كذبتين وحقيقة
              </h1>
            </div>
          </div>
          <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-lg">
            هل تستطيع إقناع أصدقائك بكذبة محبوكة، أم سيكتشفون القصة الحقيقية من
            النظرة الأولى؟ أنشئ غرفة في ثوانٍ وابدأ جولات الضحك والتخمين مباشرة.
          </p>
        </section>

        {/* Action Panel — immediately above the fold on mobile, left column on desktop */}
        <section className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2">
          <div className="rounded-3xl border border-white/10 bg-[#121623] p-5 shadow-2xl shadow-black/40 sm:p-8">
            <div
              role="tablist"
              aria-label="خيارات الدخول للغرفة"
              className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#0B0D14] p-1.5 border border-white/6 sm:mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'create'}
                onClick={() => {
                  setMode('create');
                  setLocalError(null);
                }}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition-colors whitespace-nowrap ${
                  mode === 'create'
                    ? 'bg-amber-400 text-[#0B0D14]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                إنشاء غرفة
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'join'}
                onClick={() => {
                  setMode('join');
                  setLocalError(null);
                }}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition-colors whitespace-nowrap ${
                  mode === 'join'
                    ? 'bg-amber-400 text-[#0B0D14]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <DoorOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                انضمام لغرفة
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div className="space-y-2">
                <label
                  htmlFor="player-nickname"
                  className="block text-sm font-semibold text-slate-200"
                >
                  اسمك المستعار
                </label>
                <input
                  id="player-nickname"
                  name="nickname"
                  type="text"
                  autoComplete="nickname"
                  maxLength={MAX_NICKNAME_LENGTH}
                  value={nickname}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="مثال: أحمد، سارة، أبو فهد..."
                  className="w-full min-h-[48px] rounded-xl border border-white/12 bg-[#0B0D14] px-4 py-3 text-base text-[#F5F2EB] placeholder:text-slate-500 transition-colors focus:border-amber-400 focus:outline-none"
                />
              </div>

              {mode === 'join' && (
                <div className="space-y-2">
                  <label
                    htmlFor="room-code-input"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    رمز الغرفة (٤ أحرف)
                  </label>
                  <input
                    id="room-code-input"
                    name="roomCode"
                    type="text"
                    dir="ltr"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    maxLength={4}
                    value={roomCode}
                    onChange={(e) => {
                      setRoomCode(normalizeRoomCode(e.target.value));
                      if (localError) setLocalError(null);
                    }}
                    placeholder="ABCD"
                    className="w-full min-h-[52px] rounded-xl border border-white/12 bg-[#0B0D14] px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.45em] text-amber-300 placeholder:tracking-[0.35em] placeholder:text-slate-600 transition-colors focus:border-amber-400 focus:outline-none"
                  />
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                data-start="true"
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoading ? (
                  <span>جاري الاتصال بالغرفة...</span>
                ) : mode === 'create' ? (
                  <>
                    <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>إنشاء غرفة جديدة</span>
                  </>
                ) : (
                  <>
                    <span>دخول الغرفة</span>
                    <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          </div>
        </section>

        {/* How to play cards — below form on mobile, beneath intro on desktop */}
        <section aria-label="الألعاب المتوفرة" className="lg:col-span-7 lg:row-start-2">
          <ol className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <li className="rounded-2xl border border-white/8 bg-[#121623] p-4 space-y-1.5">
              <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                01
              </span>
              <h2 className="font-display text-base font-bold text-[#F5F2EB]">
                كذبتين وحقيقة
              </h2>
              <p className="text-sm leading-relaxed text-slate-400">
                يكتب الراوي قصتين كاذبتين وحقيقة واحدة، والجميع يخمّن الصادقة قبل انتهاء الوقت.
              </p>
            </li>
            <li className="rounded-2xl border border-white/8 bg-[#121623] p-4 space-y-1.5">
              <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                02
              </span>
              <h2 className="font-display text-base font-bold text-[#F5F2EB]">
                سؤال الإمبوستر
              </h2>
              <p className="text-sm leading-relaxed text-slate-400">
                سؤال سري مختلف للاعب واحد — ناقشوا الإجابات واكشفوا الإمبوستر بينكم!
              </p>
            </li>
            <li className="rounded-2xl border border-white/8 bg-[#121623] p-4 space-y-1.5">
              <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                03
              </span>
              <h2 className="font-display text-base font-bold text-[#F5F2EB]">
                معركة البطاقات DZ
              </h2>
              <p className="text-sm leading-relaxed text-slate-400">
                كوّن تشكيلتك من بطاقات الميمز الجزائرية والأسلحة بـ 5000 دج وتحدَّ أصدقاءك 1v1 أو 2v2!
              </p>
            </li>
            <li className="rounded-2xl border border-white/8 bg-[#121623] p-4 space-y-1.5">
              <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                04
              </span>
              <h2 className="font-display text-base font-bold text-[#F5F2EB]">
                سين جيم DZ
              </h2>
              <p className="text-sm leading-relaxed text-slate-400">
                لوحة أسئلة جزائرية وعالمية من ١٨ فئة مع ٣ وسائل مساعدة (×2، الحفرة، اتصال بصديق)!
              </p>
            </li>
            <li className="rounded-2xl border border-emerald-500/25 bg-[#0D1E1A] p-4 space-y-1.5 sm:col-span-2">
              <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                05
              </span>
              <h2 className="font-display text-base font-bold text-[#F5F2EB]">
                طاولة الكذابين 🃏
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                لعبة الخرطي والكذب بأوراق اللعب (2 إلى 4 لاعبين): ارمِ أوراقك مقلوبة، احمِ أرواحك، واضغط «راك تخرط! 🚨» في الوقت المناسب!
              </p>
            </li>
          </ol>
        </section>
      </div>
    </main>
  );
}
