"use client";

import { useState } from "react";
import { BarChart3, Check, Lock, Maximize2 } from "lucide-react";
import type { VariationId, VariationItem } from "@/config/experiments";
import { VariationCardContent } from "@/components/VariationCardContent";

interface ComparisonGridProps {
  variations: VariationItem[];
  onZoom: (variation: VariationItem) => void;
  onVote: (variation: VariationItem) => void;
  isSubmitting: boolean;
  hasVoted?: boolean;
  userChoice?: VariationId;
  onViewResults?: () => void;
}

export function ComparisonGrid({
  variations,
  onZoom,
  onVote,
  isSubmitting,
  hasVoted = false,
  userChoice,
  onViewResults,
}: ComparisonGridProps) {
  const isMulti = variations.length > 2;
  const [activeTabIdx, setActiveTabIdx] = useState(0);

  function renderFooterButton(variation: VariationItem, compact = false) {
    if (hasVoted) {
      const isChosen = userChoice === variation.id;
      return (
        <div
          className={`flex w-full items-center justify-center gap-1.5 rounded-2xl border py-3 text-xs font-semibold sm:py-3.5 sm:text-sm ${
            isChosen
              ? "border-[#ffd8c8] bg-[#fff2ec] text-[#ff5a1f]"
              : "border-[#e7e5e0] bg-[#f3f1ec] text-[#8a8880]"
          }`}
        >
          {isChosen ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Your pick
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5" />
              Locked
            </>
          )}
        </div>
      );
    }

    return (
      <button
        type="button"
        disabled={isSubmitting}
        onClick={() => onVote(variation)}
        className={`w-full rounded-2xl bg-[#141413] font-semibold tracking-[-0.01em] text-white transition hover:bg-[#ff5a1f] active:scale-[0.98] disabled:opacity-50 ${
          compact
            ? "py-3.5 text-sm"
            : "py-3 text-[13px] sm:py-3.5 sm:text-[15px]"
        }`}
      >
        {isSubmitting ? "Saving..." : "I like this"}
      </button>
    );
  }

  if (isMulti) {
    const activeVariation = variations[activeTabIdx] ?? variations[0];
    return (
      <section className="mx-auto w-full max-w-2xl px-4 pb-10 sm:px-6">
        <div className="mb-4 flex gap-2 overflow-x-auto rounded-2xl border border-[#e7e5e0] bg-white p-1.5">
          {variations.map((v, idx) => {
            const isTabActive = idx === activeTabIdx;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setActiveTabIdx(idx)}
                className={`flex-1 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  isTabActive
                    ? "bg-[#141413] text-white"
                    : "text-[#6e6d68] hover:bg-[#f3f1ec] hover:text-[#141413]"
                }`}
              >
                {v.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col overflow-hidden rounded-3xl border border-[#e7e5e0] bg-white shadow-xs">
          <button
            type="button"
            onClick={() => onZoom(activeVariation)}
            className="group relative flex-1 p-5 text-left transition hover:bg-[#fcfbf9] sm:p-7"
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#ff5a1f]">
                {activeVariation.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#f3f1ec] px-2.5 py-1 text-[11px] font-medium text-[#6e6d68] transition group-hover:text-[#141413]">
                <Maximize2 className="h-3 w-3" />
                Zoom
              </span>
            </div>
            <VariationCardContent variation={activeVariation} />
          </button>

          <div className="border-t border-[#e7e5e0] bg-[#faf9f6] p-4">
            {renderFooterButton(activeVariation, true)}
          </div>
        </div>

        {hasVoted && onViewResults && (
          <button
            type="button"
            onClick={onViewResults}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#141413] py-3.5 text-sm font-semibold text-white transition hover:bg-[#ff5a1f]"
          >
            <BarChart3 className="h-4 w-4" />
            View Live Results
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-4xl px-3 pb-10 sm:px-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-6">
        {variations.map((variation) => {
          const isChosen = hasVoted && userChoice === variation.id;
          return (
            <div
              key={variation.id}
              className={`flex flex-col overflow-hidden rounded-3xl border bg-white shadow-2xs transition ${
                isChosen
                  ? "border-[#ff5a1f]"
                  : "border-[#e7e5e0] hover:border-[#d5d1c7]"
              }`}
            >
              <button
                type="button"
                onClick={() => onZoom(variation)}
                className="group flex flex-1 flex-col p-3.5 text-left transition hover:bg-[#fcfbf9] sm:p-6"
              >
                <div className="mb-3 flex items-center justify-between gap-1 sm:mb-4">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#ff5a1f] sm:text-xs">
                    {variation.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#f3f1ec] text-[#6e6d68] transition group-hover:bg-[#fff2ec] group-hover:text-[#ff5a1f]"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </span>
                </div>

                <div className="flex-1">
                  <VariationCardContent variation={variation} />
                </div>
              </button>

              <div className="border-t border-[#e7e5e0] bg-[#faf9f6] p-2.5 sm:p-4">
                {renderFooterButton(variation)}
              </div>
            </div>
          );
        })}
      </div>

      {hasVoted && onViewResults && (
        <div className="mx-auto mt-5 max-w-md">
          <button
            type="button"
            onClick={onViewResults}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#141413] py-3.5 text-sm font-semibold text-white transition hover:bg-[#ff5a1f] active:scale-[0.99]"
          >
            <BarChart3 className="h-4 w-4" />
            View Live Results
          </button>
        </div>
      )}
    </section>
  );
}
