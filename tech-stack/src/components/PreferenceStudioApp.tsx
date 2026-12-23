"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { VariationItem } from "@/config/experiments";
import type {
  ActiveExperimentPayload,
  HistoryExperimentItem,
  ParticipantStatus,
  VoteTallies,
} from "@/lib/types";
import { HeaderBar } from "@/components/HeaderBar";
import {
  NavigationDrawer,
  type DrawerTab,
} from "@/components/NavigationDrawer";
import { ParticipantGate } from "@/components/ParticipantGate";
import { ComparisonGrid } from "@/components/ComparisonGrid";
import { VideoSurveyView } from "@/components/VideoSurveyView";
import { VideoResultsView } from "@/components/VideoResultsView";
import { HeadlineRankingView } from "@/components/HeadlineRankingView";
import { HeadlineResultsView } from "@/components/HeadlineResultsView";
import { CaptionVoteView } from "@/components/CaptionVoteView";
import { CaptionResultsView } from "@/components/CaptionResultsView";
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
  const [pendingVideoVote, setPendingVideoVote] = useState<{
    liked: boolean;
    rating: number;
  } | null>(null);
  const [pendingRankingOrder, setPendingRankingOrder] = useState<
    string[] | null
  >(null);
  const [pendingCustomSuggestion, setPendingCustomSuggestion] = useState<
    string | null
  >(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeView, setActiveView] = useState<"compare" | DrawerTab>("compare");
  const [zoomedVariation, setZoomedVariation] = useState<VariationItem | null>(
    null
  );
  const [isSubmittingVote, setIsSubmittingVote] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);

  const [history, setHistory] = useState<HistoryExperimentItem[]>([]);

  const storageKey = `hbs_participant_${data.slug}`;
  const votedStorageKey = `hbs_voted_${data.slug}`;
  const globalNameKey = "hbs_last_participant_name";
  const isVideoSurvey = data.mode === "video-survey" && Boolean(data.videoSurvey);
  const isRanking =
    data.mode === "ranking" && Boolean(data.rankingItems?.length);
  const isImageCaption =
    data.mode === "image-caption" && Boolean(data.imageSrc);
  const inFlightSyncRef = useRef<Promise<ActiveExperimentPayload | null> | null>(
    null
  );

  const refreshState = useCallback(
    async (participantId?: string, autoOpenResults = false) => {
      const task = (async () => {
        try {
          const params = new URLSearchParams({ slug: data.slug });
          if (participantId && !participantId.startsWith("seed:")) {
            params.set("participantId", participantId);
          }
          const res = await fetch(`/api/experiment?${params.toString()}`, {
            cache: "no-store",
          });
          if (!res.ok) return null;
          const fresh = (await res.json()) as ActiveExperimentPayload;
          setData((prev) => ({
            ...fresh,
            // Preserve optimistic local vote if server response was already queued
            hasCurrentUserVoted:
              prev.hasCurrentUserVoted || fresh.hasCurrentUserVoted,
            currentUserChoice:
              prev.currentUserChoice ?? fresh.currentUserChoice,
            currentUserLiked:
              prev.currentUserLiked ?? fresh.currentUserLiked,
            currentUserRating:
              prev.currentUserRating ?? fresh.currentUserRating,
            currentUserRanking:
              prev.currentUserRanking ?? fresh.currentUserRanking,
            currentUserCustomSuggestion:
              prev.currentUserCustomSuggestion ??
              fresh.currentUserCustomSuggestion,
            customSuggestions:
              fresh.customSuggestions ?? prev.customSuggestions,
            tallies: fresh.tallies ?? prev.tallies,
            videoStats: fresh.videoStats ?? prev.videoStats,
            rankingStats: fresh.rankingStats ?? prev.rankingStats,
          }));

          setCurrentParticipant((prev) => {
            if (!prev) return null;
            const upgraded =
              fresh.participants.find((p) => p.id === prev.id) ??
              fresh.participants.find(
                (p) => p.name.toLowerCase() === prev.name.toLowerCase()
              );
            if (upgraded) {
              window.localStorage.setItem(storageKey, upgraded.id);
              return upgraded;
            }
            return prev;
          });

          if (autoOpenResults && fresh.hasCurrentUserVoted) {
            setActiveView("results");
          }
          return fresh;
        } catch {
          return null;
        }
      })();

      inFlightSyncRef.current = task;
      return task;
    },
    [data.slug, storageKey]
  );

  // If this browser already cast a vote, skip the pop-up on refresh and go straight to Results.
  // Otherwise, open the name picker pop-up on every visit.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("reset") === "1") {
      window.localStorage.removeItem(storageKey);
      window.localStorage.removeItem(votedStorageKey);
      window.localStorage.removeItem(globalNameKey);
      window.history.replaceState({}, "", window.location.pathname);
      setGateHydrated(true);
      void refreshState(undefined, false);
      return;
    }

    const savedId = window.localStorage.getItem(storageKey);
    const savedName = window.localStorage.getItem(globalNameKey);
    const hasLocalVotedFlag = window.localStorage.getItem(votedStorageKey) === "1";

    const match =
      (savedId && !savedId.startsWith("seed:")
        ? initialData.participants.find((p) => p.id === savedId)
        : undefined) ??
      (savedName
        ? initialData.participants.find(
            (p) => p.name.toLowerCase() === savedName.toLowerCase()
          )
        : undefined);

    if (savedId && !savedId.startsWith("seed:")) {
      if (hasLocalVotedFlag && match) {
        setCurrentParticipant(match);
        setGateHydrated(true);
      }
      void refreshState(savedId, true).then((fresh) => {
        if (fresh?.hasCurrentUserVoted) {
          window.localStorage.setItem(votedStorageKey, "1");
          const matched =
            fresh.participants.find((p) => p.id === savedId) ?? match;
          if (matched) {
            setCurrentParticipant(matched);
          }
          setActiveView("results");
        } else {
          window.localStorage.removeItem(votedStorageKey);
          setCurrentParticipant(null);
        }
        setGateHydrated(true);
      });
      return;
    }

    setGateHydrated(true);
    void refreshState(undefined, false);
  }, [initialData.participants, refreshState, storageKey, votedStorageKey]);

  // Live refresh every 6s only while tab is visible and viewing Results or Participants
  useEffect(() => {
    if (!currentParticipant) return;
    if (activeView !== "results" && activeView !== "participants") return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshState(currentParticipant.id, false);
      }
    }, 6000);
    return () => window.clearInterval(timer);
  }, [activeView, currentParticipant, refreshState]);

  async function submitVoteForParticipant(
    participant: ParticipantStatus,
    variation: VariationItem
  ) {
    if (isSubmittingVote) return;
    setIsSubmittingVote(true);
    setVoteError(null);

    // 0ms Optimistic UI transition
    const previousState = data;
    const optimisticTallies: VoteTallies = {
      V1: (data.tallies?.V1 ?? 0) + (variation.id === "V1" ? 1 : 0),
      V2: (data.tallies?.V2 ?? 0) + (variation.id === "V2" ? 1 : 0),
      V3: (data.tallies?.V3 ?? 0) + (variation.id === "V3" ? 1 : 0),
      V4: (data.tallies?.V4 ?? 0) + (variation.id === "V4" ? 1 : 0),
      total: (data.tallies?.total ?? 0) + 1,
    };

    setData((prev) => ({
      ...prev,
      hasCurrentUserVoted: true,
      currentUserChoice: variation.id,
      tallies: optimisticTallies,
      participants: prev.participants.map((p) =>
        p.name.toLowerCase() === participant.name.toLowerCase()
          ? { ...p, hasVoted: true }
          : p
      ),
    }));
    setZoomedVariation(null);
    setPendingVoteVariation(null);
    setActiveView("results");

    try {
      // Ensure we have the real Supabase UUID if user clicked before background sync finished
      let resolvedId = participant.id;
      if (resolvedId.startsWith("seed:")) {
        const fresh = await (inFlightSyncRef.current ??
          refreshState(undefined, false));
        const realMatch = fresh?.participants.find(
          (p) => p.name.toLowerCase() === participant.name.toLowerCase()
        );
        if (realMatch) {
          resolvedId = realMatch.id;
          window.localStorage.setItem(storageKey, realMatch.id);
          setCurrentParticipant({ ...realMatch, hasVoted: true });
        }
      }

      const res = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          slug: data.slug,
          participantId: resolvedId,
          choice: variation.id,
        }),
      });
      const body = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          await refreshState(resolvedId, true);
          return;
        }
        setData(previousState);
        setActiveView("compare");
        setVoteError(body.error ?? "Could not record vote.");
        return;
      }

      // Reconcile with authoritative server tallies
      window.localStorage.setItem(votedStorageKey, "1");
      setData((prev) => ({
        ...prev,
        tallies: body.tallies,
      }));
    } catch {
      setData(previousState);
      setActiveView("compare");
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
    if (!participant.id.startsWith("seed:")) {
      window.localStorage.setItem(storageKey, participant.id);
    }
    window.localStorage.setItem(globalNameKey, participant.name);
    setCurrentParticipant(participant);
    setGateDismissed(false);
    setGateReopened(false);

    if (participant.hasVoted) {
      window.localStorage.setItem(votedStorageKey, "1");
      setPendingVoteVariation(null);
      setPendingVideoVote(null);
      setPendingRankingOrder(null);
      setPendingCustomSuggestion(null);
      void refreshState(participant.id, true);
      setActiveView("results");
      return;
    }

    if (pendingCustomSuggestion) {
      const targetText = pendingCustomSuggestion;
      setPendingCustomSuggestion(null);
      void submitCustomSuggestionForParticipant(participant, targetText);
      return;
    }

    if (pendingRankingOrder) {
      const targetOrder = pendingRankingOrder;
      setPendingRankingOrder(null);
      void submitRankingForParticipant(participant, targetOrder);
      return;
    }

    if (pendingVideoVote) {
      const target = pendingVideoVote;
      setPendingVideoVote(null);
      void submitVideoVoteForParticipant(participant, target.liked, target.rating);
      return;
    }

    if (pendingVoteVariation) {
      const target = pendingVoteVariation;
      setPendingVoteVariation(null);
      void submitVoteForParticipant(participant, target);
    } else if (!participant.id.startsWith("seed:")) {
      void refreshState(participant.id, true);
    }
  }

  async function handleVote(variation: VariationItem) {
    if (isSubmittingVote || data.hasCurrentUserVoted) return;

    if (!currentParticipant) {
      setZoomedVariation(null);
      setPendingVoteVariation(variation);
      setGateDismissed(false);
      return;
    }

    await submitVoteForParticipant(currentParticipant, variation);
  }

  async function submitVideoVoteForParticipant(
    participant: ParticipantStatus,
    liked: boolean,
    rating: number
  ) {
    if (isSubmittingVote || data.hasCurrentUserVoted) return;
    setIsSubmittingVote(true);
    setVoteError(null);

    const previousState = data;
    const prevStats = data.videoStats ?? {
      totalVotes: 0,
      yesCount: 0,
      noCount: 0,
      averageRating: 0,
      ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 },
    };
    const nextTotal = prevStats.totalVotes + 1;
    const nextAvg =
      Math.round(
        ((prevStats.averageRating * prevStats.totalVotes + rating) / nextTotal) *
          10
      ) / 10;

    setData((prev) => ({
      ...prev,
      hasCurrentUserVoted: true,
      currentUserChoice: liked ? "V1" : "V2",
      currentUserLiked: liked,
      currentUserRating: rating,
      participants: prev.participants.map((p) =>
        p.name.toLowerCase() === participant.name.toLowerCase()
          ? { ...p, hasVoted: true }
          : p
      ),
      videoStats: {
        totalVotes: nextTotal,
        yesCount: prevStats.yesCount + (liked ? 1 : 0),
        noCount: prevStats.noCount + (liked ? 0 : 1),
        averageRating: nextAvg,
        ratingDistribution: {
          ...prevStats.ratingDistribution,
          [rating]: (prevStats.ratingDistribution[rating] ?? 0) + 1,
        },
      },
    }));
    setPendingVideoVote(null);
    setActiveView("results");

    try {
      let resolvedId = participant.id;
      if (resolvedId.startsWith("seed:")) {
        const fresh = await (inFlightSyncRef.current ??
          refreshState(undefined, false));
        const realMatch = fresh?.participants.find(
          (p) => p.name.toLowerCase() === participant.name.toLowerCase()
        );
        if (realMatch) {
          resolvedId = realMatch.id;
          window.localStorage.setItem(storageKey, realMatch.id);
          setCurrentParticipant({ ...realMatch, hasVoted: true });
        }
      }

      const res = await fetch("/api/video-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          slug: data.slug,
          participantId: resolvedId,
          liked,
          rating,
        }),
      });
      const body = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          await refreshState(resolvedId, true);
          return;
        }
        setData(previousState);
        setActiveView("compare");
        setVoteError(body.error ?? "Could not record vote.");
        return;
      }

      window.localStorage.setItem(votedStorageKey, "1");
      setData((prev) => ({
        ...prev,
        tallies: body.tallies,
        videoStats: body.videoStats,
      }));
    } catch {
      setData(previousState);
      setActiveView("compare");
      setVoteError("Network error while saving your vote. Please try again.");
    } finally {
      setIsSubmittingVote(false);
    }
  }

  async function handleSubmitVideoVote(liked: boolean, rating: number) {
    if (isSubmittingVote || data.hasCurrentUserVoted) return;

    if (!currentParticipant) {
      setPendingVideoVote({ liked, rating });
      setGateDismissed(false);
      return;
    }

    await submitVideoVoteForParticipant(currentParticipant, liked, rating);
  }

  async function submitRankingForParticipant(
    participant: ParticipantStatus,
    order: string[]
  ) {
    if (isSubmittingVote || data.hasCurrentUserVoted) return;
    setIsSubmittingVote(true);
    setVoteError(null);

    const previousState = data;
    const items = data.rankingItems ?? [];
    const optimisticItems = order
      .map((id, idx) => {
        const item = items.find((i) => i.id === id);
        if (!item) return null;
        return {
          id: item.id,
          label: item.label,
          title: item.title,
          imageSrc: item.imageSrc,
          firstPlaceCount: idx === 0 ? 1 : 0,
          averageRank: idx + 1,
          score: items.length - idx,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    setData((prev) => ({
      ...prev,
      hasCurrentUserVoted: true,
      currentUserChoice: "V1",
      currentUserRanking: order,
      participants: prev.participants.map((p) =>
        p.name.toLowerCase() === participant.name.toLowerCase()
          ? { ...p, hasVoted: true }
          : p
      ),
      rankingStats: prev.rankingStats ?? {
        totalVotes: 1,
        items: optimisticItems,
      },
    }));
    setPendingRankingOrder(null);
    setActiveView("results");

    try {
      let resolvedId = participant.id;
      if (resolvedId.startsWith("seed:")) {
        const fresh = await (inFlightSyncRef.current ??
          refreshState(undefined, false));
        const realMatch = fresh?.participants.find(
          (p) => p.name.toLowerCase() === participant.name.toLowerCase()
        );
        if (realMatch) {
          resolvedId = realMatch.id;
          window.localStorage.setItem(storageKey, realMatch.id);
          setCurrentParticipant({ ...realMatch, hasVoted: true });
        }
      }

      const res = await fetch("/api/ranking-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          slug: data.slug,
          participantId: resolvedId,
          order,
        }),
      });
      const body = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          await refreshState(resolvedId, true);
          return;
        }
        setData(previousState);
        setActiveView("compare");
        setVoteError(body.error ?? "Could not record ranking.");
        return;
      }

      window.localStorage.setItem(votedStorageKey, "1");
      setData((prev) => ({
        ...prev,
        tallies: body.tallies,
        rankingStats: body.rankingStats,
      }));
    } catch {
      setData(previousState);
      setActiveView("compare");
      setVoteError("Network error while saving your ranking. Please try again.");
    } finally {
      setIsSubmittingVote(false);
    }
  }

  async function handleSubmitRanking(order: string[]) {
    if (isSubmittingVote || data.hasCurrentUserVoted) return;

    if (!currentParticipant) {
      setPendingRankingOrder(order);
      setGateDismissed(false);
      return;
    }

    await submitRankingForParticipant(currentParticipant, order);
  }

  async function submitCustomSuggestionForParticipant(
    participant: ParticipantStatus,
    suggestion: string
  ) {
    if (isSubmittingVote || data.hasCurrentUserVoted) return;
    setIsSubmittingVote(true);
    setVoteError(null);

    const previousState = data;
    const prevCustom = data.customSuggestions ?? [];

    setData((prev) => ({
      ...prev,
      hasCurrentUserVoted: true,
      currentUserCustomSuggestion: suggestion,
      customSuggestions: [...prevCustom, suggestion],
      participants: prev.participants.map((p) =>
        p.name.toLowerCase() === participant.name.toLowerCase()
          ? { ...p, hasVoted: true }
          : p
      ),
    }));
    setPendingCustomSuggestion(null);
    setActiveView("results");

    try {
      let resolvedId = participant.id;
      if (resolvedId.startsWith("seed:")) {
        const fresh = await (inFlightSyncRef.current ??
          refreshState(undefined, false));
        const realMatch = fresh?.participants.find(
          (p) => p.name.toLowerCase() === participant.name.toLowerCase()
        );
        if (realMatch) {
          resolvedId = realMatch.id;
          window.localStorage.setItem(storageKey, realMatch.id);
          setCurrentParticipant({ ...realMatch, hasVoted: true });
        }
      }

      const res = await fetch("/api/custom-caption-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          slug: data.slug,
          participantId: resolvedId,
          suggestion,
        }),
      });
      const body = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          await refreshState(resolvedId, true);
          return;
        }
        setData(previousState);
        setActiveView("compare");
        setVoteError(body.error ?? "Could not save suggestion.");
        return;
      }

      window.localStorage.setItem(votedStorageKey, "1");
      setData((prev) => ({
        ...prev,
        tallies: body.tallies,
        customSuggestions: body.customSuggestions,
      }));
    } catch {
      setData(previousState);
      setActiveView("compare");
      setVoteError("Network error while saving your suggestion. Please try again.");
    } finally {
      setIsSubmittingVote(false);
    }
  }

  async function handleSubmitCustomSuggestion(suggestion: string) {
    if (isSubmittingVote || data.hasCurrentUserVoted) return;

    if (!currentParticipant) {
      setPendingCustomSuggestion(suggestion);
      setGateDismissed(false);
      return;
    }

    await submitCustomSuggestionForParticipant(currentParticipant, suggestion);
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
    ((!currentParticipant &&
      (!gateDismissed ||
        Boolean(pendingVoteVariation) ||
        Boolean(pendingVideoVote) ||
        Boolean(pendingRankingOrder) ||
        Boolean(pendingCustomSuggestion))) ||
      (Boolean(currentParticipant) &&
        !gateDismissed &&
        !data.hasCurrentUserVoted &&
        gateReopened));

  const effectiveView =
    activeView === "results" && !data.hasCurrentUserVoted ? "compare" : activeView;

  return (
    <main className="min-h-dvh bg-[#faf9f6]">
      <HeaderBar
        slug={data.slug}
        title={data.title}
        prompt={data.prompt}
        compact={isVideoSurvey && effectiveView === "compare"}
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

      {effectiveView === "compare" && isVideoSurvey && data.videoSurvey && (
        <VideoSurveyView
          config={data.videoSurvey}
          hasVoted={data.hasCurrentUserVoted}
          hasSelectedParticipant={Boolean(currentParticipant)}
          onRequireParticipant={() => setGateDismissed(false)}
          lockedLiked={data.currentUserLiked}
          lockedRating={data.currentUserRating}
          isSubmitting={isSubmittingVote}
          onSubmitVote={handleSubmitVideoVote}
          onViewResults={
            data.hasCurrentUserVoted
              ? () => setActiveView("results")
              : undefined
          }
        />
      )}

      {effectiveView === "compare" && isRanking && data.rankingItems && (
        <HeadlineRankingView
          items={data.rankingItems}
          hasVoted={data.hasCurrentUserVoted}
          lockedOrder={data.currentUserRanking}
          isSubmitting={isSubmittingVote}
          onSubmitRanking={handleSubmitRanking}
          onViewResults={
            data.hasCurrentUserVoted
              ? () => setActiveView("results")
              : undefined
          }
        />
      )}

      {effectiveView === "compare" && isImageCaption && data.imageSrc && (
        <CaptionVoteView
          imageSrc={data.imageSrc}
          variations={data.variations}
          onVote={handleVote}
          onSubmitCustom={handleSubmitCustomSuggestion}
          isSubmitting={isSubmittingVote}
          hasVoted={data.hasCurrentUserVoted}
          userChoice={data.currentUserChoice}
          userCustomSuggestion={data.currentUserCustomSuggestion}
          onViewResults={
            data.hasCurrentUserVoted
              ? () => setActiveView("results")
              : undefined
          }
        />
      )}

      {effectiveView === "compare" && !isVideoSurvey && !isRanking && !isImageCaption && (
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
        isVideoSurvey &&
        data.videoStats && (
          <VideoResultsView
            title={data.title}
            dateLabel={data.dateLabel}
            stats={data.videoStats}
            userLiked={data.currentUserLiked}
            userRating={data.currentUserRating}
            onBackToVideo={() => setActiveView("compare")}
          />
        )}

      {effectiveView === "results" &&
        data.hasCurrentUserVoted &&
        isRanking &&
        data.rankingStats && (
          <HeadlineResultsView
            title={data.title}
            stats={data.rankingStats}
            onBackToRank={() => setActiveView("compare")}
          />
        )}

      {effectiveView === "results" &&
        data.hasCurrentUserVoted &&
        isImageCaption &&
        data.tallies && (
          <CaptionResultsView
            title={data.title}
            variations={data.variations}
            tallies={data.tallies}
            userChoice={data.currentUserChoice}
            userCustomSuggestion={data.currentUserCustomSuggestion}
            customSuggestions={data.customSuggestions}
            onBackToImage={() => setActiveView("compare")}
          />
        )}

      {effectiveView === "results" &&
        data.hasCurrentUserVoted &&
        !isVideoSurvey &&
        !isRanking &&
        !isImageCaption &&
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
            setPendingVideoVote(null);
            setPendingRankingOrder(null);
            setPendingCustomSuggestion(null);
          }}
          pendingChoiceLabel={
            pendingVoteVariation?.label ??
            (pendingVideoVote
              ? `${pendingVideoVote.liked ? "Yes" : "No"} · ${pendingVideoVote.rating}/10`
              : pendingRankingOrder
                ? `Top pick: ${pendingRankingOrder[0]}`
                : pendingCustomSuggestion
                  ? "Custom suggestion"
                  : undefined)
          }
        />
      )}
    </main>
  );
}
