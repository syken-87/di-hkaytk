export type GameMode = 'two_lies' | 'imposter' | 'card_battle' | 'seen_jeem';

export type CardSubMode = '1v1' | '2v2';
export type CardSeason = 'الشتاء' | 'الصيف';
export type TeamColor = 'red' | 'blue';
export type SeenJeemTeamId = 'team1' | 'team2';
export type SeenJeemLifelineKey = 'double' | 'pit' | 'callFriend';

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
}

export interface LeaderboardEntry {
  player: Player;
  rank: number;
  gainedThisRound: boolean;
  pointsDeltaThisRound: number;
}
