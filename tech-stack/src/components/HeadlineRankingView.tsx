"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, BarChart3, GripVertical, Lock } from "lucide-react";
import type { RankingItem } from "@/config/experiments";

interface HeadlineRankingViewProps {
  items: RankingItem[];
  hasVoted: boolean;
  lockedOrder?: string[];
  isSubmitting: boolean;
  onSubmitRanking: (order: string[]) => void;
  onViewResults?: () => void;
}

export function HeadlineRankingView({
  items,
  hasVoted,
  lockedOrder,
  isSubmitting,
  onSubmitRanking,
  onViewResults,
}: HeadlineRankingViewProps) {
  const [order, setOrder] = useState<string[]>(() => items.map((i) => i.id));
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const itemById = new Map(items.map((i) => [i.id, i]));
  const displayIds =
    hasVoted && lockedOrder && lockedOrder.length === items.length
      ? lockedOrder
      : order;

  function moveItem(fromIdx: number, toIdx: number) {
    if (hasVoted || isSubmitting) return;
    if (toIdx < 0 || toIdx >= displayIds.length || fromIdx === toIdx) return;
    setOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  }

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-2 px-3 pb-4 sm:px-6">
      <div className="space-y-1.5">
        {displayIds.map((id, idx) => {
          const item = itemById.get(id);
          if (!item) return null;
          const isTop = idx === 0;
          const isDragging = dragIdx === idx;

          return (
            <div
              key={item.id}
              draggable={!hasVoted && !isSubmitting}
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragIdx !== null && dragIdx !== idx) {
                  moveItem(dragIdx, idx);
                  setDragIdx(idx);
                }
              }}
              onDragEnd={() => setDragIdx(null)}
              className={`flex items-center gap-2 rounded-2xl border bg-white px-2.5 py-1.5 shadow-2xs transition sm:gap-3 sm:px-3 sm:py-2 ${
                isDragging
                  ? "border-[#ff5a1f] bg-[#fff2ec] opacity-85"
                  : isTop
                    ? "border-[#ffd8c8]"
                    : "border-[#e7e5e0]"
              } ${!hasVoted ? "cursor-grab active:cursor-grabbing" : ""}`}
            >
              {/* Rank badge */}
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums sm:h-7 sm:w-7 ${
                  isTop
                    ? "bg-[#ff5a1f] text-white"
                    : "bg-[#f3f1ec] text-[#141413]"
                }`}
              >
                {idx + 1}
              </span>

              {/* Drag grip */}
              {!hasVoted && (
                <GripVertical className="hidden h-4 w-4 shrink-0 text-[#b5b2aa] sm:block" />
              )}

              {/* Screenshot */}
              <div className="min-w-0 flex-1 overflow-hidden rounded-lg border border-[#f0ede6] bg-white">
                <img
                  src={item.imageSrc}
                  alt={item.title}
                  draggable={false}
                  className="h-8 w-full object-cover object-left sm:h-10"
                />
              </div>

              {/* Up / Down controls */}
              {!hasVoted && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0 || isSubmitting}
                    onClick={() => moveItem(idx, idx - 1)}
                    aria-label={`Move ${item.label} up`}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#e7e5e0] bg-[#faf9f6] text-[#141413] transition hover:border-[#ff5a1f] hover:text-[#ff5a1f] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === displayIds.length - 1 || isSubmitting}
                    onClick={() => moveItem(idx, idx + 1)}
                    aria-label={`Move ${item.label} down`}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#e7e5e0] bg-[#faf9f6] text-[#141413] transition hover:border-[#ff5a1f] hover:text-[#ff5a1f] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Submit or Locked Footer */}
      {hasVoted ? (
        <div className="mt-1 flex items-center justify-between gap-3 rounded-2xl border border-[#e7e5e0] bg-white px-4 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16a34a]">
            <Lock className="h-3.5 w-3.5" />
            Your ranking is locked
          </span>
          {onViewResults && (
            <button
              type="button"
              onClick={onViewResults}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#141413] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#ff5a1f]"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              View Results
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => onSubmitRanking(displayIds)}
          className="mt-1 w-full rounded-2xl bg-[#141413] py-3 text-sm font-semibold text-white transition hover:bg-[#ff5a1f] active:scale-[0.99] disabled:opacity-50"
        >
          {isSubmitting ? "Submitting..." : "Submit Ranking"}
        </button>
      )}
    </section>
  );
}

