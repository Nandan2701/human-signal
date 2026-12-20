"use client";

import type { VariationItem } from "@/config/experiments";
import type { VoteTallies } from "@/lib/types";

interface VerticalBarChartProps {
  variations: VariationItem[];
  tallies: VoteTallies;
}

export function VerticalBarChart({
  variations,
  tallies,
}: VerticalBarChartProps) {
  const maxVotes = Math.max(
    1,
    ...variations.map((v) => tallies[v.id] ?? 0)
  );
  const topVotes = Math.max(...variations.map((v) => tallies[v.id] ?? 0));

  return (
    <div className="rounded-3xl border border-[#e7e5e0] bg-white p-5 sm:p-7">
      <div className="flex items-center justify-between border-b border-[#f0ede6] pb-3.5">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6e6d68]">
          Vote distribution
        </span>
        <span className="font-mono text-xs font-semibold tabular-nums text-[#141413]">
          {tallies.total} {tallies.total === 1 ? "vote" : "votes"}
        </span>
      </div>

      {/* Vertical Bars */}
      <div className="mt-6 flex h-56 items-end justify-around gap-4 border-b border-[#e7e5e0] px-2 pb-1 sm:h-64 sm:px-6">
        {variations.map((v) => {
          const votes = tallies[v.id] ?? 0;
          const pct =
            tallies.total > 0 ? Math.round((votes / tallies.total) * 100) : 0;
          const heightPct = tallies.total > 0 ? Math.max(6, (votes / maxVotes) * 100) : 4;
          const isLeader = tallies.total > 0 && votes === topVotes;

          return (
            <div
              key={v.id}
              className="flex h-full flex-1 flex-col items-center justify-end"
            >
              <div className="mb-2 text-center">
                <span className="block font-mono text-sm font-semibold tabular-nums text-[#141413] sm:text-base">
                  {votes}
                </span>
                <span className="block font-mono text-[11px] tabular-nums text-[#6e6d68]">
                  {pct}%
                </span>
              </div>

              <div
                className="w-full max-w-[76px] rounded-t-2xl transition-all duration-500 ease-out"
                style={{
                  height: `${heightPct * 0.72}%`,
                  backgroundColor: isLeader ? "#ff5a1f" : "#d6d2c9",
                }}
                aria-label={`${v.label}: ${votes} ${votes === 1 ? "vote" : "votes"} (${pct}%)`}
              />
            </div>
          );
        })}
      </div>

      {/* X-Axis Labels */}
      <div className="mt-3 flex justify-around gap-4 px-2 sm:px-6">
        {variations.map((v) => {
          const votes = tallies[v.id] ?? 0;
          const isLeader = tallies.total > 0 && votes === topVotes;
          return (
            <div key={v.id} className="flex-1 text-center">
              <span
                className={`text-xs font-semibold sm:text-sm ${
                  isLeader ? "text-[#141413]" : "text-[#6e6d68]"
                }`}
              >
                {v.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

