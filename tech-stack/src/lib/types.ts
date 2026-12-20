import type { VariationId, VariationItem } from "@/config/experiments";

export interface ParticipantStatus {
  id: string;
  name: string;
  hasVoted: boolean;
}

export type VoteTallies = Record<VariationId, number> & {
  total: number;
};

export interface ActiveExperimentPayload {
  slug: string;
  title: string;
  prompt?: string;
  dateLabel: string;
  variations: VariationItem[];
  participants: ParticipantStatus[];
  hasCurrentUserVoted: boolean;
  currentUserChoice?: VariationId;
  /** Strictly undefined until the current participant casts their vote */
  tallies?: VoteTallies;
}

export interface HistoryExperimentItem {
  slug: string;
  title: string;
  prompt?: string;
  dateLabel: string;
  isActive: boolean;
  variations: VariationItem[];
  tallies: VoteTallies;
}

