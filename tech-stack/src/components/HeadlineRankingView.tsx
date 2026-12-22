"use client";

import { useRef, useState } from "react";
import { BarChart3, GripVertical, Lock } from "lucide-react";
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
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragStateRef = useRef<{
    id: string;
    startY: number;
    pointerId: number;
  } | null>(null);

  const itemById = new Map(items.map((i) => [i.id, i]));
  const displayIds =
    hasVoted && lockedOrder && lockedOrder.length === items.length
      ? lockedOrder
      : order;

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>, id: string) {
    if (hasVoted || isSubmitting) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      id,
      startY: e.clientY,
      pointerId: e.pointerId,
    };
    setActiveDragId(id);
    setDragOffsetY(0);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const state = dragStateRef.current;
    if (!state || hasVoted || isSubmitting) return;

    const deltaY = e.clientY - state.startY;
    setDragOffsetY(deltaY);

    const currentIdx = order.indexOf(state.id);
    if (currentIdx === -1) return;

    const currentEl = rowRefs.current.get(state.id);
    if (!currentEl) return;

    // Check swap with previous row (moving up)
    if (currentIdx > 0) {
      const prevId = order[currentIdx - 1];
      const prevEl = rowRefs.current.get(prevId);
      if (prevEl) {
        const prevRect = prevEl.getBoundingClientRect();
        const currRect = currentEl.getBoundingClientRect();
        const step = currRect.top - prevRect.top;
        if (deltaY < -(step * 0.5)) {
          setOrder((prev) => {
            const next = [...prev];
            [next[currentIdx - 1], next[currentIdx]] = [
              next[currentIdx],
              next[currentIdx - 1],
            ];
            return next;
          });
          state.startY -= step;
          setDragOffsetY(e.clientY - state.startY);
          return;
        }
      }
    }

    // Check swap with next row (moving down)
    if (currentIdx < order.length - 1) {
      const nextId = order[currentIdx + 1];
      const nextEl = rowRefs.current.get(nextId);
      if (nextEl) {
        const nextRect = nextEl.getBoundingClientRect();
        const currRect = currentEl.getBoundingClientRect();
        const step = nextRect.top - currRect.top;
        if (deltaY > step * 0.5) {
          setOrder((prev) => {
            const next = [...prev];
            [next[currentIdx], next[currentIdx + 1]] = [
              next[currentIdx + 1],
              next[currentIdx],
            ];
            return next;
          });
          state.startY += step;
          setDragOffsetY(e.clientY - state.startY);
        }
      }
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const state = dragStateRef.current;
    if (!state) return;
    if (e.currentTarget.hasPointerCapture(state.pointerId)) {
      e.currentTarget.releasePointerCapture(state.pointerId);
    }
    dragStateRef.current = null;
    setActiveDragId(null);
    setDragOffsetY(0);
  }

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-2.5 px-3 pb-4 sm:px-6">
      <div className="relative space-y-2 select-none">
        {displayIds.map((id, idx) => {
          const item = itemById.get(id);
          if (!item) return null;
          const isTop = idx === 0;
          const isDragging = activeDragId === item.id;

          return (
            <div
              key={item.id}
              ref={(el) => {
                if (el) rowRefs.current.set(item.id, el);
                else rowRefs.current.delete(item.id);
              }}
              onPointerDown={(e) => handlePointerDown(e, item.id)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                transform: isDragging
                  ? `translate3d(0, ${dragOffsetY}px, 0) scale(1.02)`
                  : "translate3d(0, 0, 0) scale(1)",
                opacity: 1,
                touchAction: hasVoted ? "auto" : "none",
              }}
              className={`relative flex items-center gap-2 rounded-2xl border bg-white px-2.5 py-2 sm:gap-3 sm:px-3.5 sm:py-2.5 ${
                isDragging
                  ? "z-30 cursor-grabbing border-[#ff5a1f] shadow-[0_14px_30px_-8px_rgba(20,20,19,0.22)]"
                  : isTop
                    ? "z-0 border-[#ffd8c8] shadow-2xs transition-transform duration-200 ease-out"
                    : "z-0 border-[#e7e5e0] shadow-2xs transition-transform duration-200 ease-out"
              } ${!hasVoted && !isDragging ? "cursor-grab" : ""}`}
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

              {/* 6-dots grip (visible on both mobile and desktop) */}
              {!hasVoted && (
                <GripVertical className="h-4 w-4 shrink-0 text-[#9c9a93]" />
              )}

              {/* Crisp Gmail-style row (large & legible on mobile, aligned on desktop) */}
              <div className="min-w-0 flex-1 py-0.5">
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
