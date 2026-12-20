"use client";

import { useEffect, useMemo, useState } from "react";
import { UserPlus } from "lucide-react";
import type { ParticipantStatus } from "@/lib/types";

interface ParticipantGateProps {
  participants: ParticipantStatus[];
  onConfirmParticipant: (participant: ParticipantStatus) => void;
  onAddParticipant: (name: string) => Promise<ParticipantStatus>;
  onDismiss: () => void;
  pendingChoiceLabel?: string;
}

export function ParticipantGate({
  participants,
  onConfirmParticipant,
  onAddParticipant,
  onDismiss,
  pendingChoiceLabel,
}: ParticipantGateProps) {
  const [selected, setSelected] = useState<ParticipantStatus | null>(null);
  const [query, setQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onDismiss]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? participants.filter((p) => p.name.toLowerCase().includes(q))
      : participants;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [participants, query]);

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    setError(null);
    try {
      const created = await onAddParticipant(newName.trim());
      onConfirmParticipant(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add name.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/35 p-5 backdrop-blur-[3px]"
      onClick={onDismiss}
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-[390px] flex-col overflow-hidden rounded-[26px] border border-[#e7e5e0] bg-white shadow-[0_22px_55px_-15px_rgba(20,20,19,0.22)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top */}
        <div className="border-b border-[#e7e5e0] bg-[#faf9f6] px-[22px] pb-4 pt-6">
          <h2 className="text-[21px] font-bold tracking-[-0.02em] text-[#141413]">
            {pendingChoiceLabel ? "Check your name to vote" : "Who’s checking in?"}
          </h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-[#6e6d68]">
            {pendingChoiceLabel
              ? `Select your name below to submit your vote for ${pendingChoiceLabel}.`
              : "Tap your name below to enter the comparison."}
          </p>

          <input
            id="participant-search"
            name="participantSearch"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter names..."
            className="mt-3.5 w-full rounded-[13px] border border-[#e7e5e0] bg-white px-3.5 py-2.5 text-sm text-[#141413] placeholder:text-[#9c9a93] focus:border-[#ff5a1f] focus:outline-none"
          />
        </div>

        {/* Clean Alphabetical Directory with Left Accent Bar */}
        <div className="soft-scroll max-h-[300px] flex-1 overflow-y-auto bg-white">
          {filtered.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm text-[#6e6d68]">
                No name matched &ldquo;{query}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setNewName(query);
                  setShowAddForm(true);
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#fff2ec] px-3.5 py-2 text-xs font-semibold text-[#ff5a1f] transition hover:bg-[#ffe5d8]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add &ldquo;{query || "your name"}&rdquo;
              </button>
            </div>
          ) : (
            <div>
              {filtered.map((person) => {
                const isSelected = selected?.id === person.id;
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => setSelected(person)}
                    className={`block w-full border-b border-[#f4f2ec] border-l-4 px-5 py-[13px] text-left text-[15px] transition last:border-b-0 ${
                      isSelected
                        ? "border-l-[#ff5a1f] bg-[#fff6f2] font-bold text-[#141413]"
                        : "border-l-transparent bg-white font-medium text-[#2c2b28] hover:bg-[#faf9f6] hover:text-[#141413]"
                    }`}
                  >
                    {person.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[#e7e5e0] bg-[#faf9f6] px-[22px] pb-5 pt-3.5">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="mb-3 block w-full text-center text-[13px] font-medium text-[#6e6d68] transition hover:text-[#ff5a1f]"
          >
            Not on the list? Add your name
          </button>

          {showAddForm && (
            <form onSubmit={handleAddSubmit} className="mb-3">
              <div className="flex gap-2">
                <input
                  id="new-participant-name"
                  name="newParticipantName"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Your name"
                  autoFocus
                  className="flex-1 rounded-xl border border-[#e7e5e0] bg-white px-3 py-2 text-[13.5px] text-[#141413] placeholder:text-[#9c9a93] focus:border-[#ff5a1f] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={adding || newName.trim().length < 2}
                  className="rounded-xl bg-[#ff5a1f] px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-[#e6480f] disabled:opacity-40"
                >
                  {adding ? "..." : "Save"}
                </button>
              </div>
              {error && (
                <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>
              )}
            </form>
          )}

          <button
            type="button"
            disabled={!selected}
            onClick={() => selected && onConfirmParticipant(selected)}
            className="w-full rounded-[15px] bg-[#141413] py-3.5 text-[14.5px] font-semibold text-white transition hover:bg-[#ff5a1f] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-[#141413]"
          >
            {selected
              ? pendingChoiceLabel
                ? `Vote as ${selected.name}`
                : `Continue as ${selected.name}`
              : "Select your name"}
          </button>
        </div>
      </div>
    </div>
  );
}
