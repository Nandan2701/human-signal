export type VariationId = "V1" | "V2" | "V3" | "V4";
export type VariationKind = "text" | "image" | "color" | "card";
export type ExperimentMode = "comparison" | "video-survey";

export interface VideoSurveyConfig {
  videoSrc: string;
  posterSrc?: string;
  likeQuestion: string;
  ratingQuestion: string;
  anonymousNote: string;
}

export interface VariationItem {
  id: VariationId;
  label: string;
  kind: VariationKind;
  headline?: string;
  textContent?: string;
  subtext?: string;
  imageSrc?: string;
  colorHex?: string;
  colorName?: string;
  tag?: string;
}

export interface ExperimentConfig {
  slug: string;
  mode?: ExperimentMode;
  title: string;
  prompt?: string;
  dateLabel: string;
  isActive: boolean;
  videoSurvey?: VideoSurveyConfig;
  variations: VariationItem[];
  archivedSeedVotes?: Record<VariationId, number>;
}

/**
 * Code-driven Experiment Registry.
 * - Active test appears on the home page (/).
 * - Earlier tests remain live in History (/test/[slug]) so new visitors can still vote.
 */
export const EXPERIMENTS: ExperimentConfig[] = [
  {
    slug: "video-audience-feedback",
    mode: "video-survey",
    title: "Video Audience Feedback",
    dateLabel: "Dec 21, 2026",
    isActive: true,
    videoSurvey: {
      videoSrc: "/videos/behavioural-test-1.mp4",
      posterSrc: "/videos/behavioural-test-1-poster.jpg",
      likeQuestion: "Would you download the app after watching this video?",
      ratingQuestion: "How would you rate on a scale of 1 to 10?",
      anonymousNote:
        "Your vote will not be leaked — only whether you voted is recorded.",
    },
    variations: [
      {
        id: "V1",
        label: "Yes",
        kind: "text",
        headline: "Yes",
      },
      {
        id: "V2",
        label: "No",
        kind: "text",
        headline: "No",
      },
    ],
  },
  {
    slug: "growth-consistency-vs-improvement",
    mode: "comparison",
    title: "Which is more important for growth?",
    dateLabel: "Dec 20, 2026",
    isActive: false,
    variations: [
      {
        id: "V1",
        label: "Variation 1",
        kind: "text",
        headline: "Consistency",
      },
      {
        id: "V2",
        label: "Variation 2",
        kind: "text",
        headline: "Improvement",
      },
    ],
  },
];

export function getActiveExperimentConfig(): ExperimentConfig {
  return EXPERIMENTS.find((e) => e.isActive) ?? EXPERIMENTS[0];
}

export function getExperimentConfigBySlug(slug: string): ExperimentConfig | undefined {
  return EXPERIMENTS.find((e) => e.slug === slug);
}

export function getArchivedExperimentConfigs(): ExperimentConfig[] {
  return EXPERIMENTS.filter((e) => !e.isActive);
}
