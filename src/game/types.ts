export type GameMode = 'two_lies' | 'imposter' | 'card_battle';

export type CardSubMode = '1v1' | '2v2';
export type CardSeason = 'الشتاء' | 'الصيف';
export type TeamColor = 'red' | 'blue';

export type GamePhase =
  | 'lobby'
  | 'submission'
  | 'voting'
  | 'answering'
  | 'imposter_voting'
  | 'card_shop'
  | 'card_roulette'
  | 'card_battle'
  | 'results'
  | 'podium';

export type TimerDurationSeconds = 60 | 120 | 180 | 240 | 300;

export interface RoomSettings {
  gameMode: GameMode;
  maxRounds: number;
  timerDurationSeconds: TimerDurationSeconds;
  cardSubMode?: CardSubMode;
}

export interface Player {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  joinedAt: number;
  hasBeenStoryteller: boolean;
  avatarIndex: number;
  team?: TeamColor;
}

export type RoundEndReason = 'all_voted' | 'timeout' | 'storyteller_left';

export interface RoundData {
  roundNumber: number;
  gameMode?: GameMode;
  timerEndTime?: number;
  votingEndsAt?: number;
  timerDurationSeconds?: number;
  scored?: boolean;
  endedReason?: RoundEndReason;

  // Two Lies & A Truth fields
  storytellerId?: string;
  stories?: [string, string, string];
  trueStoryIndex?: number;
  votes?: Record<string, number>;
  awardedPlayerIds?: string[];

  // Imposter Question fields
  questionId?: number;
  normalQuestion?: string;
  imposterQuestion?: string;
  imposterId?: string;
  answers?: Record<string, string>;
  imposterVotes?: Record<string, string>;
  imposterEscaped?: boolean;
  imposterAwardedPoints?: number;
  correctVoterIds?: string[];
  forceAdvanced?: boolean;
}

export interface PlayerCardLoadout {
  budget: number;
  cardIds: string[];
  equippedWeapons?: Record<string, string>; // cardId -> weaponId
  ready: boolean;
  usedCardIds?: string[];
}

export interface CardBattleRoundState {
  roundNumber: number; // 1..6
  stage: 'picking' | 'clash';
  picks?: Record<string, string>; // playerId -> cardId
  clashEndsAt?: number;
  winnerPlayerId?: string | null;
  winnerTeam?: TeamColor | 'draw' | null;
  scored?: boolean;
}

export interface CardBattleState {
  subMode: CardSubMode;
  fighterIds: string[];
  teams?: Record<string, TeamColor>;
  teamScores?: { red: number; blue: number };
  shopEndsAt: number;
  shopDurationSeconds: number;
  rouletteEndsAt?: number;
  mapId?: string;
  season?: CardSeason;
  loadouts: Record<string, PlayerCardLoadout>;
  round?: CardBattleRoundState;
}

export interface RoomData {
  code: string;
  hostId: string;
  phase: GamePhase;
  createdAt: number;
  settings?: RoomSettings;
  usedQuestionIds?: number[];
  players: Record<string, Player>;
  currentRound?: RoundData;
  cardBattle?: CardBattleState;
}

export interface LeaderboardEntry {
  player: Player;
  rank: number;
  gainedThisRound: boolean;
  pointsDeltaThisRound: number;
}
