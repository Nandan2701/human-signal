"use client";

import { useState } from "react";
import { Check, Link2, Menu } from "lucide-react";

interface HeaderBarProps {
  slug: string;
  title: string;
  prompt?: string;
  isAnonymous?: boolean;
  compact?: boolean;
  onOpenMenu: () => void;
  participantName?: string;
  onOpenNameGate?: () => void;
}

export function HeaderBar({
  slug,
  title,
  prompt,
  isAnonymous = false,
  compact = false,
  onOpenMenu,
  participantName,
  onOpenNameGate,
}: HeaderBarProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyLink() {
    try {
      const shareUrl = `${window.location.origin}/test/${slug}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard fallback
    }
  }

  return (
    <header
      className={`mx-auto w-full max-w-4xl px-4 sm:px-6 ${
        compact ? "pb-2 pt-3" : "pb-5 pt-5 sm:pt-8"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#e7e5e0] bg-white text-[#141413] shadow-2xs transition hover:border-[#d2cec5] hover:bg-[#f6f4ef] active:scale-95"
        >
          <Menu className="h-5 w-5 stroke-[1.75]" />
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:border-[#ff5a1f] hover:text-[#141413]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#16a34a]" />
                <span className="text-[#16a34a]">Link copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </>
            )}
          </button>

          {isAnonymous ? (
            <div className="rounded-full border border-[#bbf7d0] bg-[#ecfdf3] px-3 py-1.5 text-xs font-semibold text-[#16a34a]">
              Anonymous Vote
            </div>
          ) : participantName ? (
            onOpenNameGate ? (
              <button
                type="button"
                onClick={onOpenNameGate}
                title="Change name"
                className="rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:border-[#ff5a1f]"
              >
                Hi,{" "}
                <span className="font-semibold text-[#141413]">
                  {participantName}
                </span>
              </button>
            ) : (
              <div className="rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68]">
                Hi,{" "}
                <span className="font-semibold text-[#141413]">
                  {participantName}
                </span>
              </div>
            )
          ) : (
            onOpenNameGate && (
              <button
                type="button"
                onClick={onOpenNameGate}
                className="rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#ff5a1f] transition hover:border-[#ff5a1f] hover:bg-[#fff2ec]"
              >
                Pick name
              </button>
            )
          )}
        </div>
      </div>

      {!compact && (
        <div className="mt-6 text-center sm:mt-8">
          <h1 className="mx-auto max-w-xl text-2xl font-semibold leading-tight tracking-[-0.025em] text-[#141413] sm:text-4xl">
            {title}
          </h1>
          {prompt && (
            <p className="mx-auto mt-2.5 max-w-xl text-[15px] leading-relaxed tracking-[0.005em] text-[#6e6d68] sm:text-base">
              {prompt}
            </p>
          )}
        </div>
      )}
    </header>
  );
}
