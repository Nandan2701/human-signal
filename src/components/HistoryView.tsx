"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Check, Link2 } from "lucide-react";
import type { HistoryExperimentItem } from "@/lib/types";

interface HistoryViewProps {
  history: HistoryExperimentItem[];
  currentSlug: string;
  onBack: () => void;
}

export function HistoryView({
  history,
  currentSlug,
  onBack,
}: HistoryViewProps) {
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  async function handleCopy(e: React.MouseEvent, slug: string) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/test/${slug}`);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <section className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-12 sm:px-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:text-[#141413]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back
      </button>

      <div>
        <h2 className="text-lg font-semibold tracking-[-0.015em] text-[#141413]">
          All Live Tests
        </h2>
        <p className="mt-0.5 text-xs text-[#6e6d68]">
          Every test stays live. Open any tile to vote, inspect variations, or copy its share link.
        </p>
      </div>

      {history.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#dedad2] bg-white p-8 text-center text-sm text-[#6e6d68]">
          No tests found yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {history.map((item) => {
            const isCurrent = item.slug === currentSlug;
            const isCopied = copiedSlug === item.slug;

            return (
              <Link
                key={item.slug}
                href={`/test/${item.slug}`}
                className={`group flex flex-col justify-between rounded-3xl border bg-white p-5 text-left transition hover:border-[#ff5a1f] hover:shadow-xs ${
                  isCurrent ? "border-[#ff5a1f]" : "border-[#e7e5e0]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6e6d68]">
                      {item.dateLabel}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        item.isActive
                          ? "bg-[#fff2ec] text-[#ff5a1f]"
                          : "bg-[#ecfdf3] text-[#16a34a]"
                      }`}
                    >
                      {item.isActive ? "Latest" : "Live"}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold tracking-[-0.015em] text-[#141413] group-hover:text-[#ff5a1f]">
                    {item.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6e6d68]">
                    {item.prompt}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#f0ede6] pt-3 text-xs">
                  <span className="font-mono tabular-nums text-[#141413]">
                    {item.tallies.total}{" "}
                    {item.tallies.total === 1 ? "vote" : "votes"}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => handleCopy(e, item.slug)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#e7e5e0] bg-[#faf9f6] px-2.5 py-1 text-[11px] font-medium text-[#6e6d68] transition hover:border-[#ff5a1f] hover:text-[#141413]"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 text-[#16a34a]" />
                          <span className="text-[#16a34a]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3 w-3" />
                          <span>Copy link</span>
                        </>
                      )}
                    </button>
                    <ArrowUpRight className="h-4 w-4 text-[#6e6d68] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#ff5a1f]" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
