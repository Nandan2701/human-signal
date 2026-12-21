import type {
  ExperimentMode,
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

export interface ActiveExperimentPayload {
  slug: string;
  mode?: ExperimentMode;
  title: string;
  prompt?: string;
  dateLabel: string;
  videoSurvey?: VideoSurveyConfig;
  variations: VariationItem[];
  participants: ParticipantStatus[];
  hasCurrentUserVoted: boolean;
  currentUserChoice?: VariationId;
  currentUserLiked?: boolean;
  currentUserRating?: number;
  /** Strictly undefined until the current participant casts their vote */
  tallies?: VoteTallies;
  videoStats?: VideoSurveyStats;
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
  votedAt?: string;
}

export interface NandanBreakdownPayload {
  slug: string;
  title: string;
  dateLabel: string;
  experiments: Array<{ slug: string; title: string; isActive: boolean }>;
  variations: VariationItem[];
  tallies: VoteTallies;
  participants: PrivateParticipantVote[];
}

