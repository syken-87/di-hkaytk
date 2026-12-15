import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Shuffle,
  Swords,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  CARD_BY_ID,
  MEME_CARDS,
  UNIQUE_WILAYAS,
  WEAPONS,
  WEAPON_BY_ID,
} from '../game/cardBattleData';
import {
  CARD_BATTLE_SQUAD_SIZE,
  autoFillLoadout,
  buyCardInLoadout,
  canBuyCard,
  canEquipWeaponOnCard,
  equipWeaponInLoadout,
  normalizeLoadout,
  removeCardFromLoadout,
  unequipWeaponInLoadout,
} from '../game/cardBattleRules';
import { formatCountdown } from '../game/rules';
import type { PlayerCardLoadout, RoomData } from '../game/types';
import { playTickSound, playVoteSound } from '../utils/sound';
import { FifaCard } from './FifaCard';

interface CardShopScreenProps {
  room: RoomData;
  myPlayerId: string;
  serverTimeOffset: number;
  isBusy: boolean;
  error: string | null;
  onSyncLoadout: (loadout: PlayerCardLoadout) => Promise<void>;
  onShopTimerExpired: () => Promise<void>;
}

export function CardShopScreen({
  room,
  myPlayerId,
  serverTimeOffset,
  isBusy,
  error,
  onSyncLoadout,
  onShopTimerExpired,
}: CardShopScreenProps) {
  const cb = room.cardBattle;
  const isFighter = Boolean(cb?.fighterIds?.includes(myPlayerId));
  const remoteLoadout = useMemo(
    () => normalizeLoadout(cb?.loadouts?.[myPlayerId]),
    [cb?.loadouts, myPlayerId]
  );

  const [localLoadout, setLocalLoadout] = useState<PlayerCardLoadout>(() => remoteLoadout);
  const [activeTab, setActiveTab] = useState<'cards' | 'weapons'>('cards');
  const [wilayaFilter, setWilayaFilter] = useState<string>('الكل');
  const [selectedCardForWeapon, setSelectedCardForWeapon] = useState<string | null>(null);
  const [shopNotice, setShopNotice] = useState<string | null>(null);

  const durationMs = (cb?.shopDurationSeconds ?? 120) * 1000;
  const shopEndsAt = cb?.shopEndsAt ?? 0;

  const computeRemaining = () => {
    if (!shopEndsAt) return durationMs;
    return Math.max(0, shopEndsAt - (Date.now() + serverTimeOffset));
  };

  const [remainingMs, setRemainingMs] = useState<number>(computeRemaining);
  const expiredTriggeredRef = useRef(false);
  const lastTickSecondRef = useRef<number | null>(null);

  // Sync from remote if local is empty and remote already has saved cards (e.g. reload)
  useEffect(() => {
    setLocalLoadout((prev) => {
      const normalizedPrev = normalizeLoadout(prev);
      if (normalizedPrev.cardIds.length === 0 && remoteLoadout.cardIds.length > 0) {
        return remoteLoadout;
      }
      return normalizedPrev;
    });
  }, [remoteLoadout]);

  useEffect(() => {
    expiredTriggeredRef.current = false;
    lastTickSecondRef.current = null;
    setRemainingMs(computeRemaining());

    const interval = window.setInterval(() => {
      const next = computeRemaining();
      setRemainingMs(next);

      const secs = Math.ceil(next / 1000);
      if (secs > 0 && secs <= 5 && lastTickSecondRef.current !== secs) {
        lastTickSecondRef.current = secs;
        playTickSound();
      }

      if (next <= 0 && !expiredTriggeredRef.current) {
        expiredTriggeredRef.current = true;
        onShopTimerExpired().catch(() => {});
      }
    }, 250);

    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shopEndsAt, serverTimeOffset]);

  const wilayaCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const id of localLoadout.cardIds ?? []) {
      const c = CARD_BY_ID[id];
      if (c) counts[c.wilaya] = (counts[c.wilaya] ?? 0) + 1;
    }
    return counts;
  }, [localLoadout.cardIds]);

  const activeSynergies = useMemo(
    () => Object.entries(wilayaCounts).filter(([, count]) => count >= 2),
    [wilayaCounts]
  );

  if (!cb) return null;

  const readyFightersCount = cb.fighterIds.filter((id) => cb.loadouts?.[id]?.ready).length;
  const squadComplete = (localLoadout.cardIds?.length ?? 0) === CARD_BATTLE_SQUAD_SIZE;
  const isUrgent = remainingMs <= 10_000;
  const progressRatio = Math.max(0, Math.min(1, durationMs > 0 ? remainingMs / durationMs : 0));

  const pushDraft = (next: PlayerCardLoadout) => {
    setLocalLoadout(next);
    setShopNotice(null);
    onSyncLoadout(next).catch(() => {});
  };

  const handleBuyCard = (cardId: string) => {
    if (localLoadout.ready) return;
    const result = buyCardInLoadout(localLoadout, cardId);
    if (!result.ok) {
      setShopNotice(result.reason ?? 'لا يمكن شراء هذه البطاقة.');
      return;
    }
    playVoteSound();
    pushDraft(result.next);
  };

  const handleRemoveCard = (cardId: string) => {
    if (localLoadout.ready) return;
    const next = removeCardFromLoadout(localLoadout, cardId);
    if (selectedCardForWeapon === cardId) setSelectedCardForWeapon(null);
    pushDraft(next);
  };

  const handleAutoFill = () => {
    if (localLoadout.ready) return;
    const filled = autoFillLoadout(localLoadout);
    playVoteSound();
    pushDraft(filled);
  };

  const handleEquipWeapon = (weaponId: string) => {
    if (localLoadout.ready) return;
    const targetCardId =
      selectedCardForWeapon && localLoadout.cardIds.includes(selectedCardForWeapon)
        ? selectedCardForWeapon
        : localLoadout.cardIds.find((id) => !localLoadout.equippedWeapons?.[id]) ??
          localLoadout.cardIds[0];

    if (!targetCardId) {
      setShopNotice('اشترِ بطاقة واحدة على الأقل أولاً لتجهيز السلاح عليها.');
      return;
    }

    const result = equipWeaponInLoadout(localLoadout, targetCardId, weaponId);
    if (!result.ok) {
      setShopNotice(result.reason ?? 'تعذر تجهيز السلاح.');
      return;
    }
    playVoteSound();
    setSelectedCardForWeapon(targetCardId);
    pushDraft(result.next);
  };

  const handleUnequipWeapon = (cardId: string) => {
    if (localLoadout.ready) return;
    pushDraft(unequipWeaponInLoadout(localLoadout, cardId));
  };

  const handleToggleReady = () => {
    if (!squadComplete) {
      setShopNotice('يجب اختيار 6 بطاقات كاملة قبل التأكيد.');
      return;
    }
    const next: PlayerCardLoadout = { ...localLoadout, ready: !localLoadout.ready };
    playVoteSound();
    setLocalLoadout(next);
    setShopNotice(null);
    onSyncLoadout(next).catch(() => {});
  };

  const filteredCards =
    wilayaFilter === 'الكل'
      ? MEME_CARDS
      : MEME_CARDS.filter((c) => c.wilaya === wilayaFilter);

  if (!isFighter) {
    return (
      <section className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#121623] p-8 text-center space-y-4">
        <p className="text-sm font-semibold text-amber-400">الميركاتو جاري الآن</p>
        <h1 className="font-display text-2xl font-extrabold text-[#F5F2EB]">
          اللاعبون يجهزون تشكيلاتهم للمعركة
        </h1>
        <p className="text-sm text-slate-400 tabular-nums">
          جاهز {readyFightersCount} من {cb.fighterIds.length} · الوقت المتبقي:{' '}
          <span dir="ltr" className="font-mono font-bold text-amber-300">
            {formatCountdown(remainingMs)}
          </span>
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Mercato HUD Bar */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-amber-400">
              المرحلة ١ · الميركاتو وتجهيز التشكيلة ({cb.subMode})
            </p>
            <h1 className="font-display text-2xl font-extrabold text-[#F5F2EB] sm:text-3xl">
              اختر 6 بطاقات وجهّز أسلحتك للمعركة
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Budget */}
            <div
              data-testid="shop-budget"
              className="flex items-center gap-2 rounded-2xl border border-amber-400/30 bg-[#0B0D14] px-4 py-2.5"
            >
              <Coins className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-[11px] text-slate-400 leading-none">الميزانية</div>
                <div className="font-mono text-lg font-extrabold text-amber-300 tabular-nums">
                  {localLoadout.budget} دج
                </div>
              </div>
            </div>

            {/* Timer */}
            <div
              data-testid="shop-timer"
              className={`flex items-center gap-2 rounded-2xl border px-4 py-2.5 ${
                isUrgent
                  ? 'border-rose-500/45 bg-rose-500/12 text-rose-300'
                  : 'border-white/10 bg-[#0B0D14] text-amber-300'
              }`}
            >
              <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span dir="ltr" className="font-mono text-xl font-bold tabular-nums">
                {formatCountdown(remainingMs)}
              </span>
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
          <div
            className={`h-full origin-right transition-transform duration-200 ${
              isUrgent ? 'bg-rose-500' : 'bg-amber-400'
            }`}
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>

        {/* Squad Actions Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-slate-300">
            <span data-testid="shop-squad-count" className="font-bold text-[#F5F2EB] tabular-nums">
              تشكيلتك: {localLoadout.cardIds.length} / {CARD_BATTLE_SQUAD_SIZE}
            </span>
            <span className="text-slate-500">·</span>
            <span className="tabular-nums text-slate-400">
              الجاهزون: {readyFightersCount} / {cb.fighterIds.length}
            </span>
            {activeSynergies.length > 0 && (
              <>
                <span className="text-slate-500">·</span>
                <span className="font-semibold text-emerald-300">
                  تآزر نشط: {activeSynergies.map(([w]) => w).join('، ')} (+10%)
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!squadComplete && !localLoadout.ready && (
              <button
                type="button"
                data-testid="shop-autofill-btn"
                onClick={handleAutoFill}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#171C2C] px-4 py-2 text-sm font-bold text-slate-200 transition-colors hover:border-amber-400/45 hover:text-amber-300 whitespace-nowrap"
              >
                <Shuffle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>تشكيلة عشوائية</span>
              </button>
            )}

            <button
              type="button"
              data-testid="shop-ready-btn"
              disabled={!squadComplete || isBusy}
              onClick={handleToggleReady}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 font-display text-sm sm:text-base font-extrabold transition-transform active:scale-[0.98] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 ${
                localLoadout.ready
                  ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-amber-400 text-[#0B0D14] hover:bg-amber-300'
              }`}
            >
              {localLoadout.ready ? (
                <>
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>أنت جاهز للقتال ✅ (إلغاء)</span>
                </>
              ) : (
                <>
                  <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>جاهز للقتال ✅</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {(shopNotice || error) && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
        >
          {shopNotice || error}
        </div>
      )}

      {/* Selected 6-Slot Squad Strip */}
      <section
        aria-label="تشكيلتك الحالية"
        className="rounded-3xl border border-white/10 bg-[#121623] p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#F5F2EB]">
            تشكيلتك (6 بطاقات)
          </h2>
          <p className="text-xs text-slate-400">
            {activeTab === 'weapons'
              ? 'اضغط على أي بطاقة أدناه لتحديدها ثم اختر سلاحاً لتجهيزه عليها.'
              : 'بطاقتان أو أكثر من نفس الولاية تمنح تآزر +10% في المعركة!'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: CARD_BATTLE_SQUAD_SIZE }).map((_, slotIdx) => {
            const cardId = localLoadout.cardIds[slotIdx];
            const card = cardId ? CARD_BY_ID[cardId] : null;
            if (!card) {
              return (
                <div
                  key={`empty-${slotIdx}`}
                  className="flex min-h-[168px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-[#0B0D14]/60 p-3 text-center"
                >
                  <span className="font-mono text-xs font-bold text-slate-600 tabular-nums">
                    #{slotIdx + 1}
                  </span>
                  <span className="mt-1 text-xs text-slate-500">خانة فارغة</span>
                </div>
              );
            }

            const weaponId = localLoadout.equippedWeapons?.[card.id];
            const weapon = weaponId ? WEAPON_BY_ID[weaponId] : null;
            const isSelected = selectedCardForWeapon === card.id;

            return (
              <div key={card.id} className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCardForWeapon(card.id);
                    setActiveTab('weapons');
                  }}
                  className="block w-full text-right"
                  aria-label={`تحديد ${card.name} لتجهيز سلاح`}
                >
                  <FifaCard
                    card={card}
                    equippedWeapon={weapon}
                    showPrice={false}
                    selected={isSelected}
                    compact
                  />
                </button>
                {!localLoadout.ready && (
                  <div className="flex items-center justify-center gap-1.5">
                    {weapon && (
                      <button
                        type="button"
                        onClick={() => handleUnequipWeapon(card.id)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-[#0B0D14] px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-amber-400/40 hover:text-amber-300"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                        نزع السلاح
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveCard(card.id)}
                      aria-label={`بيع ${card.name}`}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-[#0B0D14] px-2 py-1 text-[11px] font-semibold text-rose-300 hover:border-rose-400/45"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      إزالة
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Shop Tabs: Characters vs Weapons */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="أقسام الميركاتو"
            className="inline-flex rounded-2xl border border-white/8 bg-[#0B0D14] p-1 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cards'}
              onClick={() => setActiveTab('cards')}
              className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-bold transition-colors whitespace-nowrap ${
                activeTab === 'cards'
                  ? 'bg-amber-400 text-[#0B0D14]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              بطاقات الشخصيات ({MEME_CARDS.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'weapons'}
              onClick={() => setActiveTab('weapons')}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition-colors whitespace-nowrap ${
                activeTab === 'weapons'
                  ? 'bg-amber-400 text-[#0B0D14]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wrench className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>الأسلحة ({WEAPONS.length})</span>
            </button>
          </div>

          {activeTab === 'cards' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {['الكل', ...UNIQUE_WILAYAS].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWilayaFilter(w)}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                    wilayaFilter === w
                      ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                      : 'bg-[#0B0D14] text-slate-400 border border-white/8 hover:text-white'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          )}
        </div>

        {activeTab === 'cards' ? (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filteredCards.map((card) => {
              const owned = localLoadout.cardIds.includes(card.id);
              const buyCheck = canBuyCard(localLoadout, card.id);
              const disabled = localLoadout.ready || owned || !buyCheck.ok;

              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={disabled}
                  data-testid={`shop-card-${card.id}`}
                  onClick={() => handleBuyCard(card.id)}
                  className={`block w-full text-right transition-transform ${
                    disabled ? 'cursor-not-allowed' : 'hover:-translate-y-0.5 active:scale-[0.98]'
                  }`}
                >
                  <FifaCard
                    card={card}
                    showPrice
                    dimmed={owned || !buyCheck.ok}
                    badgeText={owned ? 'في تشكيلتك ✓' : undefined}
                  />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/8 bg-[#0B0D14] px-4 py-3 text-sm text-slate-300">
              {selectedCardForWeapon && CARD_BY_ID[selectedCardForWeapon] ? (
                <span>
                  البطاقة المحددة للتجهيز:{' '}
                  <strong className="font-bold text-amber-300">
                    {CARD_BY_ID[selectedCardForWeapon].emoji} {CARD_BY_ID[selectedCardForWeapon].name}
                  </strong>{' '}
                  (سلاح واحد كحد أقصى لكل بطاقة)
                </span>
              ) : localLoadout.cardIds.length > 0 ? (
                <span>
                  اضغط على أي سلاح لتجهيزه تلقائياً على أول بطاقة بدون سلاح في تشكيلتك (أو اختر بطاقة من الأعلى).
                </span>
              ) : (
                <span className="text-amber-300">
                  اشترِ بطاقة واحدة على الأقل أولاً حتى تتمكن من تجهيز الأسلحة عليها.
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {WEAPONS.map((weapon) => {
                const targetId =
                  selectedCardForWeapon && localLoadout.cardIds.includes(selectedCardForWeapon)
                    ? selectedCardForWeapon
                    : localLoadout.cardIds.find((id) => !localLoadout.equippedWeapons?.[id]) ??
                      localLoadout.cardIds[0];
                const check = targetId
                  ? canEquipWeaponOnCard(localLoadout, targetId, weapon.id)
                  : { ok: false, reason: '' };
                const disabled = localLoadout.ready || !targetId || !check.ok;

                return (
                  <button
                    key={weapon.id}
                    type="button"
                    disabled={disabled}
                    data-testid={`shop-weapon-${weapon.id}`}
                    onClick={() => handleEquipWeapon(weapon.id)}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-right transition-colors ${
                      disabled
                        ? 'border-white/6 bg-[#0B0D14]/60 opacity-45 cursor-not-allowed'
                        : 'border-white/10 bg-[#0B0D14] hover:border-amber-400/50 hover:bg-[#171C2C]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-[#141827] text-2xl shrink-0"
                        aria-hidden="true"
                      >
                        {weapon.emoji}
                      </span>
                      <div className="min-w-0">
                        <p className="font-display text-base font-bold text-[#F5F2EB] truncate">
                          {weapon.name}
                        </p>
                        <p className="font-mono text-xs font-bold text-emerald-400 tabular-nums">
                          قوة إضافية +{weapon.bonus}
                        </p>
                      </div>
                    </div>

                    <span className="font-mono text-sm font-extrabold text-amber-300 tabular-nums shrink-0">
                      {weapon.price} دج
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
