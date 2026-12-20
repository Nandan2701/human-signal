"use client";

import { ArrowLeft, CheckCircle2, Clock } from "lucide-react";
import type { ParticipantStatus } from "@/lib/types";

interface ParticipantsViewProps {
  participants: ParticipantStatus[];
  onBack: () => void;
}

export function ParticipantsView({
  participants,
  onBack,
}: ParticipantsViewProps) {
  const sorted = [...participants].sort((a, b) => a.name.localeCompare(b.name));
  const votedCount = sorted.filter((p) => p.hasVoted).length;

  return (
    <section className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-12 sm:px-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:text-[#141413]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>

        <span className="font-mono text-xs font-semibold tabular-nums text-[#141413]">
          {votedCount} / {sorted.length} voted
        </span>
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#e7e5e0] bg-white">
        <div className="border-b border-[#f0ede6] px-5 py-4">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[#141413]">
            Participants
          </h2>
          <p className="mt-0.5 text-xs text-[#6e6d68]">
            Shows who has voted and who hasn&apos;t. Individual choices stay private.
          </p>
        </div>

        <ul className="divide-y divide-[#f0ede6]">
          {sorted.map((person) => (
            <li
              key={person.id}
              className="flex items-center justify-between px-5 py-3.5"
            >
              <span className="text-[15px] font-medium text-[#141413]">
                {person.name}
              </span>

              {person.hasVoted ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf3] px-3 py-1 text-xs font-semibold text-[#16a34a]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Voted
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f3f1ec] px-3 py-1 text-xs font-medium text-[#6e6d68]">
                  <Clock className="h-3.5 w-3.5" />
                  Not voted
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

