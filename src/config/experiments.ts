export type VariationId = "V1" | "V2" | "V3" | "V4";
export type VariationKind = "text" | "image" | "color" | "card";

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
  title: string;
  prompt: string;
  dateLabel: string;
  isActive: boolean;
  variations: VariationItem[];
  /** Optional pre-seeded historical vote counts for archived experiments */
  archivedSeedVotes?: Record<VariationId, number>;
}

/**
 * Code-driven Experiment Registry (per 07_Don't want.md — no admin upload UI).
 * To run a new test, mark previous ones isActive: false and add/activate the new one below.
 */
export const EXPERIMENTS: ExperimentConfig[] = [
  {
    slug: "ai-positioning-headline-v1",
    title: "Product Positioning Copy",
    prompt: "Which variation do you like the most?",
    dateLabel: "Dec 20, 2026",
    isActive: true,
    variations: [
      {
        id: "V1",
        label: "Variation 1",
        kind: "text",
        tag: "Direct & Punchy",
        headline: "Real human instinct before you ship.",
        textContent:
          "Put two competing ideas in front of real people, capture honest preference in seconds, and ship the winner with zero guesswork.",
        subtext: "Short, crisp, action-oriented framing",
      },
      {
        id: "V2",
        label: "Variation 2",
        kind: "text",
        tag: "Editorial & Calm",
        headline: "Clarity comes from human choice.",
        textContent:
          "Most tests rely on synthetic guesses. Compare variations side by side with real participants and let actual human judgment decide what works.",
        subtext: "Reflective, contrast-driven framing",
      },
    ],
  },
  {
    slug: "primary-cta-palette-test",
    title: "Primary Action Accent Color",
    prompt: "Which color feels freshest and easiest to tap?",
    dateLabel: "Dec 18, 2026",
    isActive: false,
    variations: [
      {
        id: "V1",
        label: "Variation 1",
        kind: "color",
        colorHex: "#FF5A1F",
        colorName: "Warm Vermilion",
        textContent: "Energetic, playful Y Combinator-inspired warmth against paper white.",
      },
      {
        id: "V2",
        label: "Variation 2",
        kind: "color",
        colorHex: "#10B981",
        colorName: "Fresh Emerald",
        textContent: "Calm, organic mint-emerald tone for a clean, reassuring feel.",
      },
    ],
  },
  {
    slug: "onboarding-prompt-tone",
    title: "Voting Prompt Microcopy",
    prompt: "Which question prompts a faster gut decision?",
    dateLabel: "Dec 15, 2026",
    isActive: false,
    variations: [
      {
        id: "V1",
        label: "Variation 1",
        kind: "text",
        tag: "Analytical",
        headline: "Evaluate both options carefully.",
        textContent:
          "Review Variation 1 and Variation 2 below and select whichever communicates the core value more clearly.",
      },
      {
        id: "V2",
        label: "Variation 2",
        kind: "text",
        tag: "Intuitive",
        headline: "Which one clicks instantly?",
        textContent:
          "Trust your first reaction. Pick the one you naturally prefer.",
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

