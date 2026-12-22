"use client";

import { ArrowLeft, Trophy, Users } from "lucide-react";
import type { RankingStats } from "@/lib/types";

interface HeadlineResultsViewProps {
  title: string;
  stats: RankingStats;
  onBackToRank?: () => void;
}

export function HeadlineResultsView({
  title,
  stats,
  onBackToRank,
}: HeadlineResultsViewProps) {
  return (
    <section className="mx-auto w-full max-w-2xl space-y-3 px-4 pb-12 sm:px-6">
      {onBackToRank && (
        <button
          type="button"
          onClick={onBackToRank}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:text-[#141413]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          View my ranking
        </button>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e7e5e0] bg-white p-4 shadow-2xs sm:p-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#ff5a1f]">
            Overall Standings
          </p>
          <h2 className="mt-0.5 text-lg font-bold tracking-[-0.02em] text-[#141413] sm:text-xl">
            {title}
          </h2>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-2xl border border-[#e7e5e0] bg-[#faf9f6] px-3.5 py-2 font-mono text-xs font-semibold tabular-nums text-[#141413]">
          <Users className="h-3.5 w-3.5 text-[#6e6d68]" />
          <span>
            {stats.totalVotes} {stats.totalVotes === 1 ? "vote" : "votes"}
          </span>
        </div>
      </div>

      {/* Ranked List (#1 Highest to #7 Lowest) */}
      <div className="space-y-2">
        {stats.items.map((item, idx) => {
          const isWinner = idx === 0 && stats.totalVotes > 0;
          return (
            <div
              key={item.id}
              className={`flex items-center gap-3 rounded-2xl border bg-white p-3 shadow-2xs ${
                isWinner ? "border-[#ffd8c8] bg-[#fffaf7]" : "border-[#e7e5e0]"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold tabular-nums ${
                  isWinner
                    ? "bg-[#ff5a1f] text-white"
                    : "bg-[#f3f1ec] text-[#141413]"
                }`}
              >
                {isWinner ? <Trophy className="h-4 w-4" /> : `#${idx + 1}`}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="flex shrink-0 items-center gap-1.5 sm:w-28">
                    <span className="text-[11px] font-bold text-[#1f1f1f] sm:text-[13px]">
                      Nandan
                    </span>
                    <span className="rounded-full bg-[#1a73e8] px-1.5 py-0.2 text-[9px] font-semibold leading-tight text-white sm:text-[10px]">
                      New
                    </span>
                  </div>
                  <p className="truncate text-[14px] font-bold leading-snug tracking-[-0.01em] text-[#141413] sm:text-[15px]">
                    {item.title}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-end text-right">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    item.firstPlaceCount > 0
                      ? "bg-[#fff2ec] text-[#ff5a1f]"
                      : "bg-[#f3f1ec] text-[#6e6d68]"
                  }`}
                >
                  {item.firstPlaceCount} #1{" "}
                  {item.firstPlaceCount === 1 ? "pick" : "picks"}
                </span>
                <span className="mt-1 font-mono text-[11px] tabular-nums text-[#6e6d68]">
                  Avg #{item.averageRank > 0 ? item.averageRank.toFixed(1) : "—"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

