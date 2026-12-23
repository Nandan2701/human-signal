"use client";

import { ArrowLeft, MessageSquarePlus, Trophy, Users } from "lucide-react";
import type { VariationId, VariationItem } from "@/config/experiments";
import type { VoteTallies } from "@/lib/types";

interface CaptionResultsViewProps {
  title: string;
  variations: VariationItem[];
  tallies: VoteTallies;
  userChoice?: VariationId;
  userCustomSuggestion?: string;
  customSuggestions?: string[];
  onBackToImage?: () => void;
}

export function CaptionResultsView({
  title,
  variations,
  tallies,
  userChoice,
  userCustomSuggestion,
  customSuggestions = [],
  onBackToImage,
}: CaptionResultsViewProps) {
  const sorted = [...variations].sort(
    (a, b) => (tallies[b.id] ?? 0) - (tallies[a.id] ?? 0)
  );
  const topCount = tallies[sorted[0]?.id] ?? 0;
  const combinedTotal = tallies.total + customSuggestions.length;

  return (
    <section className="mx-auto w-full max-w-2xl space-y-3 px-4 pb-12 sm:px-6">
      {onBackToImage && (
        <button
          type="button"
          onClick={onBackToImage}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:text-[#141413]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to image
        </button>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e7e5e0] bg-white p-4 shadow-2xs sm:p-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#ff5a1f]">
            Results · Highest to Lowest
          </p>
          <h2 className="mt-0.5 text-lg font-bold tracking-[-0.02em] text-[#141413] sm:text-xl">
            {title}
          </h2>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-2xl border border-[#e7e5e0] bg-[#faf9f6] px-3.5 py-2 font-mono text-xs font-semibold tabular-nums text-[#141413]">
          <Users className="h-3.5 w-3.5 text-[#6e6d68]" />
          <span>
            {combinedTotal} {combinedTotal === 1 ? "vote" : "votes"}
          </span>
        </div>
      </div>

      {/* Descending Leaderboard */}
      <div className="space-y-2.5">
        {sorted.map((v, idx) => {
          const count = tallies[v.id] ?? 0;
          const pct =
            tallies.total > 0 ? Math.round((count / tallies.total) * 100) : 0;
          const isLeader = count > 0 && count === topCount;
          const isUsersPick = !userCustomSuggestion && userChoice === v.id;

          return (
            <div
              key={v.id}
              className={`rounded-2xl border bg-white p-4 shadow-2xs ${
                isLeader ? "border-[#ffd8c8] bg-[#fffaf7]" : "border-[#e7e5e0]"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold ${
                      isLeader
                        ? "bg-[#ff5a1f] text-white"
                        : "bg-[#f3f1ec] text-[#141413]"
                    }`}
                  >
                    {isLeader ? <Trophy className="h-3.5 w-3.5" /> : `#${idx + 1}`}
                  </span>
                  <div className="min-w-0">
                    <p className="whitespace-pre-line text-sm font-semibold leading-snug text-[#141413] sm:text-[15px]">
                      {v.headline}
                    </p>
                    {isUsersPick && (
                      <span className="mt-1 inline-block rounded-full bg-[#fff2ec] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#ff5a1f]">
                        Your pick
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right font-mono tabular-nums">
                  <span className="block text-base font-bold text-[#141413]">
                    {count}
                  </span>
                  <span className="block text-[11px] text-[#6e6d68]">
                    {pct}%
                  </span>
                </div>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#f3f1ec]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isLeader ? "bg-[#ff5a1f]" : "bg-[#141413]"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Custom Suggestions */}
      {customSuggestions.length > 0 && (
        <div className="rounded-3xl border border-[#e7e5e0] bg-white p-4 shadow-2xs sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#6e6d68]">
              <MessageSquarePlus className="h-3.5 w-3.5 text-[#ff5a1f]" />
              Custom Suggestions ({customSuggestions.length})
            </span>
          </div>
          <ul className="mt-3 space-y-2">
            {customSuggestions.map((text, idx) => (
              <li
                key={`${idx}-${text}`}
                className={`rounded-2xl border px-3.5 py-2.5 text-sm font-medium text-[#141413] ${
                  userCustomSuggestion === text
                    ? "border-[#ffd8c8] bg-[#fff2ec]"
                    : "border-[#f0ede6] bg-[#faf9f6]"
                }`}
              >
                {text}
                {userCustomSuggestion === text && (
                  <span className="ml-2 inline-block rounded-full bg-[#ff5a1f] px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                    Yours
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
