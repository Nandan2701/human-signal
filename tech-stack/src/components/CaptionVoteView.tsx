"use client";

import { ArrowRight, BarChart3, Check, Lock } from "lucide-react";
import type { VariationId, VariationItem } from "@/config/experiments";

interface CaptionVoteViewProps {
  imageSrc: string;
  variations: VariationItem[];
  onVote: (variation: VariationItem) => void;
  isSubmitting: boolean;
  hasVoted: boolean;
  userChoice?: VariationId;
  onViewResults?: () => void;
}

export function CaptionVoteView({
  imageSrc,
  variations,
  onVote,
  isSubmitting,
  hasVoted,
  userChoice,
  onViewResults,
}: CaptionVoteViewProps) {
  return (
    <section className="mx-auto w-full max-w-2xl space-y-3 px-4 pb-8 sm:px-6">
      {/* Image Card */}
      <div className="overflow-hidden rounded-3xl border border-[#e7e5e0] bg-white p-2 shadow-2xs">
        <img
          src={imageSrc}
          alt="Cold DM tips screenshot"
          className="mx-auto max-h-[38dvh] w-full rounded-2xl object-contain"
        />
      </div>

      {/* 4 Tap-to-Vote One-Liner Options */}
      <div className="space-y-2">
        {variations.map((v, idx) => {
          const isChosen = hasVoted && userChoice === v.id;
          return (
            <button
              key={v.id}
              type="button"
              disabled={hasVoted || isSubmitting}
              onClick={() => onVote(v)}
              className={`group flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition active:scale-[0.99] disabled:cursor-default sm:px-5 sm:py-3.5 ${
                isChosen
                  ? "border-[#ffd8c8] bg-[#fff2ec]"
                  : hasVoted
                    ? "border-[#e7e5e0] bg-[#f7f6f2] opacity-75"
                    : "border-[#e7e5e0] bg-white shadow-2xs hover:border-[#ff5a1f] hover:bg-[#fffaf7]"
              }`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                    isChosen
                      ? "bg-[#ff5a1f] text-white"
                      : "bg-[#f3f1ec] text-[#6e6d68] group-hover:bg-[#fff2ec] group-hover:text-[#ff5a1f]"
                  }`}
                >
                  {idx + 1}
                </span>
                <p className="whitespace-pre-line text-[14px] font-semibold leading-snug tracking-[-0.01em] text-[#141413] sm:text-[15px]">
                  {v.headline}
                </p>
              </div>

              <span className="shrink-0">
                {isChosen ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ff5a1f] px-2.5 py-1 text-[11px] font-semibold text-white">
                    <Check className="h-3 w-3" />
                    Picked
                  </span>
                ) : hasVoted ? (
                  <Lock className="h-4 w-4 text-[#b5b2aa]" />
                ) : (
                  <ArrowRight className="h-4 w-4 text-[#9c9a93] transition group-hover:translate-x-0.5 group-hover:text-[#ff5a1f]" />
                )}
              </span>
            </button>
          );
        })}
      </div>

      {hasVoted && onViewResults && (
        <button
          type="button"
          onClick={onViewResults}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#141413] py-3.5 text-sm font-semibold text-white transition hover:bg-[#ff5a1f]"
        >
          <BarChart3 className="h-4 w-4" />
          View Results
        </button>
      )}
    </section>
  );
}

