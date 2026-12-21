"use client";

import { ArrowLeft, Star, ThumbsDown, ThumbsUp, Users } from "lucide-react";
import type { VideoSurveyStats } from "@/lib/types";

interface VideoResultsViewProps {
  title: string;
  dateLabel?: string;
  stats: VideoSurveyStats;
  userLiked?: boolean;
  userRating?: number;
  onBackToVideo?: () => void;
}

export function VideoResultsView({
  title,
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

      {/* Title + Total Votes + Average Score Header */}
      <div className="rounded-3xl border border-[#e7e5e0] bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold tracking-[-0.02em] text-[#141413] sm:text-2xl">
            {title}
          </h2>
          {userLiked !== undefined && userRating !== undefined && (
            <span className="rounded-full border border-[#ffd8c8] bg-[#fff2ec] px-3 py-1 text-xs font-semibold text-[#ff5a1f]">
              Your vote: {userLiked ? "Yes" : "No"} · {userRating}/10
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#e7e5e0] bg-[#faf9f6] p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#6e6d68]">
              <Users className="h-3.5 w-3.5" />
              <span>Total Votes</span>
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#141413] sm:text-3xl">
              {stats.totalVotes}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e7e5e0] bg-[#faf9f6] p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#6e6d68]">
              <Star className="h-3.5 w-3.5 text-[#ff5a1f]" />
              <span>Average Score</span>
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#141413] sm:text-3xl">
              {stats.averageRating.toFixed(1)}
              <span className="ml-1 text-sm font-medium text-[#6e6d68]">
                / 10
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Visual Yes vs No Breakdown */}
      <div className="rounded-3xl border border-[#e7e5e0] bg-white p-5 shadow-2xs">
        <h3 className="text-sm font-semibold text-[#141413]">
          Would you download the app after watching this video?
        </h3>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#bbf7d0] bg-[#ecfdf3] p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#16a34a]">
                <ThumbsUp className="h-3.5 w-3.5" />
                Yes
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#16a34a]">
                {yesPct}%
              </span>
            </div>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#141413]">
              {stats.yesCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6e6d68]">
              {stats.yesCount === 1 ? "person" : "people"}
            </p>
          </div>

          <div className="rounded-2xl border border-[#ffd8c8] bg-[#fff2ec] p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#ff5a1f]">
                <ThumbsDown className="h-3.5 w-3.5" />
                No
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#ff5a1f]">
                {noPct}%
              </span>
            </div>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#141413]">
              {stats.noCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6e6d68]">
              {stats.noCount === 1 ? "person" : "people"}
            </p>
          </div>
        </div>

        <div className="mt-4 flex h-4 w-full overflow-hidden rounded-full bg-[#f3f1ec]">
          {stats.totalVotes > 0 && (
            <>
              {yesPct > 0 && (
                <div
                  className="bg-[#16a34a] transition-all duration-500"
                  style={{ width: `${yesPct}%` }}
                />
              )}
              {noPct > 0 && (
                <div
                  className="bg-[#ff5a1f] transition-all duration-500"
                  style={{ width: `${noPct}%` }}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* 1 to 10 Rating Distribution */}
      <div className="rounded-3xl border border-[#e7e5e0] bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#141413]">
            Rating Distribution (1–10)
          </h3>
          <span className="rounded-full bg-[#faf9f6] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[#141413]">
            Avg: {stats.averageRating.toFixed(1)} / 10
          </span>
        </div>

        <div className="mt-5 grid grid-cols-10 items-end gap-1.5 sm:gap-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
            const count = stats.ratingDistribution?.[score] ?? 0;
            const heightPct = Math.round((count / maxRatingCount) * 100);
            const isUserScore = userRating === score;

            return (
              <div key={score} className="flex flex-col items-center gap-1.5">
                <span className="h-4 font-mono text-[11px] font-semibold tabular-nums text-[#141413]">
                  {count > 0 ? count : ""}
                </span>
                <div className="flex h-28 w-full items-end rounded-xl bg-[#faf9f6] p-1">
                  <div
                    className={`w-full rounded-lg transition-all duration-500 ${
                      isUserScore ? "bg-[#ff5a1f]" : "bg-[#141413]"
                    }`}
                    style={{
                      height: count > 0 ? `${Math.max(heightPct, 14)}%` : "0%",
                    }}
                  />
                </div>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isUserScore ? "text-[#ff5a1f]" : "text-[#6e6d68]"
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
