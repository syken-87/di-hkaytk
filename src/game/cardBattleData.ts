export interface MemeCard {
  id: string;
  name: string;
  wilaya: string;
  power: number;
  cold: number;
  heat: number;
  price: number;
  emoji: string;
}

export interface BattleWeapon {
  id: string;
  name: string;
  bonus: number;
  price: number;
  emoji: string;
}

export interface BattleMap {
  id: string;
  name: string;
  wilaya: string;
  emoji: string;
}

export type CardTier = 'gold' | 'silver' | 'bronze';

export const MEME_CARDS: MemeCard[] = [
  // العاصمة (5 بطاقات)
  { id: 'c1', name: 'ديدين كلاش', wilaya: 'العاصمة', power: 91, cold: 72, heat: 88, price: 1100, emoji: '🎤' },
  { id: 'c2', name: 'سولكينغ', wilaya: 'العاصمة', power: 88, cold: 85, heat: 78, price: 1050, emoji: '🕺' },
  { id: 'c3', name: 'موح ميلانو', wilaya: 'العاصمة', power: 86, cold: 55, heat: 90, price: 900, emoji: '🔥' },
  { id: 'c4', name: 'جليل باليرمو', wilaya: 'العاصمة', power: 82, cold: 52, heat: 86, price: 750, emoji: '🕶️' },
  { id: 'c5', name: 'شمسو ديزاد جوكر', wilaya: 'العاصمة', power: 84, cold: 80, heat: 54, price: 800, emoji: '🃏' },

  // وهران (5 بطاقات)
  { id: 'c6', name: 'الشاب بيلو', wilaya: 'وهران', power: 92, cold: 48, heat: 94, price: 1000, emoji: '👑' },
  { id: 'c7', name: 'هواري الدوفان', wilaya: 'وهران', power: 85, cold: 55, heat: 88, price: 850, emoji: '🐬' },
  { id: 'c8', name: 'الشاب حسام', wilaya: 'وهران', power: 83, cold: 50, heat: 85, price: 750, emoji: '🎶' },
  { id: 'c9', name: 'المفتش الطاهر', wilaya: 'وهران', power: 87, cold: 78, heat: 76, price: 950, emoji: '🕵️' },
  { id: 'c10', name: 'مول الكالانتيكا', wilaya: 'وهران', power: 76, cold: 65, heat: 82, price: 500, emoji: '🥪' },

  // عنابة (2 بطاقات)
  { id: 'c11', name: 'قشيحة', wilaya: 'عنابة', power: 90, cold: 52, heat: 92, price: 950, emoji: '⚡' },
  { id: 'c12', name: 'كادير الجابوني', wilaya: 'عنابة', power: 81, cold: 58, heat: 84, price: 700, emoji: '🎸' },

  // خنشلة (2 بطاقات)
  { id: 'c13', name: 'الشاوي الحر', wilaya: 'خنشلة', power: 89, cold: 94, heat: 55, price: 950, emoji: '🏔️' },
  { id: 'c14', name: 'الحاج لخضر', wilaya: 'خنشلة', power: 80, cold: 88, heat: 52, price: 650, emoji: '👳' },

  // قسنطينة (2 بطاقات)
  { id: 'c15', name: 'عاشور العاشر', wilaya: 'قسنطينة', power: 93, cold: 84, heat: 72, price: 1150, emoji: '🏰' },
  { id: 'c16', name: 'بوبقرة', wilaya: 'قسنطينة', power: 74, cold: 82, heat: 50, price: 450, emoji: '🤠' },

  // سطيف (2 بطاقات)
  { id: 'c17', name: 'الشاب مومو', wilaya: 'سطيف', power: 82, cold: 90, heat: 48, price: 700, emoji: '❄️' },
  { id: 'c18', name: 'الشاف هشام', wilaya: 'سطيف', power: 79, cold: 85, heat: 75, price: 750, emoji: '👨‍🍳' },

  // تيزي وزو (2 بطاقات)
  { id: 'c19', name: 'قاسي تيزي وزو', wilaya: 'تيزي وزو', power: 81, cold: 92, heat: 49, price: 650, emoji: '🌲' },
  { id: 'c20', name: 'فارس الجبل', wilaya: 'تيزي وزو', power: 77, cold: 95, heat: 45, price: 550, emoji: '🦅' },

  // تمنراست (2 بطاقات)
  { id: 'c21', name: 'التارقي الأصيل', wilaya: 'تمنراست', power: 86, cold: 42, heat: 98, price: 850, emoji: '🏜️' },
  { id: 'c22', name: 'مول التاي الصحراوي', wilaya: 'تمنراست', power: 73, cold: 40, heat: 96, price: 400, emoji: '🫖' },
];

