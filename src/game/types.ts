export type GamePhase = 'lobby' | 'submission' | 'voting' | 'results';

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
  storytellerId: string;
  stories?: [string, string, string];
  trueStoryIndex?: number;
  votingEndsAt?: number;
  votes?: Record<string, number>;
  scored?: boolean;
  awardedPlayerIds?: string[];
  endedReason?: RoundEndReason;
}

export interface RoomData {
  code: string;
  hostId: string;
  phase: GamePhase;
  createdAt: number;
  players: Record<string, Player>;
  currentRound?: RoundData;
}

export interface LeaderboardEntry {
  player: Player;
  rank: number;
  gainedThisRound: boolean;
}
