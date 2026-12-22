export type GameMode = 'two_lies' | 'imposter' | 'card_battle' | 'seen_jeem' | 'liars_table';

export type CardSubMode = '1v1' | '2v2';
export type CardSeason = 'الشتاء' | 'الصيف';
export type TeamColor = 'red' | 'blue';
export type SeenJeemTeamId = 'team1' | 'team2';
export type SeenJeemLifelineKey = 'double' | 'pit' | 'callFriend';

export type LiarsTargetRank = 'A' | 'K' | 'Q';
export type LiarsCardRank = LiarsTargetRank | 'JOKER';
export type LiarsStartingLives = 3 | 5;
export type LiarsTurnSeconds = 30 | 45;

export type GamePhase =
  | 'lobby'
  | 'submission'
  | 'voting'
  | 'answering'
  | 'imposter_voting'
  | 'card_shop'
  | 'card_roulette'
  | 'card_battle'
  | 'seen_jeem_board'
  | 'liars_table'
  | 'results'
  | 'podium';

export type TimerDurationSeconds = 60 | 120 | 180 | 240 | 300;

export interface RoomSettings {
  gameMode: GameMode;
  maxRounds: number;
  timerDurationSeconds: TimerDurationSeconds;
  cardSubMode?: CardSubMode;
  seenJeemTeam1Name?: string;
  seenJeemTeam2Name?: string;
  seenJeemCategoryIds?: string[];
  liarsStartingLives?: LiarsStartingLives;
  liarsTurnSeconds?: LiarsTurnSeconds;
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

export interface SeenJeemTeamLifelines {
  double: boolean;
  pit: boolean;
  callFriend: boolean;
}

export interface SeenJeemActiveQuestion {
  categoryId: string;
  questionId: string;
  points: 200 | 400 | 600;
  side: 'right' | 'left';
  openedByTeam: SeenJeemTeamId;
  timerEndTime: number;
  revealed: boolean;
  doubleActive: boolean;
  pitActive: boolean;
  callFriendUsed: boolean;
}

export interface SeenJeemState {
  team1Name: string;
  team2Name: string;
  team1Score: number;
  team2Score: number;
  currentTurn: SeenJeemTeamId;
  selectedCategoryIds: string[]; // exactly 6: first 3 = Team 1, next 3 = Team 2
  answeredQuestionIds: string[];
  lifelines: {
    team1: SeenJeemTeamLifelines;
    team2: SeenJeemTeamLifelines;
  };
  activeQuestion: SeenJeemActiveQuestion | null;
  lastAwardSummary?: string;
}

export interface LiarsCard {
  id: string;
  rank: LiarsCardRank;
}

export interface LiarsLastPlay {
  playerId: string;
  cards: LiarsCard[];
  count: number;
  declaredRank: LiarsTargetRank;
  message: string;
  playedAt: number;
}

export interface LiarsRevealResult {
  challengerId: string;
  accusedId: string;
  cards: LiarsCard[];
  targetRank: LiarsTargetRank;
  wasLie: boolean;
  loserId: string;
  eliminated: boolean;
  bannerText: string;
  revealEndsAt: number;
}

export interface LiarsReaction {
  id: string;
  text: string;
  createdAt: number;
}

export interface LiarsPlayerStats {
  bluffsCaught: number;
  timesCaughtLying: number;
  falseAccusations: number;
  cardsPlayed: number;
}

export interface LiarsTableState {
  stage: 'playing' | 'reveal';
  roundNumber: number;
  turnId: number;
  startingLives: LiarsStartingLives;
  turnSeconds: LiarsTurnSeconds;
  seatOrder: string[];
  lives: Record<string, number>;
  eliminatedIds: string[];
  hands: Record<string, LiarsCard[]>;
  pileCount: number;
  targetCard: LiarsTargetRank;
  currentTurnPlayerId: string;
  turnEndsAt: number;
  lastPlay: LiarsLastPlay | null;
  reveal: LiarsRevealResult | null;
  nextRoundStarterId: string | null;
  reactions: Record<string, LiarsReaction>;
  stats: Record<string, LiarsPlayerStats>;
  winnerId: string | null;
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
  seenJeem?: SeenJeemState;
  liarsTable?: LiarsTableState;
}

export interface LeaderboardEntry {
  player: Player;
  rank: number;
  gainedThisRound: boolean;
  pointsDeltaThisRound: number;
}
