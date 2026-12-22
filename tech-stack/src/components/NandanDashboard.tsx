"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, Lock, LogOut, RefreshCw } from "lucide-react";
import type { NandanBreakdownPayload } from "@/lib/types";

interface NandanDashboardProps {
  initialData: NandanBreakdownPayload | null;
  initialKey?: string;
}

export function NandanDashboard({
  initialData,
  initialKey,
}: NandanDashboardProps) {
  const [data, setData] = useState<NandanBreakdownPayload | null>(initialData);
  const [keyInput, setKeyInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string>("all");

  // If opened with ?key=..., persist HttpOnly cookie and scrub key from URL bar
  useEffect(() => {
    if (!initialKey) return;
    void (async () => {
      try {
        const res = await fetch(
          `/api/nandan?key=${encodeURIComponent(initialKey)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const fresh = (await res.json()) as NandanBreakdownPayload;
          setData(fresh);
          window.history.replaceState({}, "", "/nandan");
        }
      } catch {
        // Ignore
      }
    })();
  }, [initialKey]);

  const fetchBreakdown = useCallback(
    async (slug?: string) => {
      setRefreshing(true);
      try {
        const params = new URLSearchParams();
        if (slug) params.set("slug", slug);
        const qs = params.toString() ? `?${params.toString()}` : "";
        const res = await fetch(`/api/nandan${qs}`, { cache: "no-store" });
        if (res.status === 401) {
          setData(null);
          return;
        }
        if (res.ok) {
          const json = (await res.json()) as NandanBreakdownPayload;
          setData(json);
        }
      } finally {
        setRefreshing(false);
      }
    },
    []
  );

  // Auto-refresh every 5s when unlocked and tab is visible
  useEffect(() => {
    if (!data) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchBreakdown(data.slug);
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [data, fetchBreakdown]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!keyInput.trim()) return;
    setUnlocking(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/nandan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: keyInput.trim() }),
      });
      const body = await res.json();
      if (!res.ok) {
        setAuthError(body.error ?? "Invalid private key.");
        return;
      }
      setData(body as NandanBreakdownPayload);
      setKeyInput("");
    } catch {
      setAuthError("Network error. Please try again.");
    } finally {
      setUnlocking(false);
    }
  }

  async function handleSignOut() {
    await fetch("/api/nandan", { method: "DELETE" });
    setData(null);
  }

  async function handleResetVote(participantId: string) {
    if (!data) return;
    setRefreshing(true);
    try {
      const res = await fetch("/api/nandan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: data.slug,
          participantIds: [participantId],
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as NandanBreakdownPayload;
        setData(updated);
      }
    } finally {
      setRefreshing(false);
    }
  }

  const filteredParticipants = useMemo(() => {
    if (!data) return [];
    return data.participants.filter((p) => {
      if (filter === "voted") return p.hasVoted;
      if (filter === "pending") return !p.hasVoted;
      if (filter.startsWith("V")) return p.choice === filter;
      return true;
    });
  }, [data, filter]);

  // Locked Gate
  if (!data) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#faf9f6] p-5">
        <div className="w-full max-w-[380px] rounded-[26px] border border-[#e7e5e0] bg-white p-6 shadow-[0_22px_55px_-15px_rgba(20,20,19,0.14)]">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fff2ec] text-[#ff5a1f]">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-[-0.02em] text-[#141413]">
            Private Vote Breakdown
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-[#6e6d68]">
            Enter your private key to see who voted for which variation.
          </p>

          <form onSubmit={handleUnlock} className="mt-5 space-y-3">
            <input
              id="nandan-private-key"
              name="privateKey"
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Enter private key..."
              autoFocus
              className="w-full rounded-2xl border border-[#e7e5e0] bg-[#faf9f6] px-4 py-3 text-sm text-[#141413] placeholder:text-[#9c9a93] focus:border-[#ff5a1f] focus:bg-white focus:outline-none"
            />
            {authError && (
              <p className="text-xs font-medium text-red-600">{authError}</p>
            )}
            <button
              type="submit"
              disabled={unlocking || !keyInput.trim()}
              className="w-full rounded-2xl bg-[#141413] py-3.5 text-sm font-semibold text-white transition hover:bg-[#ff5a1f] disabled:opacity-40"
            >
              {unlocking ? "Checking..." : "Unlock"}
            </button>
          </form>

          <Link
            href="/"
            className="mt-4 block text-center text-xs font-medium text-[#6e6d68] hover:text-[#141413]"
          >
            ← Back to comparison
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[#faf9f6] pb-14">
      <div className="mx-auto max-w-3xl px-4 pt-6 sm:px-6 sm:pt-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:text-[#141413]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Public view
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchBreakdown(data.slug)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141413] transition hover:border-[#ff5a1f]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e5e0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6e6d68] transition hover:text-red-600"
            >
              <LogOut className="h-3.5 w-3.5" />
              Lock
            </button>
          </div>
        </div>

        {/* Header */}
        <div className="mt-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff2ec] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#ff5a1f]">
            <Lock className="h-3 w-3" />
            Nandan Private View
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-[-0.025em] text-[#141413] sm:text-3xl">
            {data.title}
          </h1>
          <p className="mt-1 text-xs text-[#6e6d68]">{data.dateLabel}</p>
        </div>

        {/* Experiment Switcher (when multiple tests exist) */}
        {data.experiments.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {data.experiments.map((exp) => (
              <button
                key={exp.slug}
                type="button"
                onClick={() => {
                  setFilter("all");
                  void fetchBreakdown(exp.slug);
                }}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  exp.slug === data.slug
                    ? "border-[#141413] bg-[#141413] text-white"
                    : "border-[#e7e5e0] bg-white text-[#6e6d68] hover:text-[#141413]"
                }`}
              >
                {exp.title}
              </button>
            ))}
          </div>
        )}

        {/* Quick Totals (or Overall Headline Standings for ranking mode) */}
        {data.mode === "ranking" && data.rankingStats ? (
          <div className="mt-6 space-y-2 rounded-3xl border border-[#e7e5e0] bg-white p-4">
            <div className="flex items-center justify-between pb-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6e6d68]">
                Overall Headline Standings
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#141413]">
                {data.tallies.total} / {data.participants.length} voted
              </span>
            </div>
            {data.rankingStats.items.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#f0ede6] bg-[#faf9f6] px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold ${
                      idx === 0 && data.tallies.total > 0
                        ? "bg-[#ff5a1f] text-white"
                        : "bg-white text-[#141413]"
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span className="truncate font-semibold text-[#141413]">
                    {item.title}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[#6e6d68]">
                  {item.firstPlaceCount} #1 · Avg{" "}
                  {item.averageRank > 0 ? `#${item.averageRank.toFixed(1)}` : "—"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#e7e5e0] bg-white p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6e6d68]">
                Total Voted
              </span>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141413]">
                {data.tallies.total}{" "}
                <span className="text-sm font-normal text-[#6e6d68]">
                  / {data.participants.length}
                </span>
              </p>
            </div>

            {data.variations.map((v) => {
              const count = data.tallies[v.id] ?? 0;
              const pct =
                data.tallies.total > 0
                  ? Math.round((count / data.tallies.total) * 100)
                  : 0;
              return (
                <div
                  key={v.id}
                  className="rounded-2xl border border-[#e7e5e0] bg-white p-4"
                >
                  <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#ff5a1f]">
                    {v.headline ?? v.label}
                  </span>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141413]">
                    {count}{" "}
                    <span className="text-sm font-normal text-[#6e6d68]">
                      ({pct}%)
                    </span>
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Filters */}
        <div className="mt-6 flex flex-wrap gap-2">
          {[
            { id: "all", label: `All (${data.participants.length})` },
            {
              id: "voted",
              label: `Voted (${data.participants.filter((p) => p.hasVoted).length})`,
            },
            {
              id: "pending",
              label: `Not voted (${data.participants.filter((p) => !p.hasVoted).length})`,
            },
            ...(data.mode === "ranking"
              ? []
              : data.variations.map((v) => ({
                  id: v.id,
                  label: v.headline ?? v.label,
                }))),
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === tab.id
                  ? "border-[#ff5a1f] bg-[#fff2ec] text-[#ff5a1f]"
                  : "border-[#e7e5e0] bg-white text-[#6e6d68] hover:text-[#141413]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Individual Vote Breakdown */}
        <div className="mt-4 overflow-hidden rounded-3xl border border-[#e7e5e0] bg-white">
          <ul className="divide-y divide-[#f0ede6]">
            {filteredParticipants.map((p) => {
              const isV1 = p.choice === "V1";
              const formattedTime = p.votedAt
                ? new Date(p.votedAt).toLocaleString("en-IN", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })
                : null;

              const rankingTitleById = new Map(
                (data.rankingItems ?? []).map((item) => [item.id, item.title])
              );

              return (
                <li
                  key={p.id}
                  className="px-5 py-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="block text-[15px] font-semibold text-[#141413]">
                        {p.name}
                      </span>
                      {formattedTime && (
                        <span className="block text-[11px] text-[#8a8880]">
                          {formattedTime}
                        </span>
                      )}
                    </div>

                    {p.hasVoted && p.choice ? (
                      <div className="flex items-center gap-2">
                        {!p.rankingOrder && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold ${
                              isV1
                                ? "bg-[#fff2ec] text-[#ff5a1f]"
                                : "bg-[#ecfdf3] text-[#16a34a]"
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {p.choiceLabel}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleResetVote(p.id)}
                          disabled={refreshing}
                          className="rounded-full border border-[#e7e5e0] bg-[#faf9f6] px-2.5 py-1 text-[11px] font-medium text-[#6e6d68] transition hover:border-red-300 hover:text-red-600 disabled:opacity-40"
                        >
                          Reset
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f3f1ec] px-3 py-1 text-xs font-medium text-[#6e6d68]">
                        <Clock className="h-3.5 w-3.5" />
                        Not voted
                      </span>
                    )}
                  </div>

                  {p.hasVoted && p.rankingOrder && p.rankingOrder.length > 0 && (
                    <ol className="mt-2.5 space-y-1 rounded-2xl border border-[#f0ede6] bg-[#faf9f6] p-3">
                      {p.rankingOrder.map((hid, rankIdx) => (
                        <li
                          key={hid}
                          className="flex items-center gap-2 text-xs text-[#141413]"
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold ${
                              rankIdx === 0
                                ? "bg-[#ff5a1f] text-white"
                                : "bg-white text-[#6e6d68]"
                            }`}
                          >
                            {rankIdx + 1}
                          </span>
                          <span className="truncate font-medium">
                            {rankingTitleById.get(hid) ?? hid}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </main>
  );
}

