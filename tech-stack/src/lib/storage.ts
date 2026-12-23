import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import {
  EXPERIMENTS,
  getActiveExperimentConfig,
  getExperimentConfigBySlug,
  type RankingItem,
  type VariationId,
} from "@/config/experiments";
import { INITIAL_PARTICIPANTS } from "@/config/participants";
import {
  createSupabaseAdmin,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import type {
  ActiveExperimentPayload,
  HistoryExperimentItem,
  NandanBreakdownPayload,
  ParticipantStatus,
  PrivateParticipantVote,
  RankingItemStat,
  RankingStats,
  VideoSurveyStats,
  VoteTallies,
} from "@/lib/types";

interface LocalParticipantRow {
  id: string;
  experimentSlug: string;
  name: string;
  createdAt: string;
}

interface LocalVoteRow {
  id: string;
  experimentSlug: string;
  participantId: string;
  choice: VariationId;
  createdAt: string;
}

interface LocalDatabase {
  participants: LocalParticipantRow[];
  votes: LocalVoteRow[];
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "human-signal-data")
  : path.join(process.cwd(), ".data");
const DB_PATH = path.join(DATA_DIR, "db.json");

let writeQueue: Promise<unknown> = Promise.resolve();

/**
 * Warm in-memory cache of synced experiment IDs per serverless instance.
 * Eliminates 5 sequential Supabase round-trips on every request.
 */
const warmExperimentCache = new Map<string, string>();
let allExperimentsSyncedOnce = false;

function withFileLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => undefined);
  return next;
}

function seedInitialLocalDb(): LocalDatabase {
  const now = new Date().toISOString();
  const participants: LocalParticipantRow[] = [];
  for (const exp of EXPERIMENTS) {
    for (const name of INITIAL_PARTICIPANTS) {
      participants.push({
        id: crypto.randomUUID(),
        experimentSlug: exp.slug,
        name,
        createdAt: now,
      });
    }
  }
  return { participants, votes: [] };
}

async function readLocalDb(): Promise<LocalDatabase> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as LocalDatabase;
    return {
      participants: Array.isArray(parsed.participants) ? parsed.participants : [],
      votes: Array.isArray(parsed.votes) ? parsed.votes : [],
    };
  } catch {
    const seeded = seedInitialLocalDb();
    await fs.writeFile(DB_PATH, JSON.stringify(seeded, null, 2), "utf8");
    return seeded;
  }
}

async function ensureExperimentParticipantsLocal(
  db: LocalDatabase,
  slug: string
): Promise<boolean> {
  let changed = false;
  const existingNames = new Set(
    db.participants
      .filter((p) => p.experimentSlug === slug)
      .map((p) => p.name.trim().toLowerCase())
  );

  const allKnownNames = new Set<string>(INITIAL_PARTICIPANTS);
  for (const p of db.participants) {
    allKnownNames.add(p.name.trim());
  }

  const now = new Date().toISOString();
  for (const name of allKnownNames) {
    if (!existingNames.has(name.toLowerCase())) {
      db.participants.push({
        id: crypto.randomUUID(),
        experimentSlug: slug,
        name,
        createdAt: now,
      });
      changed = true;
    }
  }
  return changed;
}

function computeTalliesFromVotes(
  votes: Array<{ choice: VariationId }>
): VoteTallies {
  const tallies: VoteTallies = { V1: 0, V2: 0, V3: 0, V4: 0, total: 0 };
  for (const v of votes) {
    if (v.choice in tallies) {
      tallies[v.choice] += 1;
      tallies.total += 1;
    }
  }
  return tallies;
}

function ratingSlugFor(slug: string): string {
  return `${slug}__rating`;
}

function rankingSlugFor(slug: string): string {
  return `${slug}__ranks`;
}

function customSlugFor(slug: string): string {
  return `${slug}__custom`;
}

function parseCustomSuggestionEntry(
  entryName?: string
): { participantId: string; text: string } | undefined {
  if (!entryName) return undefined;
  const idx = entryName.indexOf(":custom:");
  if (idx <= 0) return undefined;
  const participantId = entryName.slice(0, idx);
  const text = entryName.slice(idx + ":custom:".length).trim();
  if (!participantId || !text) return undefined;
  return { participantId, text };
}

function parseParticipantRankingEntry(
  entryName?: string
): { participantId: string; order: string[] } | undefined {
  if (!entryName) return undefined;
  const match = entryName.match(/^(.+):ranks:([A-Za-z0-9_,]+)$/);
  if (!match) return undefined;
  const order = match[2].split(",").filter(Boolean);
  return order.length > 0 ? { participantId: match[1], order } : undefined;
}

function computeRankingStats(
  rankingItems: RankingItem[],
  votes: Array<{ participantId: string }>,
  rankingByParticipantId: Map<string, string[]>
): RankingStats {
  const n = rankingItems.length;
  const acc = new Map<
    string,
    { firstPlaceCount: number; rankSum: number; count: number; score: number }
  >();
  for (const item of rankingItems) {
    acc.set(item.id, { firstPlaceCount: 0, rankSum: 0, count: 0, score: 0 });
  }

  let totalVotes = 0;
  for (const v of votes) {
    const order = rankingByParticipantId.get(v.participantId);
    if (!order || order.length === 0) continue;
    totalVotes += 1;
    order.forEach((id, idx) => {
      const entry = acc.get(id);
      if (!entry) return;
      if (idx === 0) entry.firstPlaceCount += 1;
      entry.rankSum += idx + 1;
      entry.count += 1;
      entry.score += Math.max(0, n - idx);
    });
  }

  const items: RankingItemStat[] = rankingItems
    .map((item) => {
      const entry = acc.get(item.id)!;
      const averageRank =
        entry.count > 0
          ? Math.round((entry.rankSum / entry.count) * 10) / 10
          : 0;
      return {
        id: item.id,
        label: item.label,
        title: item.title,
        imageSrc: item.imageSrc,
        firstPlaceCount: entry.firstPlaceCount,
        averageRank,
        score: entry.score,
      };
    })
    .sort((a, b) => {
      if (b.firstPlaceCount !== a.firstPlaceCount) {
        return b.firstPlaceCount - a.firstPlaceCount;
      }
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.averageRank - b.averageRank;
    });

  return { totalVotes, items };
}

