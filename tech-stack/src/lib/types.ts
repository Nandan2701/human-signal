import type {
  ExperimentMode,
  RankingItem,
  VariationId,
  VariationItem,
  VideoSurveyConfig,
} from "@/config/experiments";

export interface ParticipantStatus {
  id: string;
  name: string;
  hasVoted: boolean;
}

export type VoteTallies = Record<VariationId, number> & {
  total: number;
};

export interface VideoSurveyStats {
  totalVotes: number;
  yesCount: number;
  noCount: number;
  averageRating: number;
  ratingDistribution: Record<number, number>;
}

export interface RankingItemStat {
  id: string;
  label: string;
  title: string;
  imageSrc: string;
  firstPlaceCount: number;
  averageRank: number;
  score: number;
}

export interface RankingStats {
  totalVotes: number;
  items: RankingItemStat[];
}

export interface ActiveExperimentPayload {
  slug: string;
  mode?: ExperimentMode;
  title: string;
  prompt?: string;
  dateLabel: string;
  imageSrc?: string;
  videoSurvey?: VideoSurveyConfig;
  rankingItems?: RankingItem[];
  variations: VariationItem[];
  participants: ParticipantStatus[];
  hasCurrentUserVoted: boolean;
  currentUserChoice?: VariationId;
  currentUserLiked?: boolean;
  currentUserRating?: number;
  currentUserRanking?: string[];
  currentUserCustomSuggestion?: string;
  customSuggestions?: string[];
  /** Strictly undefined until the current participant casts their vote */
  tallies?: VoteTallies;
  videoStats?: VideoSurveyStats;
  rankingStats?: RankingStats;
}

export interface HistoryExperimentItem {
  slug: string;
  mode?: ExperimentMode;
  title: string;
  prompt?: string;
  dateLabel: string;
  isActive: boolean;
  variations: VariationItem[];
  tallies: VoteTallies;
  videoStats?: VideoSurveyStats;
}

export interface PrivateParticipantVote {
  id: string;
  name: string;
  hasVoted: boolean;
  choice?: VariationId;
  choiceLabel?: string;
  rankingOrder?: string[];
  votedAt?: string;
}

export interface NandanBreakdownPayload {
  slug: string;
  mode?: ExperimentMode;
  title: string;
  dateLabel: string;
  experiments: Array<{ slug: string; title: string; isActive: boolean }>;
  variations: VariationItem[];
  rankingItems?: RankingItem[];
  rankingStats?: RankingStats;
  customSuggestions?: Array<{ name: string; text: string }>;
  tallies: VoteTallies;
  participants: PrivateParticipantVote[];
}

