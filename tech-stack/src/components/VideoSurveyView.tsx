"use client";

import { useState } from "react";
import { BarChart3, Check, Lock, ShieldCheck, ThumbsDown, ThumbsUp } from "lucide-react";
import type { VideoSurveyConfig } from "@/config/experiments";

interface VideoSurveyViewProps {
  config: VideoSurveyConfig;
  hasVoted: boolean;
  lockedLiked?: boolean;
  lockedRating?: number;
  isSubmitting: boolean;
  onSubmitVote: (liked: boolean, rating: number) => void;
  onViewResults?: () => void;
}

const ROW_ONE = [1, 2, 3, 4, 5];
const ROW_TWO = [6, 7, 8, 9, 10];

export function VideoSurveyView({
  config,
  hasVoted,
  lockedLiked,
  lockedRating,
  isSubmitting,
  onSubmitVote,
  onViewResults,
}: VideoSurveyViewProps) {
  const [selectedLiked, setSelectedLiked] = useState<boolean | null>(null);
  const [selectedRating, setSelectedRating] = useState<number | null>(null);

  const effectiveLiked = hasVoted ? (lockedLiked ?? null) : selectedLiked;
  const effectiveRating = hasVoted ? (lockedRating ?? null) : selectedRating;

  function handleSelectLiked(value: boolean) {
    if (hasVoted || isSubmitting) return;
    setSelectedLiked(value);
    if (selectedRating !== null) {
      onSubmitVote(value, selectedRating);
    }
  }

  function handleSelectRating(score: number) {
    if (hasVoted || isSubmitting) return;
    setSelectedRating(score);
    if (selectedLiked !== null) {
      onSubmitVote(selectedLiked, score);
    }
  }

  return (
    <section className="mx-auto flex h-[calc(100dvh-64px)] min-h-[600px] w-full max-w-2xl flex-col gap-2 px-4 pb-3 sm:px-6">
      {/* Top 60%: Video Player */}
      <div className="relative flex-[6] min-h-0 overflow-hidden rounded-3xl border border-[#e7e5e0] bg-[#141413] shadow-xs">
        <video
          src={config.videoSrc}
          poster={config.posterSrc}
          controls
          playsInline
          preload="metadata"
          className="h-full w-full object-contain"
        />
      </div>

      {/* Subtle caution line just below the video and above Question 1 */}
      <p className="flex items-center justify-center gap-1.5 px-2 text-center text-[11px] font-medium text-[#6e6d68]">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#16a34a]" />
        <span>{config.anonymousNote}</span>
      </p>

      {/* Middle 20%: Question 1 — Would you download the app after watching this video? (Yes / No side by side) */}
      <div className="flex flex-[2] min-h-0 flex-col justify-center rounded-3xl border border-[#e7e5e0] bg-white px-4 py-2.5 shadow-2xs">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-[-0.015em] text-[#141413] sm:text-base">
            1. {config.likeQuestion}
          </h2>
          {hasVoted && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf3] px-2.5 py-0.5 text-[11px] font-semibold text-[#16a34a]">
              <Lock className="h-3 w-3" />
              Locked
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={hasVoted || isSubmitting}
            onClick={() => handleSelectLiked(true)}
            className={`flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-default sm:py-3 ${
              effectiveLiked === true
                ? "border-[#16a34a] bg-[#ecfdf3] text-[#16a34a]"
                : "border-[#e7e5e0] bg-[#faf9f6] text-[#141413] hover:border-[#141413] hover:bg-white"
            }`}
          >
            {effectiveLiked === true ? (
              <Check className="h-4 w-4" />
            ) : (
              <ThumbsUp className="h-4 w-4" />
            )}
            <span>Yes</span>
          </button>

          <button
            type="button"
            disabled={hasVoted || isSubmitting}
            onClick={() => handleSelectLiked(false)}
            className={`flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-default sm:py-3 ${
              effectiveLiked === false
                ? "border-[#ff5a1f] bg-[#fff2ec] text-[#ff5a1f]"
                : "border-[#e7e5e0] bg-[#faf9f6] text-[#141413] hover:border-[#141413] hover:bg-white"
            }`}
          >
            {effectiveLiked === false ? (
              <Check className="h-4 w-4" />
            ) : (
              <ThumbsDown className="h-4 w-4" />
            )}
            <span>No</span>
          </button>
        </div>
      </div>

      {/* Bottom 20%: Question 2 — Rate 1 to 10 (1-5 row 1, 6-10 row 2) */}
      <div className="flex flex-[2] min-h-0 flex-col justify-center rounded-3xl border border-[#e7e5e0] bg-white px-4 py-2.5 shadow-2xs">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-[-0.015em] text-[#141413] sm:text-base">
            2. {config.ratingQuestion}
          </h2>
          {hasVoted && onViewResults && (
            <button
              type="button"
              onClick={onViewResults}
              className="inline-flex items-center gap-1 rounded-full bg-[#141413] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#ff5a1f]"
            >
              <BarChart3 className="h-3 w-3" />
              Results
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          {[ROW_ONE, ROW_TWO].map((row, rowIdx) => (
            <div key={rowIdx} className="grid grid-cols-5 gap-2">
              {row.map((score) => {
                const isSelected = effectiveRating === score;
                return (
                  <button
                    key={score}
                    type="button"
                    disabled={hasVoted || isSubmitting}
                    onClick={() => handleSelectRating(score)}
                    className={`rounded-xl border py-1.5 text-center font-mono text-sm font-semibold tabular-nums transition active:scale-[0.96] disabled:cursor-default sm:py-2 ${
                      isSelected
                        ? "border-[#ff5a1f] bg-[#ff5a1f] text-white"
                        : "border-[#e7e5e0] bg-[#faf9f6] text-[#141413] hover:border-[#ff5a1f] hover:bg-white"
                    }`}
                  >
                    {score}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