function parseParticipantRatingEntry(
  entryName?: string
): { participantId: string; rating: number } | undefined {
  if (!entryName) return undefined;
  const match = entryName.match(/^(.+):r(\d{1,2})$/);
  if (!match) return undefined;
  const rating = Number(match[2]);
  if (!Number.isInteger(rating) || rating < 1 || rating > 10) return undefined;
  return { participantId: match[1], rating };
}

function computeVideoSurveyStats(
  votes: Array<{ participantId: string; choice: VariationId }>,
  ratingByParticipantId: Map<string, number>
): VideoSurveyStats {
  const ratingDistribution: Record<number, number> = {};
  for (let i = 1; i <= 10; i++) {
    ratingDistribution[i] = 0;
  }

  let yesCount = 0;
  let noCount = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  for (const v of votes) {
    if (v.choice === "V1") yesCount += 1;
    else if (v.choice === "V2") noCount += 1;

    const rating = ratingByParticipantId.get(v.participantId);
    if (rating !== undefined) {
      ratingDistribution[rating] = (ratingDistribution[rating] ?? 0) + 1;
      ratingSum += rating;
      ratingCount += 1;
    }
  }

  const averageRating =
    ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : 0;

  return {
    totalVotes: votes.length,
    yesCount,
    noCount,
    averageRating,
    ratingDistribution,
  };
}

/**
 * Pure static initial payload for instant Edge CDN HTML rendering (<50ms).
 * Never touches the database during page render.
 */
export function getStaticExperimentShell(
  slug?: string
): ActiveExperimentPayload | null {
  const targetConfig = slug
    ? getExperimentConfigBySlug(slug)
    : getActiveExperimentConfig();

  if (!targetConfig) {
    return null;
  }

  return {
    slug: targetConfig.slug,
    mode: targetConfig.mode ?? "comparison",
    title: targetConfig.title,
    prompt: targetConfig.prompt,
    dateLabel: targetConfig.dateLabel,
    imageSrc: targetConfig.imageSrc,
    videoSurvey: targetConfig.videoSurvey,
    rankingItems: targetConfig.rankingItems,
    variations: targetConfig.variations,
    participants: INITIAL_PARTICIPANTS.map((name) => ({
      id: `seed:${name}`,
      name,
      hasVoted: false,
    })),
    hasCurrentUserVoted: false,
  };
}

async function getOrSyncExperimentId(slug: string) {
  const supabase = createSupabaseAdmin();
  const cachedId = warmExperimentCache.get(slug);
  if (cachedId) {
    return { supabase, experimentId: cachedId };
  }

  const targetConfig = getExperimentConfigBySlug(slug);
  if (!targetConfig) {
    throw new Error("Experiment not found.");
  }

  // Try fast single lookup first
  const { data: existingExp } = await supabase
    .from("experiments")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();

  let experimentId = existingExp?.id as string | undefined;

  if (!experimentId || !allExperimentsSyncedOnce) {
    const { data: upsertedRows, error: upsertErr } = await supabase
      .from("experiments")
      .upsert(
        EXPERIMENTS.map((exp) => ({
          slug: exp.slug,
          title: exp.title,
          prompt: exp.prompt ?? "",
          is_active: exp.isActive,
        })),
        { onConflict: "slug" }
      )
      .select("id, slug");

    if (upsertErr) {
      throw new Error(`Supabase experiments sync failed: ${upsertErr.message}`);
    }

    allExperimentsSyncedOnce = true;
    for (const row of upsertedRows ?? []) {
      warmExperimentCache.set(row.slug as string, row.id as string);
    }
    experimentId = warmExperimentCache.get(slug);
  }

  if (!experimentId) {
    throw new Error("Experiment not found in Supabase.");
  }

  warmExperimentCache.set(slug, experimentId);

  // Seed initial participants in 1 check + 1 batch insert if missing
  const { data: currentParts } = await supabase
    .from("participants")
    .select("name")
    .eq("experiment_id", experimentId);

  const existingSet = new Set(
    (currentParts ?? []).map((p) => p.name.trim().toLowerCase())
  );

  const toInsert = INITIAL_PARTICIPANTS.filter(
    (name) => !existingSet.has(name.toLowerCase())
  ).map((name) => ({ experiment_id: experimentId, name }));

  if (toInsert.length > 0) {
    await supabase
      .from("participants")
      .upsert(toInsert, { onConflict: "experiment_id,name" });
  }

  return { supabase, experimentId };
}

