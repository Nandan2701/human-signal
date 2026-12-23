export type VariationId = "V1" | "V2" | "V3" | "V4";
export type VariationKind = "text" | "image" | "color" | "card";
export type ExperimentMode = "comparison" | "video-survey" | "ranking" | "image-caption";

export interface RankingItem {
  id: string;
  label: string;
  title: string;
  imageSrc: string;
}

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
  imageSrc?: string;
  videoSurvey?: VideoSurveyConfig;
  rankingItems?: RankingItem[];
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
    slug: "cold-dm-tweet-caption",
    mode: "image-caption",
    title: "Which tweet goes best with this image?",
    prompt: "Tap the one-liner most likely to go viral on X.",
    dateLabel: "Dec 24, 2026",
    isActive: true,
    imageSrc: "/tweets/cold-dm-tips.png",
    variations: [
      {
        id: "V1",
        label: "Option 1",
        kind: "text",
        headline: "Years of Cold DMs experience in one image",
      },
      {
        id: "V2",
        label: "Option 2",
        kind: "text",
        headline: "this is how years of cold dm experience looks like",
      },
      {
        id: "V3",
        label: "Option 3",
        kind: "text",
        headline: "people who do cold dms\n\nthank me later.",
      },
      {
        id: "V4",
        label: "Option 4",
        kind: "text",
        headline: "sharing some secrets.",
      },
    ],
  },
  {
    slug: "headline-ranking",
    mode: "ranking",
    title: "Rank the headlines from best to worst",
    prompt: "Move your top pick to #1 and your least favorite to #7.",
    dateLabel: "Dec 22, 2026",
    isActive: false,
    rankingItems: [
      {
        id: "H1",
        label: "Headline 1",
        title: "idea for your users",
        imageSrc: "/headlines/h1.png",
      },
      {
        id: "H2",
        label: "Headline 2",
        title: "something your users might love",
        imageSrc: "/headlines/h2.png",
      },
      {
        id: "H3",
        label: "Headline 3",
        title: "quick idea for [Brand Name]'s audience",
        imageSrc: "/headlines/h3.png",
      },
      {
        id: "H4",
        label: "Headline 4",
        title: "getting [Brand Name] in front of 13k weekly players",
        imageSrc: "/headlines/h4.png",
      },
      {
        id: "H5",
        label: "Headline 5",
        title: "fun way to reach your audience",
        imageSrc: "/headlines/h5.png",
      },
      {
        id: "H6",
        label: "Headline 6",
        title: "[Brand Name] x dubdub",
        imageSrc: "/headlines/h6.png",
      },
      {
        id: "H7",
        label: "Headline 7",
        title: "thought about [Brand Name] + our weekly arena",
        imageSrc: "/headlines/h7.png",
      },
    ],
    variations: [
      {
        id: "V1",
        label: "Submitted",
        kind: "text",
        headline: "Ranked",
      },
    ],
  },
  {
    slug: "video-audience-feedback",
    mode: "video-survey",
    title: "Video Audience Feedback",
    dateLabel: "Dec 21, 2026",
    isActive: false,
    videoSurvey: {
      videoSrc: "/videos/behavioural-test-1.mp4",
      posterSrc: "/videos/behavioural-test-1-poster.jpg",
      likeQuestion: "Would you download the app after watching this video?",
      ratingQuestion: "How would you rate on a scale of 1 to 10?",
      anonymousNote: "Your choice stays private",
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
