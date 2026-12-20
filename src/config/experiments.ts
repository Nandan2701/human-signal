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
  archivedSeedVotes?: Record<VariationId, number>;
}

/**
 * Code-driven Experiment Registry.
 * Currently running: Growth — Consistency vs. Improvement.
 */
export const EXPERIMENTS: ExperimentConfig[] = [
  {
    slug: "growth-consistency-vs-improvement",
    title: "What drives real growth?",
    prompt: "Does growth depend more on consistency or continuous improvement?",
    dateLabel: "Dec 20, 2026",
    isActive: true,
    variations: [
      {
        id: "V1",
        label: "Variation 1",
        kind: "text",
        tag: "Consistency",
        headline: "Growth comes from consistency.",
        textContent:
          "Showing up every day compounds over time. Steady effort repeated without breaking the chain outperforms occasional bursts of brilliance.",
      },
      {
        id: "V2",
        label: "Variation 2",
        kind: "text",
        tag: "Improvement",
        headline: "Growth comes from improvement.",
        textContent:
          "Repeating the same thing only builds a routine. Real growth happens when every iteration gets sharper and raises yesterday's standard.",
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