export async function getExperimentState(
  slug?: string,
  participantId?: string
): Promise<ActiveExperimentPayload | null> {
  const targetConfig = slug
    ? getExperimentConfigBySlug(slug)
    : getActiveExperimentConfig();

  if (!targetConfig) {
    return null;
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdmin();

    // Fast path: 1 single nested PostgREST query for experiment + participants + votes
    const { data: joined } = await supabase
      .from("experiments")
      .select("id, participants(id, name), votes(participant_id, choice)")
      .eq("slug", targetConfig.slug)
      .maybeSingle();

    let parts = (joined?.participants ?? null) as Array<{
      id: string;
      name: string;
    }> | null;
    let votes = (joined?.votes ?? null) as Array<{
      participant_id: string;
      choice: string;
    }> | null;

    if (!joined || !parts || parts.length === 0) {
      const { experimentId } = await getOrSyncExperimentId(targetConfig.slug);
      const [pRes, vRes] = await Promise.all([
        supabase
          .from("participants")
          .select("id, name")
          .eq("experiment_id", experimentId)
          .order("name", { ascending: true }),
        supabase
          .from("votes")
          .select("participant_id, choice")
          .eq("experiment_id", experimentId),
      ]);
      parts = (pRes.data ?? []) as Array<{ id: string; name: string }>;
      votes = (vRes.data ?? []) as Array<{
        participant_id: string;
        choice: string;
      }>;
    } else {
      warmExperimentCache.set(targetConfig.slug, joined.id as string);
    }

    const votedSet = new Set((votes ?? []).map((v) => v.participant_id));
    const customByParticipantId = new Map<string, string>();
    if (targetConfig.mode === "image-caption") {
      const { data: customJoined } = await supabase
        .from("experiments")
        .select("participants(name)")
        .eq("slug", customSlugFor(targetConfig.slug))
        .maybeSingle();
      for (const cp of (customJoined?.participants ?? []) as Array<{ name: string }>) {
        const parsed = parseCustomSuggestionEntry(cp.name);
        if (parsed) {
          customByParticipantId.set(parsed.participantId, parsed.text);
          votedSet.add(parsed.participantId);
        }
      }
    }

    const participants: ParticipantStatus[] = (parts ?? [])
      .map((p) => ({
        id: p.id,
        name: p.name,
        hasVoted: votedSet.has(p.id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const userVoteRow = participantId
      ? (votes ?? []).find((v) => v.participant_id === participantId)
      : undefined;
    const currentUserCustomSuggestion = participantId
      ? customByParticipantId.get(participantId)
      : undefined;
    const hasCurrentUserVoted =
      Boolean(userVoteRow) || Boolean(currentUserCustomSuggestion);

    let videoStats: VideoSurveyStats | undefined;
    let currentUserRating: number | undefined;
    if (targetConfig.mode === "video-survey" && hasCurrentUserVoted) {
      const { data: ratingJoined } = await supabase
        .from("experiments")
        .select("participants(name)")
        .eq("slug", ratingSlugFor(targetConfig.slug))
        .maybeSingle();

      const ratingByParticipantId = new Map<string, number>();
      for (const rp of (ratingJoined?.participants ?? []) as Array<{ name: string }>) {
        const parsed = parseParticipantRatingEntry(rp.name);
        if (parsed) {
          ratingByParticipantId.set(parsed.participantId, parsed.rating);
        }
      }
      currentUserRating = participantId
        ? ratingByParticipantId.get(participantId)
        : undefined;
      videoStats = computeVideoSurveyStats(
        (votes ?? []).map((v) => ({
          participantId: v.participant_id,
          choice: v.choice as VariationId,
        })),
        ratingByParticipantId
      );
    }

    let rankingStats: RankingStats | undefined;
    let currentUserRanking: string[] | undefined;
    if (
      targetConfig.mode === "ranking" &&
      targetConfig.rankingItems &&
      hasCurrentUserVoted
    ) {
      const { data: rankJoined } = await supabase
        .from("experiments")
        .select("participants(name)")
        .eq("slug", rankingSlugFor(targetConfig.slug))
        .maybeSingle();

      const rankingByParticipantId = new Map<string, string[]>();
      for (const rp of (rankJoined?.participants ?? []) as Array<{ name: string }>) {
        const parsed = parseParticipantRankingEntry(rp.name);
        if (parsed) {
          rankingByParticipantId.set(parsed.participantId, parsed.order);
        }
      }
      currentUserRanking = participantId
        ? rankingByParticipantId.get(participantId)
        : undefined;
      rankingStats = computeRankingStats(
        targetConfig.rankingItems,
        (votes ?? []).map((v) => ({ participantId: v.participant_id })),
        rankingByParticipantId
      );
    }

    return {
      slug: targetConfig.slug,
      mode: targetConfig.mode ?? "comparison",
      title: targetConfig.title,
      prompt: targetConfig.prompt,
      dateLabel: targetConfig.dateLabel,
      imageSrc: targetConfig.imageSrc,
      videoSurvey: targetConfig.videoSurvey,
      rankingItems: targetConfig.rankingItems,
      variations: targetConfig.variations,
      participants,
      hasCurrentUserVoted,
      currentUserChoice: userVoteRow?.choice as VariationId | undefined,
      currentUserLiked:
        targetConfig.mode === "video-survey" && userVoteRow
          ? userVoteRow.choice === "V1"
          : undefined,
      currentUserRating,
      currentUserRanking,
      currentUserCustomSuggestion,
      customSuggestions:
        targetConfig.mode === "image-caption" && hasCurrentUserVoted
          ? Array.from(customByParticipantId.values())
          : undefined,
      tallies: hasCurrentUserVoted
        ? computeTalliesFromVotes(
            (votes ?? []).map((v) => ({ choice: v.choice as VariationId }))
          )
        : undefined,
      videoStats,
      rankingStats,
    };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    const changed = await ensureExperimentParticipantsLocal(
      db,
      targetConfig.slug
    );
    if (changed) {
      await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
    }

    const expVotes = db.votes.filter(
      (v) => v.experimentSlug === targetConfig.slug
    );

    const votedSet = new Set(expVotes.map((v) => v.participantId));
    const customByParticipantId = new Map<string, string>();
    if (targetConfig.mode === "image-caption") {
      for (const cp of db.participants.filter(
        (p) => p.experimentSlug === customSlugFor(targetConfig.slug)
      )) {
        const parsed = parseCustomSuggestionEntry(cp.name);
        if (parsed) {
          customByParticipantId.set(parsed.participantId, parsed.text);
          votedSet.add(parsed.participantId);
        }
      }
    }

    const participants: ParticipantStatus[] = db.participants
      .filter((p) => p.experimentSlug === targetConfig.slug)
      .map((p) => ({
        id: p.id,
        name: p.name,
        hasVoted: votedSet.has(p.id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const userVoteRow = participantId
      ? expVotes.find((v) => v.participantId === participantId)
      : undefined;
    const currentUserCustomSuggestion = participantId
      ? customByParticipantId.get(participantId)
      : undefined;
    const hasCurrentUserVoted =
      Boolean(userVoteRow) || Boolean(currentUserCustomSuggestion);

    let videoStats: VideoSurveyStats | undefined;
    let currentUserRating: number | undefined;
    if (targetConfig.mode === "video-survey" && hasCurrentUserVoted) {
      const ratingByParticipantId = new Map<string, number>();
      for (const rp of db.participants.filter(
        (p) => p.experimentSlug === ratingSlugFor(targetConfig.slug)
      )) {
        const parsed = parseParticipantRatingEntry(rp.name);
        if (parsed) {
          ratingByParticipantId.set(parsed.participantId, parsed.rating);
        }
      }
      currentUserRating = participantId
        ? ratingByParticipantId.get(participantId)
        : undefined;
      videoStats = computeVideoSurveyStats(expVotes, ratingByParticipantId);
    }

    let rankingStats: RankingStats | undefined;
    let currentUserRanking: string[] | undefined;
    if (
      targetConfig.mode === "ranking" &&
      targetConfig.rankingItems &&
      hasCurrentUserVoted
    ) {
      const rankingByParticipantId = new Map<string, string[]>();
      for (const rp of db.participants.filter(
        (p) => p.experimentSlug === rankingSlugFor(targetConfig.slug)
      )) {
        const parsed = parseParticipantRankingEntry(rp.name);
        if (parsed) {
          rankingByParticipantId.set(parsed.participantId, parsed.order);
        }
      }
      currentUserRanking = participantId
        ? rankingByParticipantId.get(participantId)
        : undefined;
      rankingStats = computeRankingStats(
        targetConfig.rankingItems,
        expVotes,
        rankingByParticipantId
      );
    }

    return {
      slug: targetConfig.slug,
      mode: targetConfig.mode ?? "comparison",
      title: targetConfig.title,
      prompt: targetConfig.prompt,
      dateLabel: targetConfig.dateLabel,
      imageSrc: targetConfig.imageSrc,
      videoSurvey: targetConfig.videoSurvey,
      rankingItems: targetConfig.rankingItems,
      variations: targetConfig.variations,
      participants,
      hasCurrentUserVoted,
      currentUserChoice: userVoteRow?.choice,
      currentUserLiked:
        targetConfig.mode === "video-survey" && userVoteRow
          ? userVoteRow.choice === "V1"
          : undefined,
      currentUserRating,
      currentUserRanking,
      currentUserCustomSuggestion,
      customSuggestions:
        targetConfig.mode === "image-caption" && hasCurrentUserVoted
          ? Array.from(customByParticipantId.values())
          : undefined,
      tallies: hasCurrentUserVoted
        ? computeTalliesFromVotes(expVotes)
        : undefined,
      videoStats,
      rankingStats,
    };
  });
}

export async function addParticipantByName(
  rawName: string,
  slug?: string
): Promise<{ participant: ParticipantStatus; participants: ParticipantStatus[] }> {
  const cleanName = rawName.trim().replace(/\s+/g, " ");
  if (!cleanName || cleanName.length < 2 || cleanName.length > 48) {
    throw new Error("Please enter a valid name (2-48 characters).");
  }

  const formattedName =
    cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
  const targetConfig = slug
    ? getExperimentConfigBySlug(slug)
    : getActiveExperimentConfig();

  if (!targetConfig) {
    throw new Error("Experiment not found.");
  }

  if (isSupabaseConfigured()) {
    const { supabase, experimentId } = await getOrSyncExperimentId(
      targetConfig.slug
    );

    const { data: existing } = await supabase
      .from("participants")
      .select("id, name")
      .eq("experiment_id", experimentId)
      .ilike("name", formattedName)
      .maybeSingle();

    let targetId: string;
    let targetName: string;

    if (existing) {
      targetId = existing.id as string;
      targetName = existing.name as string;
    } else {
      const { data: inserted, error } = await supabase
        .from("participants")
        .insert({ experiment_id: experimentId, name: formattedName })
        .select("id, name")
        .single();

      if (error || !inserted) {
        throw new Error(error?.message || "Could not add participant.");
      }
      targetId = inserted.id as string;
      targetName = inserted.name as string;
    }

    const state = await getExperimentState(targetConfig.slug, targetId);
    const participant = state?.participants.find((p) => p.id === targetId) ?? {
      id: targetId,
      name: targetName,
      hasVoted: false,
    };

    return { participant, participants: state?.participants ?? [participant] };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    await ensureExperimentParticipantsLocal(db, targetConfig.slug);

    const existing = db.participants.find(
      (p) =>
        p.experimentSlug === targetConfig.slug &&
        p.name.trim().toLowerCase() === formattedName.toLowerCase()
    );

    let target: LocalParticipantRow;
    if (existing) {
      target = existing;
    } else {
      target = {
        id: crypto.randomUUID(),
        experimentSlug: targetConfig.slug,
        name: formattedName,
        createdAt: new Date().toISOString(),
      };
      db.participants.push(target);
      await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
    }

    const expVotes = db.votes.filter(
      (v) => v.experimentSlug === targetConfig.slug
    );
    const votedSet = new Set(expVotes.map((v) => v.participantId));

    const participants: ParticipantStatus[] = db.participants
      .filter((p) => p.experimentSlug === targetConfig.slug)
      .map((p) => ({
        id: p.id,
        name: p.name,
        hasVoted: votedSet.has(p.id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      participant: {
        id: target.id,
        name: target.name,
        hasVoted: votedSet.has(target.id),
      },
      participants,
    };
  });
}

export async function castLockedVote(
  slug: string,
  participantId: string,
  choice: VariationId
): Promise<{ tallies: VoteTallies }> {
  const targetConfig = getExperimentConfigBySlug(slug);
  if (!targetConfig) {
    throw new Error("Experiment not found.");
  }

  if (!targetConfig.variations.some((v) => v.id === choice)) {
    throw new Error("Invalid variation choice.");
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdmin();

    // Direct 1-round-trip RPC call (zero sync waterfall)
    const { data, error } = await supabase.rpc("cast_human_vote", {
      p_experiment_slug: slug,
      p_participant_id: participantId,
      p_choice: choice,
    });

    if (error) {
      if (error.message.includes("VOTE_ALREADY_LOCKED")) {
        throw new Error("VOTE_ALREADY_LOCKED");
      }
      // Fallback: if experiment wasn't synced yet, sync once and retry
      if (error.message.includes("Experiment not found")) {
        await getOrSyncExperimentId(targetConfig.slug);
        const retry = await supabase.rpc("cast_human_vote", {
          p_experiment_slug: slug,
          p_participant_id: participantId,
          p_choice: choice,
        });
        if (retry.error) {
          if (retry.error.message.includes("VOTE_ALREADY_LOCKED")) {
            throw new Error("VOTE_ALREADY_LOCKED");
          }
          throw new Error(retry.error.message);
        }
        return { tallies: retry.data as VoteTallies };
      }
      throw new Error(error.message);
    }

    return { tallies: data as VoteTallies };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    await ensureExperimentParticipantsLocal(db, targetConfig.slug);

    const participantExists = db.participants.some(
      (p) => p.experimentSlug === targetConfig.slug && p.id === participantId
    );
    if (!participantExists) {
      throw new Error("Invalid participant for this experiment.");
    }

    const alreadyVoted = db.votes.some(
      (v) => v.experimentSlug === targetConfig.slug && v.participantId === participantId
    );
    if (alreadyVoted) {
      throw new Error("VOTE_ALREADY_LOCKED");
    }

    db.votes.push({
      id: crypto.randomUUID(),
      experimentSlug: targetConfig.slug,
      participantId,
      choice,
      createdAt: new Date().toISOString(),
    });

    await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");

    const expVotes = db.votes.filter(
      (v) => v.experimentSlug === targetConfig.slug
    );
    return { tallies: computeTalliesFromVotes(expVotes) };
  });
}

export async function castCustomCaptionVote(
  slug: string,
  participantId: string,
  suggestion: string
): Promise<{ tallies: VoteTallies; customSuggestions: string[] }> {
  const targetConfig = getExperimentConfigBySlug(slug);
  if (!targetConfig || targetConfig.mode !== "image-caption") {
    throw new Error("Image caption experiment not found.");
  }
  const cleanText = suggestion.trim().replace(/\s+/g, " ").slice(0, 280);
  if (cleanText.length < 2) {
    throw new Error("Please enter a valid suggestion.");
  }

  const cSlug = customSlugFor(slug);
  const customEntryName = `${participantId}:custom:${cleanText}`;

  if (isSupabaseConfigured()) {
    const { supabase, experimentId } = await getOrSyncExperimentId(slug);

    // Ensure participant exists in primary experiment and hasn't already voted in primary or custom
    const [{ data: partRow }, { data: primaryVote }, { data: customExp }] =
      await Promise.all([
        supabase
          .from("participants")
          .select("id")
          .eq("id", participantId)
          .eq("experiment_id", experimentId)
          .maybeSingle(),
        supabase
          .from("votes")
          .select("id")
          .eq("experiment_id", experimentId)
          .eq("participant_id", participantId)
          .maybeSingle(),
        supabase
          .from("experiments")
          .upsert(
            {
              slug: cSlug,
              title: `${targetConfig.title} (Custom)`,
              prompt: "",
              is_active: false,
            },
            { onConflict: "slug" }
          )
          .select("id")
          .single(),
      ]);

    if (!partRow) {
      throw new Error("Participant not registered for this experiment.");
    }
    if (primaryVote) {
      throw new Error("VOTE_ALREADY_LOCKED");
    }

    if (customExp?.id) {
      const { data: existingCustom } = await supabase
        .from("participants")
        .select("id")
        .eq("experiment_id", customExp.id)
        .like("name", `${participantId}:custom:%`)
        .limit(1);

      if (existingCustom && existingCustom.length > 0) {
        throw new Error("VOTE_ALREADY_LOCKED");
      }

      await supabase
        .from("participants")
        .insert({ experiment_id: customExp.id, name: customEntryName });
    }

    const [{ data: vRows }, { data: cRows }] = await Promise.all([
      supabase
        .from("votes")
        .select("choice")
        .eq("experiment_id", experimentId),
      customExp?.id
        ? supabase
            .from("participants")
            .select("name")
            .eq("experiment_id", customExp.id)
        : Promise.resolve({ data: [] }),
    ]);

    const customSuggestions: string[] = [];
    for (const cp of (cRows ?? []) as Array<{ name: string }>) {
      const parsed = parseCustomSuggestionEntry(cp.name);
      if (parsed) customSuggestions.push(parsed.text);
    }

    return {
      tallies: computeTalliesFromVotes(
        (vRows ?? []).map((v) => ({ choice: v.choice as VariationId }))
      ),
      customSuggestions,
    };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    await ensureExperimentParticipantsLocal(db, slug);

    const participantExists = db.participants.some(
      (p) => p.experimentSlug === slug && p.id === participantId
    );
    if (!participantExists) {
      throw new Error("Invalid participant for this experiment.");
    }

    const alreadyVotedPrimary = db.votes.some(
      (v) => v.experimentSlug === slug && v.participantId === participantId
    );
    const alreadyVotedCustom = db.participants.some(
      (p) =>
        p.experimentSlug === cSlug &&
        p.name.startsWith(`${participantId}:custom:`)
    );
    if (alreadyVotedPrimary || alreadyVotedCustom) {
      throw new Error("VOTE_ALREADY_LOCKED");
    }

    db.participants.push({
      id: crypto.randomUUID(),
      experimentSlug: cSlug,
      name: customEntryName,
      createdAt: new Date().toISOString(),
    });
    await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");

    const expVotes = db.votes.filter((v) => v.experimentSlug === slug);
    const customSuggestions: string[] = [];
    for (const cp of db.participants.filter((p) => p.experimentSlug === cSlug)) {
      const parsed = parseCustomSuggestionEntry(cp.name);
      if (parsed) customSuggestions.push(parsed.text);
    }

    return {
      tallies: computeTalliesFromVotes(expVotes),
      customSuggestions,
    };
  });
}

export async function castNamedRankingVote(
  slug: string,
  participantId: string,
  order: string[]
): Promise<{ tallies: VoteTallies; rankingStats: RankingStats }> {
  const targetConfig = getExperimentConfigBySlug(slug);
  if (
    !targetConfig ||
    targetConfig.mode !== "ranking" ||
    !targetConfig.rankingItems
  ) {
    throw new Error("Ranking experiment not found.");
  }

  const expectedIds = new Set(targetConfig.rankingItems.map((i) => i.id));
  const uniqueOrder = Array.from(new Set(order));
  if (
    uniqueOrder.length !== expectedIds.size ||
    uniqueOrder.some((id) => !expectedIds.has(id))
  ) {
    throw new Error("Ranking must include every headline exactly once.");
  }

  const { tallies } = await castLockedVote(slug, participantId, "V1");
  const rSlug = rankingSlugFor(slug);
  const rankEntryName = `${participantId}:ranks:${uniqueOrder.join(",")}`;

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdmin();
    const { data: rankExp } = await supabase
      .from("experiments")
      .upsert(
        {
          slug: rSlug,
          title: `${targetConfig.title} (Ranks)`,
          prompt: "",
          is_active: false,
        },
        { onConflict: "slug" }
      )
      .select("id")
      .single();

    if (rankExp) {
      await supabase
        .from("participants")
        .upsert(
          { experiment_id: rankExp.id, name: rankEntryName },
          { onConflict: "experiment_id,name" }
        );
    }

    const { data: joined } = await supabase
      .from("experiments")
      .select("votes(participant_id)")
      .eq("slug", slug)
      .maybeSingle();

    const { data: rankParts } = rankExp
      ? await supabase
          .from("participants")
          .select("name")
          .eq("experiment_id", rankExp.id)
      : { data: [] };

    const rankingByParticipantId = new Map<string, string[]>();
    for (const rp of (rankParts ?? []) as Array<{ name: string }>) {
      const parsed = parseParticipantRankingEntry(rp.name);
      if (parsed) {
        rankingByParticipantId.set(parsed.participantId, parsed.order);
      }
    }

    const votes = ((joined?.votes ?? []) as Array<{ participant_id: string }>).map(
      (v) => ({ participantId: v.participant_id })
    );

    return {
      tallies,
      rankingStats: computeRankingStats(
        targetConfig.rankingItems,
        votes,
        rankingByParticipantId
      ),
    };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    const alreadyRanked = db.participants.some(
      (p) =>
        p.experimentSlug === rSlug && p.name.startsWith(`${participantId}:ranks:`)
    );
    if (!alreadyRanked) {
      db.participants.push({
        id: crypto.randomUUID(),
        experimentSlug: rSlug,
        name: rankEntryName,
        createdAt: new Date().toISOString(),
      });
      await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
    }

    const rankingByParticipantId = new Map<string, string[]>();
    for (const rp of db.participants.filter((p) => p.experimentSlug === rSlug)) {
      const parsed = parseParticipantRankingEntry(rp.name);
      if (parsed) {
        rankingByParticipantId.set(parsed.participantId, parsed.order);
      }
    }

    const expVotes = db.votes.filter((v) => v.experimentSlug === slug);
    return {
      tallies,
      rankingStats: computeRankingStats(
        targetConfig.rankingItems!,
        expVotes,
        rankingByParticipantId
      ),
    };
  });
}

export async function castNamedVideoVote(
  slug: string,
  participantId: string,
  liked: boolean,
  rating: number
): Promise<{ tallies: VoteTallies; videoStats: VideoSurveyStats }> {
  const targetConfig = getExperimentConfigBySlug(slug);
  if (!targetConfig || targetConfig.mode !== "video-survey") {
    throw new Error("Video survey experiment not found.");
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
    throw new Error("Rating must be between 1 and 10.");
  }

  const choice: VariationId = liked ? "V1" : "V2";
  // 1. Atomically lock the named participant's Yes/No vote
  const { tallies } = await castLockedVote(slug, participantId, choice);

  const rSlug = ratingSlugFor(slug);
  const ratingEntryName = `${participantId}:r${rating}`;

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdmin();
    const { data: ratingExp } = await supabase
      .from("experiments")
      .upsert(
        {
          slug: rSlug,
          title: `${targetConfig.title} (Ratings)`,
          prompt: "",
          is_active: false,
        },
        { onConflict: "slug" }
      )
      .select("id")
      .single();

    if (ratingExp) {
      await supabase
        .from("participants")
        .upsert(
          { experiment_id: ratingExp.id, name: ratingEntryName },
          { onConflict: "experiment_id,name" }
        );
    }

    const { data: joined } = await supabase
      .from("experiments")
      .select("votes(participant_id, choice)")
      .eq("slug", slug)
      .maybeSingle();

    const { data: ratingParts } = ratingExp
      ? await supabase
          .from("participants")
          .select("name")
          .eq("experiment_id", ratingExp.id)
      : { data: [] };

    const ratingByParticipantId = new Map<string, number>();
    for (const rp of (ratingParts ?? []) as Array<{ name: string }>) {
      const parsed = parseParticipantRatingEntry(rp.name);
      if (parsed) {
        ratingByParticipantId.set(parsed.participantId, parsed.rating);
      }
    }

    const normalizedVotes = ((joined?.votes ?? []) as Array<{
      participant_id: string;
      choice: string;
    }>).map((v) => ({
      participantId: v.participant_id,
      choice: v.choice as VariationId,
    }));

    return {
      tallies,
      videoStats: computeVideoSurveyStats(normalizedVotes, ratingByParticipantId),
    };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    const alreadyRated = db.participants.some(
      (p) =>
        p.experimentSlug === rSlug && p.name.startsWith(`${participantId}:r`)
    );
    if (!alreadyRated) {
      db.participants.push({
        id: crypto.randomUUID(),
        experimentSlug: rSlug,
        name: ratingEntryName,
        createdAt: new Date().toISOString(),
      });
      await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
    }

    const ratingByParticipantId = new Map<string, number>();
    for (const rp of db.participants.filter((p) => p.experimentSlug === rSlug)) {
      const parsed = parseParticipantRatingEntry(rp.name);
      if (parsed) {
        ratingByParticipantId.set(parsed.participantId, parsed.rating);
      }
    }

    const expVotes = db.votes.filter((v) => v.experimentSlug === slug);
    return {
      tallies,
      videoStats: computeVideoSurveyStats(expVotes, ratingByParticipantId),
    };
  });
}

export async function getAllExperimentsHistory(): Promise<HistoryExperimentItem[]> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdmin();
    const slugs = EXPERIMENTS.map((e) => e.slug);

    const { data: expRows } = await supabase
      .from("experiments")
      .select("id, slug")
      .in("slug", slugs);

    const expIdBySlug = new Map<string, string>();
    const expIds: string[] = [];
    for (const r of expRows ?? []) {
      expIdBySlug.set(r.slug as string, r.id as string);
      expIds.push(r.id as string);
    }

    const { data: allVotes } =
      expIds.length > 0
        ? await supabase
            .from("votes")
            .select("experiment_id, choice")
            .in("experiment_id", expIds)
        : { data: [] };

    return EXPERIMENTS.map((exp) => {
      const expId = expIdBySlug.get(exp.slug);
      const expVotes = expId
        ? (allVotes ?? [])
            .filter((v) => v.experiment_id === expId)
            .map((v) => ({ choice: v.choice as VariationId }))
        : [];

      return {
        slug: exp.slug,
        mode: exp.mode ?? "comparison",
        title: exp.title,
        prompt: exp.prompt,
        dateLabel: exp.dateLabel,
        isActive: exp.isActive,
        variations: exp.variations,
        tallies: computeTalliesFromVotes(expVotes),
      };
    });
  }

  const db = await readLocalDb();
  return EXPERIMENTS.map((exp) => {
    const dbVotes = db.votes.filter((v) => v.experimentSlug === exp.slug);
    return {
      slug: exp.slug,
      mode: exp.mode ?? "comparison",
      title: exp.title,
      prompt: exp.prompt,
      dateLabel: exp.dateLabel,
      isActive: exp.isActive,
      variations: exp.variations,
      tallies: computeTalliesFromVotes(dbVotes),
    };
  });
}

/**
 * Private admin-only breakdown (reveals who voted for which variation).
 * Must ONLY be called after server-side ADMIN_VIEW_KEY verification.
 */
export async function getNandanPrivateBreakdown(
  slug?: string
): Promise<NandanBreakdownPayload | null> {
  const targetConfig = slug
    ? getExperimentConfigBySlug(slug)
    : getActiveExperimentConfig();

  if (!targetConfig) {
    return null;
  }

  const labelForChoice = (choice?: VariationId) => {
    if (!choice) return undefined;
    const v = targetConfig.variations.find((item) => item.id === choice);
    if (!v) return choice;
    return v.headline ? `${v.label} — ${v.headline}` : v.label;
  };

  const experimentsSummary = EXPERIMENTS.map((e) => ({
    slug: e.slug,
    title: e.title,
    isActive: e.isActive,
  }));

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdmin();

    const { data: joined } = await supabase
      .from("experiments")
      .select(
        "id, participants(id, name), votes(participant_id, choice, created_at)"
      )
      .eq("slug", targetConfig.slug)
      .maybeSingle();

    let parts = (joined?.participants ?? null) as Array<{
      id: string;
      name: string;
    }> | null;
    let votes = (joined?.votes ?? null) as Array<{
      participant_id: string;
      choice: string;
      created_at: string;
    }> | null;

    if (!joined || !parts || parts.length === 0) {
      const { experimentId } = await getOrSyncExperimentId(targetConfig.slug);
      const [pRes, vRes] = await Promise.all([
        supabase
          .from("participants")
          .select("id, name")
          .eq("experiment_id", experimentId)
          .order("name", { ascending: true }),
        supabase
          .from("votes")
          .select("participant_id, choice, created_at")
          .eq("experiment_id", experimentId),
      ]);
      parts = (pRes.data ?? []) as Array<{ id: string; name: string }>;
      votes = (vRes.data ?? []) as Array<{
        participant_id: string;
        choice: string;
        created_at: string;
      }>;
    }

    const ratingByParticipantId = new Map<string, number>();
    if (targetConfig.mode === "video-survey") {
      const { data: ratingJoined } = await supabase
        .from("experiments")
        .select("participants(name)")
        .eq("slug", ratingSlugFor(targetConfig.slug))
        .maybeSingle();
      for (const rp of (ratingJoined?.participants ?? []) as Array<{ name: string }>) {
        const parsed = parseParticipantRatingEntry(rp.name);
        if (parsed) {
          ratingByParticipantId.set(parsed.participantId, parsed.rating);
        }
      }
    }

    const rankingByParticipantId = new Map<string, string[]>();
    if (targetConfig.mode === "ranking") {
      const { data: rankJoined } = await supabase
        .from("experiments")
        .select("participants(name)")
        .eq("slug", rankingSlugFor(targetConfig.slug))
        .maybeSingle();
      for (const rp of (rankJoined?.participants ?? []) as Array<{ name: string }>) {
        const parsed = parseParticipantRankingEntry(rp.name);
        if (parsed) {
          rankingByParticipantId.set(parsed.participantId, parsed.order);
        }
      }
    }

    const customByParticipantId = new Map<string, string>();
    if (targetConfig.mode === "image-caption") {
      const { data: customJoined } = await supabase
        .from("experiments")
        .select("participants(name)")
        .eq("slug", customSlugFor(targetConfig.slug))
        .maybeSingle();
      for (const cp of (customJoined?.participants ?? []) as Array<{ name: string }>) {
        const parsed = parseCustomSuggestionEntry(cp.name);
        if (parsed) {
          customByParticipantId.set(parsed.participantId, parsed.text);
        }
      }
    }

    const voteByParticipant = new Map<
      string,
      { choice: VariationId; created_at: string }
    >();
    for (const v of votes ?? []) {
      voteByParticipant.set(v.participant_id, {
        choice: v.choice as VariationId,
        created_at: v.created_at,
      });
    }

    const participants: PrivateParticipantVote[] = (parts ?? [])
      .map((p) => {
        const vote = voteByParticipant.get(p.id);
        if (targetConfig.mode === "video-survey") {
          const rating = ratingByParticipantId.get(p.id);
          const likeLabel =
            vote?.choice === "V1"
              ? "Yes"
              : vote?.choice === "V2"
                ? "No"
                : undefined;
          return {
            id: p.id,
            name: p.name,
            hasVoted: Boolean(vote),
            choice: vote?.choice,
            choiceLabel:
              likeLabel && rating !== undefined
                ? `${likeLabel} · ${rating}/10`
                : likeLabel,
            votedAt: vote?.created_at,
          };
        }
        if (targetConfig.mode === "ranking") {
          const order = rankingByParticipantId.get(p.id);
          return {
            id: p.id,
            name: p.name,
            hasVoted: Boolean(vote),
            choice: vote?.choice,
            choiceLabel: order ? `#1 ${order[0]} (${order.join(" › ")})` : undefined,
            rankingOrder: order,
            votedAt: vote?.created_at,
          };
        }
        if (targetConfig.mode === "image-caption") {
          const customText = customByParticipantId.get(p.id);
          if (customText) {
            return {
              id: p.id,
              name: p.name,
              hasVoted: true,
              choice: "V1" as VariationId,
              choiceLabel: `Custom: "${customText}"`,
              votedAt: vote?.created_at,
            };
          }
        }
        return {
          id: p.id,
          name: p.name,
          hasVoted: Boolean(vote),
          choice: vote?.choice,
          choiceLabel: labelForChoice(vote?.choice),
          votedAt: vote?.created_at,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      slug: targetConfig.slug,
      mode: targetConfig.mode ?? "comparison",
      title: targetConfig.title,
      dateLabel: targetConfig.dateLabel,
      experiments: experimentsSummary,
      variations: targetConfig.variations,
      rankingItems: targetConfig.rankingItems,
      rankingStats:
        targetConfig.mode === "ranking" && targetConfig.rankingItems
          ? computeRankingStats(
              targetConfig.rankingItems,
              (votes ?? []).map((v) => ({ participantId: v.participant_id })),
              rankingByParticipantId
            )
          : undefined,
      tallies: computeTalliesFromVotes(
        (votes ?? []).map((v) => ({ choice: v.choice as VariationId }))
      ),
      participants,
    };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    await ensureExperimentParticipantsLocal(db, targetConfig.slug);

    const expVotes = db.votes.filter(
      (v) => v.experimentSlug === targetConfig.slug
    );
    const voteByParticipant = new Map(
      expVotes.map((v) => [v.participantId, v])
    );

    const ratingByParticipantId = new Map<string, number>();
    if (targetConfig.mode === "video-survey") {
      for (const rp of db.participants.filter(
        (p) => p.experimentSlug === ratingSlugFor(targetConfig.slug)
      )) {
        const parsed = parseParticipantRatingEntry(rp.name);
        if (parsed) {
          ratingByParticipantId.set(parsed.participantId, parsed.rating);
        }
      }
    }

    const rankingByParticipantId = new Map<string, string[]>();
    if (targetConfig.mode === "ranking") {
      for (const rp of db.participants.filter(
        (p) => p.experimentSlug === rankingSlugFor(targetConfig.slug)
      )) {
        const parsed = parseParticipantRankingEntry(rp.name);
        if (parsed) {
          rankingByParticipantId.set(parsed.participantId, parsed.order);
        }
      }
    }

    const customByParticipantId = new Map<string, string>();
    if (targetConfig.mode === "image-caption") {
      for (const cp of db.participants.filter(
        (p) => p.experimentSlug === customSlugFor(targetConfig.slug)
      )) {
        const parsed = parseCustomSuggestionEntry(cp.name);
        if (parsed) {
          customByParticipantId.set(parsed.participantId, parsed.text);
        }
      }
    }

    const participants: PrivateParticipantVote[] = db.participants
      .filter((p) => p.experimentSlug === targetConfig.slug)
      .map((p) => {
        const vote = voteByParticipant.get(p.id);
        if (targetConfig.mode === "video-survey") {
          const rating = ratingByParticipantId.get(p.id);
          const likeLabel =
            vote?.choice === "V1"
              ? "Yes"
              : vote?.choice === "V2"
                ? "No"
                : undefined;
          return {
            id: p.id,
            name: p.name,
            hasVoted: Boolean(vote),
            choice: vote?.choice,
            choiceLabel:
              likeLabel && rating !== undefined
                ? `${likeLabel} · ${rating}/10`
                : likeLabel,
            votedAt: vote?.createdAt,
          };
        }
        if (targetConfig.mode === "ranking") {
          const order = rankingByParticipantId.get(p.id);
          return {
            id: p.id,
            name: p.name,
            hasVoted: Boolean(vote),
            choice: vote?.choice,
            choiceLabel: order ? `#1 ${order[0]} (${order.join(" › ")})` : undefined,
            rankingOrder: order,
            votedAt: vote?.createdAt,
          };
        }
        if (targetConfig.mode === "image-caption") {
          const customText = customByParticipantId.get(p.id);
          if (customText) {
            return {
              id: p.id,
              name: p.name,
              hasVoted: true,
              choice: "V1" as VariationId,
              choiceLabel: `Custom: "${customText}"`,
              votedAt: vote?.createdAt,
            };
          }
        }
        return {
          id: p.id,
          name: p.name,
          hasVoted: Boolean(vote),
          choice: vote?.choice,
          choiceLabel: labelForChoice(vote?.choice),
          votedAt: vote?.createdAt,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      slug: targetConfig.slug,
      mode: targetConfig.mode ?? "comparison",
      title: targetConfig.title,
      dateLabel: targetConfig.dateLabel,
      experiments: experimentsSummary,
      variations: targetConfig.variations,
      rankingItems: targetConfig.rankingItems,
      rankingStats:
        targetConfig.mode === "ranking" && targetConfig.rankingItems
          ? computeRankingStats(
              targetConfig.rankingItems,
              expVotes,
              rankingByParticipantId
            )
          : undefined,
      tallies: computeTalliesFromVotes(expVotes),
      participants,
    };
  });
}

/**
 * Private admin-only helper to clear specific participants' votes for an experiment
 * while keeping all participants and other votes intact.
 */
export async function resetParticipantVotes(
  slug: string,
  participantIds: string[]
): Promise<NandanBreakdownPayload | null> {
  const targetConfig = getExperimentConfigBySlug(slug);
  if (!targetConfig || participantIds.length === 0) {
    return getNandanPrivateBreakdown(slug);
  }

  const rSlug = ratingSlugFor(slug);
  const rankSlug = rankingSlugFor(slug);
  const cSlug = customSlugFor(slug);

  if (isSupabaseConfigured()) {
    const { supabase, experimentId } = await getOrSyncExperimentId(slug);

    await supabase
      .from("votes")
      .delete()
      .eq("experiment_id", experimentId)
      .in("participant_id", participantIds);

    if (targetConfig.mode === "video-survey") {
      const { data: ratingExp } = await supabase
        .from("experiments")
        .select("id")
        .eq("slug", rSlug)
        .maybeSingle();

      if (ratingExp?.id) {
        for (const pid of participantIds) {
          await supabase
            .from("participants")
            .delete()
            .eq("experiment_id", ratingExp.id)
            .like("name", `${pid}:r%`);
        }
      }
    }

    if (targetConfig.mode === "ranking") {
      const { data: rankExp } = await supabase
        .from("experiments")
        .select("id")
        .eq("slug", rankSlug)
        .maybeSingle();

      if (rankExp?.id) {
        for (const pid of participantIds) {
          await supabase
            .from("participants")
            .delete()
            .eq("experiment_id", rankExp.id)
            .like("name", `${pid}:ranks:%`);
        }
      }
    }

    if (targetConfig.mode === "image-caption") {
      const { data: customExp } = await supabase
        .from("experiments")
        .select("id")
        .eq("slug", cSlug)
        .maybeSingle();

      if (customExp?.id) {
        for (const pid of participantIds) {
          await supabase
            .from("participants")
            .delete()
            .eq("experiment_id", customExp.id)
            .like("name", `${pid}:custom:%`);
        }
      }
    }

    return getNandanPrivateBreakdown(slug);
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    const idSet = new Set(participantIds);
    db.votes = db.votes.filter(
      (v) => !(v.experimentSlug === slug && idSet.has(v.participantId))
    );
    if (targetConfig.mode === "video-survey") {
      db.participants = db.participants.filter(
        (p) =>
          !(
            p.experimentSlug === rSlug &&
            participantIds.some((pid) => p.name.startsWith(`${pid}:r`))
          )
      );
    }
    if (targetConfig.mode === "ranking") {
      db.participants = db.participants.filter(
        (p) =>
          !(
            p.experimentSlug === rankSlug &&
            participantIds.some((pid) => p.name.startsWith(`${pid}:ranks:`))
          )
      );
    }
    if (targetConfig.mode === "image-caption") {
      db.participants = db.participants.filter(
        (p) =>
          !(
            p.experimentSlug === cSlug &&
            participantIds.some((pid) => p.name.startsWith(`${pid}:custom:`))
          )
      );
    }
    await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
    return getNandanPrivateBreakdown(slug);
  });
}
