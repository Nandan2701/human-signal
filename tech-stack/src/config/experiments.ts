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
  prompt?: string;
  dateLabel: string;
  isActive: boolean;
  variations: VariationItem[];
  archivedSeedVotes?: Record<VariationId, number>;
}

/**
 * Code-driven Experiment Registry.
 * Follows Variation workflow/showing variations:
 * - Single clear headline asking which variation they prefer (no subheadline)
 * - Clean, direct options with zero unnecessary filler text
 */
export const EXPERIMENTS: ExperimentConfig[] = [
  {
    slug: "growth-consistency-vs-improvement",
    title: "Which is more important for growth?",
    dateLabel: "Dec 20, 2026",
    isActive: true,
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
