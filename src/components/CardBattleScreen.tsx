import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Check, CloudSnow, Lock, MapPin, Sun, Swords, Trophy } from 'lucide-react';
import { CARD_BY_ID, MAP_BY_ID, WEAPON_BY_ID } from '../game/cardBattleData';
import {
  CARD_BATTLE_TOTAL_ROUNDS,
  calculateCardCombatPower,
  normalizeLoadout,
  type CardPowerBreakdown,
} from '../game/cardBattleRules';
import type { RoomData } from '../game/types';
import { FifaCard, FifaCardBack } from './FifaCard';

interface CardBattleScreenProps {
  room: RoomData;
  myPlayerId: string;
  serverTimeOffset: number;
  isBusy: boolean;
  error: string | null;
  onLockPick: (cardId: string) => Promise<void>;
  onAdvanceRound: () => Promise<void>;
}

export function CardBattleScreen({
  room,
  myPlayerId,
  serverTimeOffset,
  isBusy,
  error,
  onLockPick,
  onAdvanceRound,
}: CardBattleScreenProps) {
  const cb = room.cardBattle;
  const round = cb?.round;

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [autoNextSeconds, setAutoNextSeconds] = useState<number>(6);
  const autoAdvanceFiredRef = useRef(false);

  // Reset local selection when round changes
  useEffect(() => {
    setSelectedCardId(null);
    autoAdvanceFiredRef.current = false;
  }, [round?.roundNumber, round?.stage]);

  // 6-second auto-advance countdown during clash reveal
  useEffect(() => {
    if (!round || round.stage !== 'clash' || !round.clashEndsAt) return;
    autoAdvanceFiredRef.current = false;

    const interval = window.setInterval(() => {
      const remaining = Math.max(0, round.clashEndsAt! - (Date.now() + serverTimeOffset));
      setAutoNextSeconds(Math.ceil(remaining / 1000));
      if (remaining <= 0 && !autoAdvanceFiredRef.current) {
        autoAdvanceFiredRef.current = true;
        onAdvanceRound().catch(() => {});
      }
    }, 200);

    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round?.stage, round?.clashEndsAt, round?.roundNumber, serverTimeOffset]);

  const breakdowns = useMemo<Record<string, CardPowerBreakdown>>(() => {
    if (!cb || !round || round.stage !== 'clash' || !cb.mapId || !cb.season) {
      return {};
    }
    const result: Record<string, CardPowerBreakdown> = {};
    for (const fighterId of cb.fighterIds) {
      const pickedCardId = round.picks?.[fighterId];
      const loadout = cb.loadouts?.[fighterId];
      if (!pickedCardId || !loadout) continue;
      result[fighterId] = calculateCardCombatPower(
        pickedCardId,
        loadout.cardIds ?? [],
        loadout.equippedWeapons?.[pickedCardId],
        cb.mapId,
        cb.season
      );
    }
    return result;
  }, [cb, round]);

  const teamTotals = useMemo(() => {
    if (!cb || cb.subMode !== '2v2') return null;
    let red = 0;
    let blue = 0;
    for (const id of cb.fighterIds) {
      const p = breakdowns[id]?.finalPower ?? 0;
      if (cb.teams?.[id] === 'red') red += p;
      if (cb.teams?.[id] === 'blue') blue += p;
    }
    return { red, blue };
  }, [breakdowns, cb]);

  if (!cb || !round || !cb.mapId || !cb.season) return null;

  const activeMap = MAP_BY_ID[cb.mapId];
  const isWinter = cb.season === 'الشتاء';
  const isHost = room.hostId === myPlayerId;
  const isFighter = cb.fighterIds.includes(myPlayerId);
  const myLoadout = cb.loadouts?.[myPlayerId] ? normalizeLoadout(cb.loadouts[myPlayerId]) : null;
  const picks = round.picks ?? {};
  const myLockedCardId = picks[myPlayerId];
  const usedSet = new Set(myLoadout?.usedCardIds ?? []);
  const isFinalBattleRound = round.roundNumber >= CARD_BATTLE_TOTAL_ROUNDS;

  const handleLock = async () => {
    if (!selectedCardId) return;
    await onLockPick(selectedCardId);
  };

  return (
    <div className="space-y-6">
      {/* Arena Status Header: Round X/6 + Map + Season + Live Scoreboard */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold text-amber-400">
              <span>
                الجولة <span className="tabular-nums">{round.roundNumber}</span> من{' '}
                <span className="tabular-nums">{CARD_BATTLE_TOTAL_ROUNDS}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-slate-200">
                <MapPin className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                {activeMap?.emoji} {activeMap?.name} ({activeMap?.wilaya})
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 ${
                  isWinter ? 'text-sky-300' : 'text-orange-300'
                }`}
              >
                {isWinter ? (
                  <CloudSnow className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                فصل {cb.season}
              </span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#F5F2EB] sm:text-3xl">
              {round.stage === 'picking'
                ? myLockedCardId
                  ? 'تم تثبيت بطاقتك! بانتظار البقية...'
                  : 'اختر بطاقتك السرية لهذه الجولة'
                : cb.subMode === '1v1'
                  ? round.winnerPlayerId
                    ? `فاز ${room.players[round.winnerPlayerId]?.name ?? 'اللاعب'} بالجولة (+1 نقطة)!`
                    : 'تعادل في هذه الجولة! (0 نقاط)'
                  : round.winnerTeam === 'red'
                    ? 'فاز الفريق الأحمر بهذه الجولة (+1 نقطة)!'
                    : round.winnerTeam === 'blue'
                      ? 'فاز الفريق الأزرق بهذه الجولة (+1 نقطة)!'
                      : 'تعادل بين الفريقين في هذه الجولة!'}
            </h1>
          </div>

          {/* Match Score Strip */}
          {cb.subMode === '1v1' ? (
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0B0D14] px-4 py-2.5 shrink-0">
              {cb.fighterIds.map((fid, idx) => (
                <div key={fid} className="flex items-center gap-3">
                  {idx > 0 && <span className="font-mono text-xs text-slate-500">VS</span>}
                  <div className="text-center">
                    <div className="text-xs font-semibold text-slate-400 max-w-[90px] truncate">
                      {room.players[fid]?.name}
                    </div>
                    <div className="font-mono text-xl font-black text-amber-300 tabular-nums">
                      {room.players[fid]?.score ?? 0}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[#0B0D14] px-5 py-2.5 shrink-0">
              <div className="text-center">
                <div className="text-xs font-bold text-rose-400">الفريق الأحمر</div>
                <div className="font-mono text-2xl font-black text-rose-300 tabular-nums">
                  {cb.teamScores?.red ?? 0}
                </div>
              </div>
              <span className="font-mono text-xs text-slate-500">VS</span>
              <div className="text-center">
                <div className="text-xs font-bold text-sky-400">الفريق الأزرق</div>
                <div className="font-mono text-2xl font-black text-sky-300 tabular-nums">
                  {cb.teamScores?.blue ?? 0}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {/* STAGE 1: BLIND PICKING */}
      {round.stage === 'picking' && (
        <div className="space-y-6">
          {/* Face-Down Arena Slots (Never reveal opponent's chosen card!) */}
          <section
            aria-label="حالة اختيار اللاعبين"
            className={`grid grid-cols-2 gap-4 ${
              cb.subMode === '2v2' ? 'lg:grid-cols-4' : 'sm:max-w-2xl sm:mx-auto'
            }`}
          >
            {cb.fighterIds.map((fid) => {
              const fighter = room.players[fid];
              const isLocked = Boolean(picks[fid]);
              const team = cb.teams?.[fid];
              const teamLabel =
                team === 'red' ? 'الفريق الأحمر' : team === 'blue' ? 'الفريق الأزرق' : undefined;

              // Show own chosen card face-up ONLY to self; everyone else stays face-down!
              if (fid === myPlayerId && myLockedCardId && CARD_BY_ID[myLockedCardId]) {
                const weaponId = myLoadout?.equippedWeapons?.[myLockedCardId];
                return (
                  <div key={fid} className="space-y-2">
                    <FifaCard
                      card={CARD_BY_ID[myLockedCardId]}
                      equippedWeapon={weaponId ? WEAPON_BY_ID[weaponId] : null}
                      showPrice={false}
                      badgeText="بطاقتك المثبتة ✓"
                    />
                  </div>
                );
              }

              return (
                <FifaCardBack
                  key={fid}
                  playerName={fighter?.name ?? 'لاعب'}
                  locked={isLocked}
                  teamLabel={teamLabel}
                  teamColor={team}
                />
              );
            })}
          </section>

          {/* Player's Own Hand (Select 1 unused card + Lock In) */}
          {isFighter && myLoadout && !myLockedCardId && (
            <section className="rounded-3xl border border-white/10 bg-[#121623] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#F5F2EB]">
                    بطاقاتك المتاحة
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400">
                    اختر بطاقة واحدة غير مستخدمة ثم اضغط «تثبيت البطاقة» (لن يراها خصمك حتى يختار الجميع).
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="lock-card-btn"
                  disabled={!selectedCardId || isBusy}
                  onClick={handleLock}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-2.5 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isBusy ? 'جاري التثبيت...' : 'تثبيت البطاقة'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
                {myLoadout.cardIds.map((cid) => {
                  const card = CARD_BY_ID[cid];
                  if (!card) return null;
                  const used = usedSet.has(cid);
                  const weaponId = myLoadout.equippedWeapons?.[cid];
                  const isSelected = selectedCardId === cid;

                  return (
                    <button
                      key={cid}
                      type="button"
                      disabled={used}
                      data-testid={`hand-card-${cid}`}
                      onClick={() => setSelectedCardId(cid)}
                      className={`block w-full text-right transition-transform ${
                        used
                          ? 'cursor-not-allowed'
                          : 'hover:-translate-y-1 active:scale-[0.98]'
                      }`}
                    >
                      <FifaCard
                        card={card}
                        equippedWeapon={weaponId ? WEAPON_BY_ID[weaponId] : null}
                        showPrice={false}
                        selected={isSelected}
                        dimmed={used}
                        compact
                        badgeText={used ? 'استُخدمت' : isSelected ? 'محددة ✓' : undefined}
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* STAGE 2: SIMULTANEOUS REVEAL & COMBAT BREAKDOWN */}
      {round.stage === 'clash' && (
        <div className="space-y-6">
          {/* 2v2 Team Total Clash Summary */}
          {cb.subMode === '2v2' && teamTotals && (
            <div className="grid grid-cols-2 gap-4 rounded-2xl border border-white/10 bg-[#121623] p-4 text-center">
              <div
                className={`rounded-xl border p-3 ${
                  round.winnerTeam === 'red'
                    ? 'border-rose-400/60 bg-rose-500/15'
                    : 'border-white/8 bg-[#0B0D14]'
                }`}
              >
                <p className="text-xs font-bold text-rose-400">مجموع قوة الفريق الأحمر</p>
                <p className="font-mono text-3xl font-black text-rose-200 tabular-nums">
                  {teamTotals.red}
                </p>
              </div>
              <div
                className={`rounded-xl border p-3 ${
                  round.winnerTeam === 'blue'
                    ? 'border-sky-400/60 bg-sky-500/15'
                    : 'border-white/8 bg-[#0B0D14]'
                }`}
              >
                <p className="text-xs font-bold text-sky-400">مجموع قوة الفريق الأزرق</p>
                <p className="font-mono text-3xl font-black text-sky-200 tabular-nums">
                  {teamTotals.blue}
                </p>
              </div>
            </div>
          )}

          {/* Flipped Cards + Step-by-step Combat Math */}
          <section
            aria-label="نتيجة المواجهة"
            data-testid="clash-reveal-grid"
            className={`grid grid-cols-1 gap-5 ${
              cb.subMode === '2v2' ? 'md:grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-2 max-w-4xl mx-auto'
            }`}
          >
            {cb.fighterIds.map((fid, idx) => {
              const bd = breakdowns[fid];
              const fighter = room.players[fid];
              if (!bd) return null;

              const team = cb.teams?.[fid];
              const isWinner =
                cb.subMode === '1v1'
                  ? round.winnerPlayerId === fid
                  : round.winnerTeam === team;

              return (
                <motion.article
                  key={fid}
                  initial={{ rotateY: 90, opacity: 0 }}
                  animate={{ rotateY: 0, opacity: 1 }}
                  transition={{ duration: 0.36, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className={`rounded-3xl border p-4 space-y-4 ${
                    isWinner
                      ? 'border-amber-400/55 bg-amber-400/10'
                      : 'border-white/10 bg-[#121623]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display text-base font-extrabold text-[#F5F2EB] truncate">
                        {fighter?.name}
                        {fid === myPlayerId && (
                          <span className="mr-1 text-xs text-amber-400">(أنت)</span>
                        )}
                      </p>
                      {team && (
                        <p
                          className={`text-xs font-bold ${
                            team === 'red' ? 'text-rose-400' : 'text-sky-400'
                          }`}
                        >
                          {team === 'red' ? 'الفريق الأحمر' : 'الفريق الأزرق'}
                        </p>
                      )}
                    </div>
                    {isWinner && (
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 shrink-0">
                        <Trophy className="w-4 h-4" aria-hidden="true" />
                        فائز
                      </span>
                    )}
                  </div>

                  <FifaCard
                    card={bd.card}
                    equippedWeapon={bd.equippedWeapon}
                    showPrice={false}
                    compact
                  />

                  {/* Step-by-Step Power Breakdown */}
                  <div className="rounded-2xl border border-white/8 bg-[#0B0D14] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-300">
                      <span>التقييم الأساسي (OVR)</span>
                      <span className="font-mono font-bold tabular-nums">{bd.base}</span>
                    </div>

                    {bd.weaponBonus > 0 && bd.equippedWeapon && (
                      <div className="flex items-center justify-between text-emerald-300">
                        <span>
                          {bd.equippedWeapon.emoji} {bd.equippedWeapon.name}
                        </span>
                        <span className="font-mono font-bold tabular-nums">+{bd.weaponBonus}</span>
                      </div>
                    )}

                    {bd.synergyLabel && (
                      <div className="flex items-center justify-between text-emerald-300">
                        <span>{bd.synergyLabel}</span>
                        <span className="font-mono font-bold tabular-nums">+{bd.synergyBonus}</span>
                      </div>
                    )}

                    {bd.mapLabel && (
                      <div className="flex items-center justify-between text-amber-300">
                        <span>{bd.mapLabel}</span>
                        <span className="font-mono font-bold tabular-nums">+{bd.mapBonus}</span>
                      </div>
                    )}

                    {bd.weatherLabel && (
                      <div className="flex items-center justify-between text-rose-300">
                        <span>{bd.weatherLabel}</span>
                        <span className="font-mono font-bold tabular-nums">-{bd.weatherPenalty}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between border-t border-white/10 pt-2 text-sm font-extrabold text-[#F5F2EB]">
                      <span className="inline-flex items-center gap-1">
                        <Swords className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                        القوة النهائية
                      </span>
                      <span
                        data-testid={`final-power-${fid}`}
                        className="font-mono text-lg font-black text-amber-300 tabular-nums"
                      >
                        {bd.finalPower}
                      </span>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </section>

          {/* Next Round / Auto-Advance Footer */}
          <section className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#121623] px-6 py-4 sm:flex-row">
            <p className="inline-flex items-center gap-2 text-sm text-slate-300">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">
                {isFinalBattleRound
                  ? `عرض منصة التتويج تلقائياً خلال ${Math.max(1, autoNextSeconds)} ث...`
                  : `الانتقال للجولة التالية تلقائياً خلال ${Math.max(1, autoNextSeconds)} ث...`}
              </span>
            </p>

            {isHost && (
              <button
                type="button"
                data-testid="clash-next-btn"
                disabled={isBusy}
                onClick={onAdvanceRound}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-2.5 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
              >
                <span>{isFinalBattleRound ? 'عرض الفائز النهائي' : 'الجولة التالية'}</span>
                <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
