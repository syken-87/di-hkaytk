import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CloudSnow, Compass, Sun } from 'lucide-react';
import { MAPS, MAP_BY_ID } from '../game/cardBattleData';
import type { CardSeason, RoomData } from '../game/types';

interface CardRouletteScreenProps {
  room: RoomData;
  serverTimeOffset: number;
  onRouletteComplete: () => Promise<void>;
}

export function CardRouletteScreen({
  room,
  serverTimeOffset,
  onRouletteComplete,
}: CardRouletteScreenProps) {
  const cb = room.cardBattle;
  const targetMap = cb?.mapId ? MAP_BY_ID[cb.mapId] : MAPS[0];
  const targetSeason: CardSeason = cb?.season ?? 'الصيف';
  const rouletteEndsAt = cb?.rouletteEndsAt ?? 0;

  const [isSpinning, setIsSpinning] = useState(true);
  const [spinIndex, setSpinIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(5);
  const finishedRef = useRef(false);

  useEffect(() => {
    finishedRef.current = false;
    setIsSpinning(true);

    const spinTimer = window.setInterval(() => {
      setSpinIndex((prev) => (prev + 1) % MAPS.length);
    }, 110);

    const checkTimer = window.setInterval(() => {
      const now = Date.now() + serverTimeOffset;
      const remaining = Math.max(0, rouletteEndsAt - now);
      setSecondsLeft(Math.ceil(remaining / 1000));

      // Lock onto the real map/season during the final ~2.8 seconds for dramatic reveal
      if (remaining <= 2800) {
        setIsSpinning(false);
        window.clearInterval(spinTimer);
      }

      if (remaining <= 0 && !finishedRef.current) {
        finishedRef.current = true;
        onRouletteComplete().catch(() => {});
      }
    }, 150);

    return () => {
      window.clearInterval(spinTimer);
      window.clearInterval(checkTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rouletteEndsAt, serverTimeOffset]);

  const displayedMap = isSpinning ? MAPS[spinIndex] : targetMap;
  const displayedSeason: CardSeason = isSpinning
    ? spinIndex % 2 === 0
      ? 'الشتاء'
      : 'الصيف'
    : targetSeason;
  const isWinter = displayedSeason === 'الشتاء';

  return (
    <section className="mx-auto max-w-3xl rounded-3xl border border-amber-400/30 bg-[#121623] p-6 sm:p-10 text-center space-y-8">
      <div className="space-y-2">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-amber-400">
          <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>المرحلة ٢ · سحب الماب والفصل</span>
        </p>
        <h1 className="font-display text-3xl font-black text-[#F5F2EB] sm:text-4xl">
          {isSpinning ? 'جاري اختيار ميدان المعركة...' : 'تحدد ميدان المعركة!'}
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {/* Map Reveal Card */}
        <motion.div
          key={isSpinning ? 'spin-map' : `locked-${targetMap.id}`}
          initial={isSpinning ? false : { scale: 0.92, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          data-testid="roulette-map-reveal"
          className={`rounded-2xl border p-6 space-y-3 ${
            isSpinning
              ? 'border-white/10 bg-[#0B0D14]'
              : 'border-amber-400/50 bg-amber-400/12 shadow-xl shadow-amber-500/10'
          }`}
        >
          <span className="text-xs font-bold text-slate-400">الماب المختار</span>
          <div className="text-5xl" aria-hidden="true">
            {displayedMap.emoji}
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#F5F2EB]">
            {displayedMap.name}
          </h2>
          <p className="text-sm font-semibold text-amber-300">
            الولاية: {displayedMap.wilaya} (+10% لأبطال الولاية)
          </p>
        </motion.div>

        {/* Season Reveal Card */}
        <motion.div
          key={isSpinning ? 'spin-season' : `locked-${targetSeason}`}
          initial={isSpinning ? false : { scale: 0.92, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          data-testid="roulette-season-reveal"
          className={`rounded-2xl border p-6 space-y-3 ${
            isSpinning
              ? 'border-white/10 bg-[#0B0D14]'
              : isWinter
                ? 'border-sky-400/50 bg-sky-500/12'
                : 'border-orange-400/50 bg-orange-500/12'
          }`}
        >
          <span className="text-xs font-bold text-slate-400">فصل المعركة</span>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-black/25">
            {isWinter ? (
              <CloudSnow className="w-9 h-9 text-sky-300" aria-hidden="true" />
            ) : (
              <Sun className="w-9 h-9 text-amber-300" aria-hidden="true" />
            )}
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#F5F2EB]">
            فصل {displayedSeason} {isWinter ? '❄️' : '☀️'}
          </h2>
          <p className={`text-sm font-semibold ${isWinter ? 'text-sky-200' : 'text-amber-200'}`}>
            {isWinter
              ? 'عقوبة -7% لكل بطاقة تحمل برداً أقل من 60'
              : 'عقوبة -7% لكل بطاقة تحمل سخانة أقل من 60'}
          </p>
        </motion.div>
      </div>

      <p className="font-mono text-sm font-semibold text-slate-400 tabular-nums">
        تبدأ الجولة ١ خلال {Math.max(1, secondsLeft)} ثوانٍ...
      </p>
    </section>
  );
}
