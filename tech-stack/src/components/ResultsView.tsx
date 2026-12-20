"use client";

import { useState } from "react";
import { ArrowLeft, Download, Trophy } from "lucide-react";
import type { VariationItem } from "@/config/experiments";
import type { VoteTallies } from "@/lib/types";
import { VerticalBarChart } from "@/components/VerticalBarChart";
import { downloadSinglePageResultPdf } from "@/lib/pdf/generateResultPdf";

interface ResultsViewProps {
  slug: string;
  title: string;
  prompt?: string;
  dateLabel: string;
  variations: VariationItem[];
  tallies: VoteTallies;
  onBackToCompare?: () => void;
  readOnly?: boolean;
}

export function ResultsView({
  slug,
  title,
  prompt,
  dateLabel,
  variations,
  tallies,
  onBackToCompare,
  readOnly = false,
}: ResultsViewProps) {
  const [downloading, setDownloading] = useState(false);
  const [lastPdfKb, setLastPdfKb] = useState<number | null>(null);

  const sorted = [...variations].sort(
    (a, b) => (tallies[b.id] ?? 0) - (tallies[a.id] ?? 0)
  );
  const topVotes = tallies[sorted[0]?.id] ?? 0;
  const winners = sorted.filter((v) => (tallies[v.id] ?? 0) === topVotes);

  const winnerSummary =
    tallies.total === 0
      ? "No votes recorded yet."
      : winners.length > 1
        ? readOnly
          ? `Tied between ${winners.map((w) => w.label).join(" & ")}`
          : `Currently tied between ${winners.map((w) => w.label).join(" & ")}`
        : readOnly
          ? `${winners[0].label} won with ${Math.round((topVotes / tallies.total) * 100)}%`
          : `${winners[0].label} is leading with ${Math.round((topVotes / tallies.total) * 100)}%`;

  async function handleDownloadPdf() {
    setDownloading(true);
    try {
      const res = await downloadSinglePageResultPdf({
        slug,
        title,
        prompt,
        dateLabel,
        variations,
        tallies,
      });
      setLastPdfKb(res.sizeKb);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-12 sm:px-6">
      {onBackToCompare && (
        <button
          type="button"
          onClick={onBackToCompare}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:text-[#141413]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {readOnly ? "Back to history" : "View variations"}
        </button>
      )}

      {/* Verdict Banner */}
      <div className="flex items-center gap-3.5 rounded-3xl border border-[#ffd8c8] bg-[#fff2ec] p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ff5a1f] text-white">
          <Trophy className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#ff5a1f]">
            {readOnly ? "Final outcome" : "Live result"}
          </p>
          <p className="mt-0.5 text-base font-semibold tracking-[-0.015em] text-[#141413] sm:text-lg">
            {winnerSummary}
          </p>
        </div>
      </div>

      {/* Vertical Bar Graph */}
      <VerticalBarChart variations={variations} tallies={tallies} />

      {/* Download Single-Page PDF Action */}
      <div className="rounded-3xl border border-[#e7e5e0] bg-white p-5">
        <button
          type="button"
          disabled={downloading}
          onClick={handleDownloadPdf}
          className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#141413] py-3.5 text-sm font-semibold text-white transition hover:bg-[#ff5a1f] active:scale-[0.99] disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {downloading ? "Preparing PDF..." : "Export Results (PDF)"}
        </button>
        <p className="mt-2.5 text-center text-xs text-[#6e6d68]">
          {lastPdfKb
            ? `Downloaded single-page summary (${lastPdfKb} KB)`
            : "Downloads an instant, single-page KB summary"}
        </p>
      </div>
    </section>
  );
}

