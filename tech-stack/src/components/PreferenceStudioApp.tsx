"use client";

import { useCallback, useEffect, useState } from "react";
import type { VariationItem } from "@/config/experiments";
import type {
  ActiveExperimentPayload,
  HistoryExperimentItem,
  ParticipantStatus,
} from "@/lib/types";
import { HeaderBar } from "@/components/HeaderBar";
import {
  NavigationDrawer,
  type DrawerTab,
} from "@/components/NavigationDrawer";
import { ParticipantGate } from "@/components/ParticipantGate";
import { ComparisonGrid } from "@/components/ComparisonGrid";
import { ZoomModal } from "@/components/ZoomModal";
import { ResultsView } from "@/components/ResultsView";
import { ParticipantsView } from "@/components/ParticipantsView";
import { HistoryView } from "@/components/HistoryView";

interface PreferenceStudioAppProps {
  initialData: ActiveExperimentPayload;
}

export function PreferenceStudioApp({ initialData }: PreferenceStudioAppProps) {
  const [data, setData] = useState<ActiveExperimentPayload>(initialData);
  const [currentParticipant, setCurrentParticipant] =
    useState<ParticipantStatus | null>(null);
  const [gateHydrated, setGateHydrated] = useState(false);
  const [gateDismissed, setGateDismissed] = useState(false);
  const [gateReopened, setGateReopened] = useState(false);
  const [pendingVoteVariation, setPendingVoteVariation] =
    useState<VariationItem | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeView, setActiveView] = useState<"compare" | DrawerTab>("compare");
  const [zoomedVariation, setZoomedVariation] = useState<VariationItem | null>(
    null
  );
  const [isSubmittingVote, setIsSubmittingVote] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);

  const [history, setHistory] = useState<HistoryExperimentItem[]>([]);

  const storageKey = `hbs_participant_${data.slug}`;
  const globalNameKey = "hbs_last_participant_name";

  const refreshState = useCallback(
    async (participantId?: string, autoOpenResults = false) => {
      try {
        const params = new URLSearchParams({ slug: data.slug });
        if (participantId) params.set("participantId", participantId);
        const res = await fetch(`/api/experiment?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const fresh = (await res.json()) as ActiveExperimentPayload;
        setData(fresh);
        if (autoOpenResults && fresh.hasCurrentUserVoted) {
          setActiveView("results");
        }
      } catch {
        // Silent network retry on next interval
      }
    },
    [data.slug]
  );

  // Hydrate saved participant on mount (supports ?reset=1 to clear local choice)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("reset") === "1") {
      window.localStorage.removeItem(storageKey);
      window.localStorage.removeItem(globalNameKey);
      window.history.replaceState({}, "", window.location.pathname);
      setGateHydrated(true);
      return;
    }

    const savedId = window.localStorage.getItem(storageKey);
    const savedName = window.localStorage.getItem(globalNameKey);

    const match =
      (savedId
        ? initialData.participants.find((p) => p.id === savedId)
        : undefined) ??
      (savedName
        ? initialData.participants.find(
            (p) => p.name.toLowerCase() === savedName.toLowerCase()
          )
        : undefined);

    if (match) {
      window.localStorage.setItem(storageKey, match.id);
      setCurrentParticipant(match);
      void refreshState(match.id, true);
    }
    setGateHydrated(true);
  }, [initialData.participants, refreshState, storageKey]);

  // Live refresh every 5s when viewing Results or Participants
  useEffect(() => {
    if (!currentParticipant) return;
    if (activeView !== "results" && activeView !== "participants") return;

    const timer = window.setInterval(() => {
      void refreshState(currentParticipant.id, false);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeView, currentParticipant, refreshState]);

  async function submitVoteForParticipant(
    participant: ParticipantStatus,
    variation: VariationItem
  ) {
    if (isSubmittingVote) return;
    setIsSubmittingVote(true);
    setVoteError(null);

    try {
      const res = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: data.slug,
          participantId: participant.id,
          choice: variation.id,
        }),
      });
      const body = await res.json();

      if (!res.ok) {
        setVoteError(body.error ?? "Could not record vote.");
        if (res.status === 409) {
          await refreshState(participant.id, true);
          setActiveView("results");
        }
        return;
      }

      setData((prev) => ({
        ...prev,
        hasCurrentUserVoted: true,
        currentUserChoice: variation.id,
        tallies: body.tallies,
        participants: prev.participants.map((p) =>
          p.id === participant.id ? { ...p, hasVoted: true } : p
        ),
      }));
      setZoomedVariation(null);
      setPendingVoteVariation(null);
      setActiveView("results");
    } catch {
      setVoteError("Network error while saving your vote. Please try again.");
    } finally {
      setIsSubmittingVote(false);
    }
  }

  async function handleAddParticipant(name: string): Promise<ParticipantStatus> {
    const res = await fetch("/api/participants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, slug: data.slug }),
    });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(body.error ?? "Failed to add participant.");
    }
    setData((prev) => ({
      ...prev,
      participants: body.participants,
    }));
    return body.participant as ParticipantStatus;
  }

  function handleConfirmParticipant(participant: ParticipantStatus) {
    window.localStorage.setItem(storageKey, participant.id);
    window.localStorage.setItem(globalNameKey, participant.name);
    setCurrentParticipant(participant);
    setGateDismissed(false);
    setGateReopened(false);

    if (participant.hasVoted) {
      setPendingVoteVariation(null);
      void refreshState(participant.id, true);
      setActiveView("results");
      return;
    }

    if (pendingVoteVariation) {
      const target = pendingVoteVariation;
      setPendingVoteVariation(null);
      void submitVoteForParticipant(participant, target);
    }
  }

  async function handleVote(variation: VariationItem) {
    if (isSubmittingVote || data.hasCurrentUserVoted) return;

    // If they haven't selected their name yet, ask them to check their name first
    if (!currentParticipant) {
      setZoomedVariation(null);
      setPendingVoteVariation(variation);
      setGateDismissed(false);
      return;
    }

    await submitVoteForParticipant(currentParticipant, variation);
  }

  async function handleSelectDrawerTab(tab: DrawerTab) {
    if (tab === "history") {
      try {
        const res = await fetch("/api/history", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          setHistory(json.history ?? []);
        }
      } catch {
        // Ignore transient failure
      }
    }
    if (currentParticipant && (tab === "results" || tab === "participants")) {
      void refreshState(currentParticipant.id, false);
    }
    setActiveView(tab);
  }

  const showGate =
    gateHydrated &&
    ((!currentParticipant && (!gateDismissed || Boolean(pendingVoteVariation))) ||
      (Boolean(currentParticipant) && !gateDismissed && !data.hasCurrentUserVoted && gateReopened));

  const effectiveView =
    activeView === "results" && !data.hasCurrentUserVoted ? "compare" : activeView;

  return (
    <main className="min-h-dvh bg-[#faf9f6]">
      <HeaderBar
        slug={data.slug}
        title={data.title}
        prompt={data.prompt}
        onOpenMenu={() => setDrawerOpen(true)}
        participantName={currentParticipant?.name}
        onOpenNameGate={
          !data.hasCurrentUserVoted
            ? () => {
                setGateDismissed(false);
                setGateReopened(true);
              }
            : undefined
        }
      />

      {voteError && (
        <div className="mx-auto mb-4 max-w-2xl px-4 sm:px-6">
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-center text-xs font-medium text-red-700">
            {voteError}
          </div>
        </div>
      )}

      {effectiveView === "compare" && (
        <ComparisonGrid
          variations={data.variations}
          onZoom={(v) => setZoomedVariation(v)}
          onVote={handleVote}
          isSubmitting={isSubmittingVote}
          hasVoted={data.hasCurrentUserVoted}
          userChoice={data.currentUserChoice}
          onViewResults={
            data.hasCurrentUserVoted
              ? () => setActiveView("results")
              : undefined
          }
        />
      )}

      {effectiveView === "results" &&
        data.hasCurrentUserVoted &&
        data.tallies && (
          <ResultsView
            slug={data.slug}
            title={data.title}
            prompt={data.prompt}
            dateLabel={data.dateLabel}
            variations={data.variations}
            tallies={data.tallies}
            onBackToCompare={() => setActiveView("compare")}
          />
        )}

      {effectiveView === "participants" && (
        <ParticipantsView
          participants={data.participants}
          onBack={() =>
            setActiveView(data.hasCurrentUserVoted ? "results" : "compare")
          }
        />
      )}

      {effectiveView === "history" && (
        <HistoryView
          history={history}
          currentSlug={data.slug}
          onBack={() =>
            setActiveView(data.hasCurrentUserVoted ? "results" : "compare")
          }
        />
      )}

      <NavigationDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        hasVoted={data.hasCurrentUserVoted}
        activeView={effectiveView}
        onSelectTab={handleSelectDrawerTab}
      />

      <ZoomModal
        variation={zoomedVariation}
        onClose={() => setZoomedVariation(null)}
        onVote={!data.hasCurrentUserVoted ? handleVote : undefined}
        isSubmitting={isSubmittingVote}
      />

      {showGate && (
        <ParticipantGate
          participants={data.participants}
          onConfirmParticipant={handleConfirmParticipant}
          onAddParticipant={handleAddParticipant}
          onDismiss={() => {
            setGateDismissed(true);
            setGateReopened(false);
            setPendingVoteVariation(null);
          }}
          pendingChoiceLabel={pendingVoteVariation?.label}
        />
      )}
    </main>
  );
}
