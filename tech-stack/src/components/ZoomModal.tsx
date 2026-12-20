"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import type { VariationItem } from "@/config/experiments";
import { VariationCardContent } from "@/components/VariationCardContent";

interface ZoomModalProps {
  variation: VariationItem | null;
  onClose: () => void;
  onVote?: (variation: VariationItem) => void;
  isSubmitting?: boolean;
}

export function ZoomModal({
  variation,
  onClose,
  onVote,
  isSubmitting = false,
}: ZoomModalProps) {
  useEffect(() => {
    if (!variation) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [variation, onClose]);

  if (!variation) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/45 p-4 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-[#e7e5e0] bg-white p-6 shadow-2xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e7e5e0] pb-4">
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#ff5a1f]">
            {variation.label}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close full view"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e7e5e0] bg-[#faf9f6] text-[#141413] transition hover:bg-[#f0ede6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="py-5">
          <VariationCardContent variation={variation} expanded />
        </div>

        <div className="flex items-center gap-3 border-t border-[#e7e5e0] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl border border-[#e7e5e0] bg-[#faf9f6] py-3 text-sm font-medium text-[#6e6d68] transition hover:bg-[#f0ede6] hover:text-[#141413]"
          >
            Back
          </button>
          {onVote && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onVote(variation)}
              className="flex-[1.5] rounded-2xl bg-[#ff5a1f] py-3 text-sm font-semibold text-white transition hover:bg-[#e6480f] active:scale-[0.99] disabled:opacity-50"
            >
              {isSubmitting ? "Saving..." : "I like this"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

