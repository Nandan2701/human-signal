"use client";

import { useMemo, useState } from "react";
import { Check, Plus, Search, UserPlus } from "lucide-react";
import type { ParticipantStatus } from "@/lib/types";

interface ParticipantGateProps {
  participants: ParticipantStatus[];
  onConfirmParticipant: (participant: ParticipantStatus) => void;
  onAddParticipant: (name: string) => Promise<ParticipantStatus>;
}

export function ParticipantGate({
  participants,
  onConfirmParticipant,
  onAddParticipant,
}: ParticipantGateProps) {
  const [selected, setSelected] = useState<ParticipantStatus | null>(null);
  const [query, setQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? participants.filter((p) => p.name.toLowerCase().includes(q))
      : participants;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [participants, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, ParticipantStatus[]>();
    for (const p of filtered) {
      const letter = p.name.charAt(0).toUpperCase() || "#";
      const arr = map.get(letter) ?? [];
      arr.push(p);
      map.set(letter, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#141413]/35 p-0 backdrop-blur-[3px] sm:items-center sm:p-4">
      <div className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[#e7e5e0] bg-[#faf9f6] shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="border-b border-[#e7e5e0] bg-white px-6 pb-4 pt-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#ff5a1f]">
            Before we begin
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[#141413]">
            Choose your name
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#6e6d68]">
            Tap your name from the alphabetical list to enter.
          </p>

          {/* Search */}
          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6d68]" />
            <input
              id="participant-search"
              name="participantSearch"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find your name..."
              className="w-full rounded-xl border border-[#e7e5e0] bg-[#faf9f6] py-2.5 pl-10 pr-4 text-sm text-[#141413] placeholder:text-[#9c9a93] focus:border-[#ff5a1f] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Alphabetical swipeable list */}
        <div className="soft-scroll flex-1 overflow-y-auto px-4 py-3">
          {grouped.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#dedad2] bg-white p-6 text-center">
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
            <div className="space-y-4">
              {grouped.map(([letter, people]) => (
                <div key={letter}>
                  <div className="sticky top-0 z-10 bg-[#faf9f6]/95 px-2 py-1 text-[11px] font-bold uppercase tracking-widest text-[#9c9a93] backdrop-blur-sm">
                    {letter}
                  </div>
                  <div className="mt-1 space-y-1.5">
                    {people.map((person) => {
                      const isSelected = selected?.id === person.id;
                      return (
                        <button
                          key={person.id}
                          type="button"
                          onClick={() => setSelected(person)}
                          className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                            isSelected
                              ? "border-[#ff5a1f] bg-[#fff2ec] text-[#141413] shadow-xs"
                              : "border-[#e7e5e0] bg-white text-[#141413] hover:border-[#d3cfc6]"
                          }`}
                        >
                          <span className="text-[15px] font-medium tracking-[-0.01em]">
                            {person.name}
                          </span>
                          {isSelected && (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#ff5a1f] text-white">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add missing name section */}
          <div className="mt-5 border-t border-[#e7e5e0] pt-4">
            {!showAddForm ? (
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#d5d1c8] bg-white/70 px-4 py-3 text-sm font-medium text-[#6e6d68] transition hover:border-[#ff5a1f] hover:text-[#141413]"
              >
                <Plus className="h-4 w-4 text-[#ff5a1f]" />
                Name not in the list? Add yours
              </button>
            ) : (
              <form
                onSubmit={handleAddSubmit}
                className="rounded-2xl border border-[#e7e5e0] bg-white p-4 shadow-xs"
              >
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6e6d68]">
                  Add your name (saved for next time)
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="new-participant-name"
                    name="newParticipantName"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Enter your name"
                    autoFocus
                    className="flex-1 rounded-xl border border-[#e7e5e0] bg-[#faf9f6] px-3.5 py-2.5 text-sm text-[#141413] placeholder:text-[#9c9a93] focus:border-[#ff5a1f] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={adding || newName.trim().length < 2}
                    className="rounded-xl bg-[#ff5a1f] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#e6480f] disabled:opacity-40"
                  >
                    {adding ? "..." : "Enter"}
                  </button>
                </div>
                {error && (
                  <p className="mt-2 text-xs font-medium text-red-600">{error}</p>
                )}
              </form>
            )}
          </div>
        </div>

        {/* Sticky Footer Submit */}
        <div className="border-t border-[#e7e5e0] bg-white px-6 py-4">
          <button
            type="button"
            disabled={!selected}
            onClick={() => selected && onConfirmParticipant(selected)}
            className="w-full rounded-2xl bg-[#141413] py-3.5 text-[15px] font-semibold text-white transition hover:bg-[#2a2a28] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-35"
          >
            {selected ? `Continue as ${selected.name}` : "Select your name above"}
          </button>
        </div>
      </div>
    </div>
  );
}

