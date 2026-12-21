"use client";

import { ArrowLeft, ShieldCheck, Star, ThumbsUp, Users } from "lucide-react";
import type { VideoSurveyStats } from "@/lib/types";

interface VideoResultsViewProps {
  title: string;
  dateLabel: string;
  stats: VideoSurveyStats;
  userLiked?: boolean;
  userRating?: number;
  onBackToVideo?: () => void;
}

export function VideoResultsView({
  title,
  dateLabel,
  stats,
  userLiked,
  userRating,
  onBackToVideo,
}: VideoResultsViewProps) {
  const yesPct =
    stats.totalVotes > 0
      ? Math.round((stats.yesCount / stats.totalVotes) * 100)
      : 0;
  const noPct = stats.totalVotes > 0 ? 100 - yesPct : 0;

  const maxRatingCount = Math.max(
    1,
    ...Object.values(stats.ratingDistribution ?? {})
  );

  return (
    <section className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-12 sm:px-6">
      {onBackToVideo && (
        <button
          type="button"
          onClick={onBackToVideo}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:text-[#141413]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to video
        </button>
      )}

      {/* Confirmation Banner */}
      <div className="flex items-center justify-between gap-3 rounded-3xl border border-[#ffd8c8] bg-[#fff2ec] p-5">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ff5a1f] text-white">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#ff5a1f]">
              Vote Recorded · {dateLabel}
            </p>
            <h2 className="mt-0.5 text-base font-semibold tracking-[-0.015em] text-[#141413] sm:text-lg">
              {title}
            </h2>
          </div>
        </div>
        {userLiked !== undefined && userRating !== undefined && (
          <div className="hidden shrink-0 rounded-2xl border border-[#ffd8c8] bg-white px-3 py-1.5 text-xs font-semibold text-[#141413] sm:block">
            Your vote: {userLiked ? "Yes" : "No"} · {userRating}/10
          </div>
        )}
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-3xl border border-[#e7e5e0] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#6e6d68]">
            <Users className="h-3.5 w-3.5" />
            <span>Total Votes</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141413] sm:text-3xl">
            {stats.totalVotes}
          </p>
        </div>

        <div className="rounded-3xl border border-[#e7e5e0] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#6e6d68]">
            <ThumbsUp className="h-3.5 w-3.5 text-[#16a34a]" />
            <span>Liked (Yes)</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#16a34a] sm:text-3xl">
            {stats.yesCount}
            <span className="ml-1.5 text-sm font-medium text-[#6e6d68]">
              ({yesPct}%)
            </span>
          </p>
        </div>

        <div className="rounded-3xl border border-[#e7e5e0] bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#6e6d68]">
            <Star className="h-3.5 w-3.5 text-[#ff5a1f]" />
            <span>Avg Score</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141413] sm:text-3xl">
            {stats.averageRating.toFixed(1)}
            <span className="ml-1 text-sm font-medium text-[#6e6d68]">
              /10
            </span>
          </p>
        </div>
      </div>

      {/* Yes vs No Split Bar */}
      <div className="rounded-3xl border border-[#e7e5e0] bg-white p-5">
        <div className="flex items-center justify-between text-sm font-semibold text-[#141413]">
          <span>Would you download the app after watching this video?</span>
          <span className="font-mono text-xs tabular-nums text-[#6e6d68]">
            {stats.yesCount} Yes · {stats.noCount} No
          </span>
        </div>

        <div className="mt-3 flex h-4 w-full overflow-hidden rounded-full bg-[#f3f1ec]">
          {stats.totalVotes > 0 && (
            <>
              <div
                className="bg-[#16a34a] transition-all duration-500"
                style={{ width: `${yesPct}%` }}
              />
              <div
                className="bg-[#ff5a1f] transition-all duration-500"
                style={{ width: `${noPct}%` }}
              />
            </>
          )}
        </div>

        <div className="mt-2 flex justify-between text-xs font-medium text-[#6e6d68]">
          <span className="text-[#16a34a]">Yes ({yesPct}%)</span>
          <span className="text-[#ff5a1f]">No ({noPct}%)</span>
        </div>
      </div>

      {/* 1 to 10 Rating Distribution */}
      <div className="rounded-3xl border border-[#e7e5e0] bg-white p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#141413]">
            Rating Distribution (1–10)
          </h3>
          <span className="font-mono text-xs tabular-nums text-[#6e6d68]">
            Average: {stats.averageRating.toFixed(1)} / 10
          </span>
        </div>

        <div className="mt-5 grid grid-cols-10 items-end gap-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
            const count = stats.ratingDistribution?.[score] ?? 0;
            const heightPct = Math.round((count / maxRatingCount) * 100);
            const isUserScore = userRating === score;

            return (
              <div key={score} className="flex flex-col items-center gap-1.5">
                <span className="font-mono text-[11px] font-medium tabular-nums text-[#6e6d68]">
                  {count > 0 ? count : ""}
                </span>
                <div className="flex h-24 w-full items-end rounded-xl bg-[#faf9f6] p-1">
                  <div
                    className={`w-full rounded-lg transition-all duration-500 ${
                      isUserScore ? "bg-[#ff5a1f]" : "bg-[#141413]"
                    }`}
                    style={{
                      height: count > 0 ? `${Math.max(heightPct, 12)}%` : "0%",
                    }}
                  />
                </div>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isUserScore ? "text-[#ff5a1f]" : "text-[#141413]"
                  }`}
                >
                  {score}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

