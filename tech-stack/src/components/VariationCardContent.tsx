"use client";

import type { VariationItem } from "@/config/experiments";

interface VariationCardContentProps {
  variation: VariationItem;
  expanded?: boolean;
}

export function VariationCardContent({
  variation,
  expanded = false,
}: VariationCardContentProps) {
  if (variation.kind === "image" && variation.imageSrc) {
    return (
      <div className="flex flex-col gap-3">
        <div className="overflow-hidden rounded-2xl border border-[#e7e5e0] bg-[#faf9f6]">
          <img
            src={variation.imageSrc}
            alt={variation.label}
            className={`w-full object-contain ${
              expanded ? "max-h-[60dvh]" : "aspect-[4/3] sm:aspect-[16/11]"
            }`}
          />
        </div>
        {variation.headline && (
          <p
            className={`font-semibold leading-snug tracking-[-0.015em] text-[#141413] ${
              expanded ? "text-lg" : "text-sm sm:text-base"
            }`}
          >
            {variation.headline}
          </p>
        )}
        {variation.textContent && (
          <p
            className={`leading-[1.65] tracking-[0.005em] text-[#6e6d68] ${
              expanded ? "text-[15px]" : "text-xs sm:text-sm"
            }`}
          >
            {variation.textContent}
          </p>
        )}
      </div>
    );
  }

  if (variation.kind === "color" && variation.colorHex) {
    return (
      <div className="flex flex-col gap-3.5">
        <div
          className={`w-full rounded-2xl border border-[#e7e5e0] shadow-inner ${
            expanded ? "h-48" : "h-28 sm:h-40"
          }`}
          style={{ backgroundColor: variation.colorHex }}
        />
        <div>
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-semibold tracking-[-0.01em] text-[#141413] ${
                expanded ? "text-lg" : "text-sm sm:text-base"
              }`}
            >
              {variation.colorName ?? variation.label}
            </span>
            <span className="font-mono text-xs text-[#6e6d68]">
              {variation.colorHex}
            </span>
          </div>
          {variation.textContent && (
            <p
              className={`mt-2 leading-[1.65] tracking-[0.005em] text-[#6e6d68] ${
                expanded ? "text-[15px]" : "text-xs sm:text-sm"
              }`}
            >
              {variation.textContent}
            </p>
          )}
        </div>
      </div>
    );
  }

  const isMinimalOption =
    !variation.tag &&
    !variation.textContent &&
    !variation.subtext &&
    Boolean(variation.headline);

  if (isMinimalOption && variation.headline) {
    return (
      <div
        className={`flex items-center justify-center text-center ${
          expanded ? "min-h-[160px] py-6" : "min-h-[116px] py-4 sm:min-h-[150px]"
        }`}
      >
        <h3
          className={`font-semibold leading-snug tracking-[-0.02em] text-[#141413] ${
            expanded ? "text-3xl" : "text-lg sm:text-2xl"
          }`}
        >
          {variation.headline}
        </h3>
      </div>
    );
  }

  // Default: Editorial Text / AI Output / Card
  return (
    <div className="flex flex-col gap-3">
      {variation.tag && (
        <span className="inline-flex w-fit rounded-full bg-[#f3f1ec] px-2.5 py-1 text-[11px] font-medium tracking-wide text-[#6e6d68]">
          {variation.tag}
        </span>
      )}
      {variation.headline && (
        <h3
          className={`font-semibold leading-[1.35] tracking-[-0.02em] text-[#141413] ${
            expanded ? "text-2xl" : "text-[15px] sm:text-xl"
          }`}
        >
          {variation.headline}
        </h3>
      )}
      {variation.textContent && (
        <p
          className={`leading-[1.7] tracking-[0.005em] text-[#454440] ${
            expanded ? "text-base" : "text-[13px] sm:text-[15px]"
          }`}
        >
          {variation.textContent}
        </p>
      )}
      {variation.subtext && (
        <p className="pt-1 text-xs leading-relaxed text-[#8a8880]">
          {variation.subtext}
        </p>
      )}
    </div>
  );
}