export const WEAPONS: BattleWeapon[] = [
  { id: 'w1', name: 'فرد (مسدس)', bonus: 18, price: 800, emoji: '🔫' },
  { id: 'w2', name: 'ساطور', bonus: 14, price: 600, emoji: '🔪' },
  { id: 'w3', name: 'مطرقة حديد', bonus: 11, price: 450, emoji: '🔨' },
  { id: 'w4', name: 'كرسي بلاستيك تاع القهوة', bonus: 9, price: 350, emoji: '🪑' },
  { id: 'w5', name: 'عصا الشومار', bonus: 7, price: 250, emoji: '🪵' },
  { id: 'w6', name: 'بليغة تاع الدار', bonus: 6, price: 200, emoji: '🩴' },
  { id: 'w7', name: 'سينيال / حجرة الحومة', bonus: 5, price: 150, emoji: '🪨' },
];

export const MAPS: BattleMap[] = [
  { id: 'm1', name: 'درب باب الزوار', wilaya: 'العاصمة', emoji: '🏙️' },
  { id: 'm2', name: 'خميس خنشلة', wilaya: 'خنشلة', emoji: '⛰️' },
  { id: 'm3', name: 'دوار بني زنطيس', wilaya: 'وهران', emoji: '🏡' },
  { id: 'm4', name: 'الباهية وهران', wilaya: 'وهران', emoji: '🌊' },
  { id: 'm5', name: 'القصبة العتيقة', wilaya: 'العاصمة', emoji: '🕌' },
  { id: 'm6', name: 'الجسور المعلقة', wilaya: 'قسنطينة', emoji: '🌉' },
  { id: 'm7', name: 'شاطئ سرايدي', wilaya: 'عنابة', emoji: '🏖️' },
  { id: 'm8', name: 'عين الفوارة', wilaya: 'سطيف', emoji: '⛲' },
  { id: 'm9', name: 'جبال تيكجدة', wilaya: 'تيزي وزو', emoji: '🏔️' },
  { id: 'm10', name: 'صحراء تمنراست', wilaya: 'تمنراست', emoji: '🐪' },
];

export const CARD_BY_ID: Record<string, MemeCard> = Object.fromEntries(
  MEME_CARDS.map((card) => [card.id, card])
);

export const WEAPON_BY_ID: Record<string, BattleWeapon> = Object.fromEntries(
  WEAPONS.map((weapon) => [weapon.id, weapon])
);

export const MAP_BY_ID: Record<string, BattleMap> = Object.fromEntries(
  MAPS.map((map) => [map.id, map])
);

export const UNIQUE_WILAYAS: string[] = Array.from(new Set(MEME_CARDS.map((c) => c.wilaya)));

export function computeCardOvr(card: Pick<MemeCard, 'power' | 'cold' | 'heat'>): number {
  return Math.round((card.power + card.cold + card.heat) / 3);
}

export function getCardTier(ovr: number): CardTier {
  if (ovr >= 84) return 'gold';
  if (ovr >= 76) return 'silver';
  return 'bronze';
}
