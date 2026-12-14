export type GameMode = 'two_lies' | 'imposter';

export type GamePhase =
  | 'lobby'
  | 'submission'
  | 'voting'
  | 'answering'
  | 'imposter_voting'
  | 'results'
  | 'podium';

export type TimerDurationSeconds = 60 | 120 | 180 | 240 | 300;

export interface RoomSettings {
  gameMode: GameMode;
  maxRounds: number;
  timerDurationSeconds: TimerDurationSeconds;
}

export interface Player {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  joinedAt: number;
  hasBeenStoryteller: boolean;
  avatarIndex: number;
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

export interface RoomData {
  code: string;
  hostId: string;
  phase: GamePhase;
  createdAt: number;
  settings?: RoomSettings;
  usedQuestionIds?: number[];
  players: Record<string, Player>;
  currentRound?: RoundData;
}

export interface LeaderboardEntry {
  player: Player;
  rank: number;
  gainedThisRound: boolean;
  pointsDeltaThisRound: number;
}
