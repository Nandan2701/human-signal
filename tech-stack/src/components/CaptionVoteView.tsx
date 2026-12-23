"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, BarChart3, Check, Lock, PenLine, Send } from "lucide-react";
import type { VariationId, VariationItem } from "@/config/experiments";

interface CaptionVoteViewProps {
  imageSrc: string;
  variations: VariationItem[];
  onVote: (variation: VariationItem) => void;
  onSubmitCustom: (suggestion: string) => void;
  isSubmitting: boolean;
  hasVoted: boolean;
  userChoice?: VariationId;
  userCustomSuggestion?: string;
  onViewResults?: () => void;
}

export function CaptionVoteView({
  imageSrc,
  variations,
  onVote,
  onSubmitCustom,
  isSubmitting,
  hasVoted,
  userChoice,
  userCustomSuggestion,
  onViewResults,
}: CaptionVoteViewProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState("");
  const [isCustomFocused, setIsCustomFocused] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);

  const customBoxRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const bringCustomBoxIntoView = () => {
    window.setTimeout(() => {
      customBoxRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 120);
  };

  useEffect(() => {
    if (!isCustomFocused) {
      setKeyboardInset(0);
      return;
    }

    const vv = window.visualViewport;
    const handleViewportChange = () => {
      if (vv) {
        const inset = Math.max(0, window.innerHeight - vv.height);
        setKeyboardInset(inset);
      }
      bringCustomBoxIntoView();
    };

    handleViewportChange();
    vv?.addEventListener("resize", handleViewportChange);
    vv?.addEventListener("scroll", handleViewportChange);
    return () => {
      vv?.removeEventListener("resize", handleViewportChange);
      vv?.removeEventListener("scroll", handleViewportChange);
    };
  }, [isCustomFocused]);

  function handleOpenCustom() {
    if (hasVoted || isSubmitting) return;
    setCustomOpen(true);
    window.setTimeout(() => {
      textareaRef.current?.focus();
      bringCustomBoxIntoView();
    }, 60);
  }

  function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = customText.trim();
    if (trimmed.length < 2 || hasVoted || isSubmitting) return;
    setIsCustomFocused(false);
    onSubmitCustom(trimmed);
  }

  const trimmedLen = customText.trim().length;

  return (
    <section
      className="mx-auto w-full max-w-2xl space-y-3 px-4 transition-[padding] duration-200 sm:px-6"
      style={{
        paddingBottom: isCustomFocused
          ? `${Math.max(keyboardInset + 28, 220)}px`
          : "32px",
      }}
    >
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
          const isChosen =
            hasVoted && !userCustomSuggestion && userChoice === v.id;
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

        {/* 5th Option: Custom Suggestion */}
        {hasVoted && userCustomSuggestion ? (
          <div className="rounded-2xl border border-[#ffd8c8] bg-[#fff2ec] px-4 py-3 sm:px-5 sm:py-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#ff5a1f]">
                Your custom suggestion
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ff5a1f] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                <Check className="h-3 w-3" />
                Submitted
              </span>
            </div>
            <p className="mt-1 text-[14px] font-semibold text-[#141413] sm:text-[15px]">
              {userCustomSuggestion}
            </p>
          </div>
        ) : !hasVoted ? (
          <div
            ref={customBoxRef}
            className={`scroll-mb-64 rounded-2xl border bg-white transition ${
              customOpen || isCustomFocused
                ? "border-[#ff5a1f] p-3.5 shadow-sm sm:p-4"
                : "border-dashed border-[#d5d1c8] shadow-2xs hover:border-[#ff5a1f]"
            }`}
          >
            {!customOpen ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleOpenCustom}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left sm:px-5 sm:py-3.5"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f3f1ec] font-mono text-xs font-bold text-[#6e6d68]">
                    5
                  </span>
                  <span className="text-[14px] font-semibold text-[#6e6d68] sm:text-[15px]">
                    Write your own / custom suggestion…
                  </span>
                </div>
                <PenLine className="h-4 w-4 shrink-0 text-[#9c9a93]" />
              </button>
            ) : (
              <form onSubmit={handleCustomSubmit} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="custom-caption-input"
                    className="flex items-center gap-2 text-xs font-semibold text-[#141413]"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#ff5a1f] font-mono text-[11px] font-bold text-white">
                      5
                    </span>
                    Write your own tweet or suggestion
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomOpen(false);
                      setIsCustomFocused(false);
                    }}
                    className="text-xs font-medium text-[#6e6d68] hover:text-[#141413]"
                  >
                    Cancel
                  </button>
                </div>

                <textarea
                  ref={textareaRef}
                  id="custom-caption-input"
                  rows={2}
                  maxLength={280}
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  onFocus={() => {
                    setIsCustomFocused(true);
                    bringCustomBoxIntoView();
                  }}
                  onBlur={() => setIsCustomFocused(false)}
                  placeholder="Type your own one-liner here..."
                  className="w-full resize-none rounded-xl border border-[#e7e5e0] bg-[#faf9f6] px-3.5 py-2.5 text-[15px] text-[#141413] placeholder:text-[#9c9a93] focus:border-[#ff5a1f] focus:bg-white focus:outline-none"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#8a8880]">
                    {trimmedLen}/280
                  </span>
                  <button
                    type="submit"
                    disabled={trimmedLen < 2 || isSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#141413] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#ff5a1f] active:scale-[0.98] disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {isSubmitting ? "Submitting..." : "Submit"}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}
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

