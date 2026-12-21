import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import {
  EXPERIMENTS,
  getActiveExperimentConfig,
  getExperimentConfigBySlug,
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

function parseAnonRating(participantName?: string): number | undefined {
  if (!participantName) return undefined;
  const match = participantName.match(/^anon:[^:]+:r(\d{1,2})$/);
  if (!match) return undefined;
  const rating = Number(match[1]);
  return Number.isInteger(rating) && rating >= 1 && rating <= 10
    ? rating
    : undefined;
}

function parseAnonToken(participantName?: string): string | undefined {
  if (!participantName) return undefined;
  const match = participantName.match(/^anon:([^:]+):r\d{1,2}$/);
  return match?.[1];
}

function computeVideoSurveyStats(
  votes: Array<{ participantId: string; choice: VariationId }>,
  participantNameById: Map<string, string>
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

    const rating = parseAnonRating(participantNameById.get(v.participantId));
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

  const isVideoSurvey = targetConfig.mode === "video-survey";

  return {
    slug: targetConfig.slug,
    mode: targetConfig.mode ?? "comparison",
    title: targetConfig.title,
    prompt: targetConfig.prompt,
    dateLabel: targetConfig.dateLabel,
    videoSurvey: targetConfig.videoSurvey,
    variations: targetConfig.variations,
    participants: isVideoSurvey
      ? []
      : INITIAL_PARTICIPANTS.map((name) => ({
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

  if (targetConfig.mode !== "video-survey") {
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

    if (!joined || (!parts && targetConfig.mode !== "video-survey") || (targetConfig.mode !== "video-survey" && (!parts || parts.length === 0))) {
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

    if (targetConfig.mode === "video-survey") {
      const nameById = new Map((parts ?? []).map((p) => [p.id, p.name]));
      const normalizedVotes = (votes ?? []).map((v) => ({
        participantId: v.participant_id,
        choice: v.choice as VariationId,
      }));
      const cleanToken = participantId?.replace(/^anon:/, "");
      const userVoteRow = cleanToken
        ? normalizedVotes.find(
            (v) => parseAnonToken(nameById.get(v.participantId)) === cleanToken
          )
        : undefined;
      const hasCurrentUserVoted = Boolean(userVoteRow);
      const userRating = userVoteRow
        ? parseAnonRating(nameById.get(userVoteRow.participantId))
        : undefined;

      return {
        slug: targetConfig.slug,
        mode: "video-survey",
        title: targetConfig.title,
        prompt: targetConfig.prompt,
        dateLabel: targetConfig.dateLabel,
        videoSurvey: targetConfig.videoSurvey,
        variations: targetConfig.variations,
        participants: [],
        hasCurrentUserVoted,
        currentUserChoice: userVoteRow?.choice,
        currentUserLiked: userVoteRow ? userVoteRow.choice === "V1" : undefined,
        currentUserRating: userRating,
        tallies: hasCurrentUserVoted
          ? computeTalliesFromVotes(normalizedVotes)
          : undefined,
        videoStats: hasCurrentUserVoted
          ? computeVideoSurveyStats(normalizedVotes, nameById)
          : undefined,
      };
    }

    const votedSet = new Set((votes ?? []).map((v) => v.participant_id));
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
    const hasCurrentUserVoted = Boolean(userVoteRow);

    return {
      slug: targetConfig.slug,
      mode: targetConfig.mode ?? "comparison",
      title: targetConfig.title,
      prompt: targetConfig.prompt,
      dateLabel: targetConfig.dateLabel,
      videoSurvey: targetConfig.videoSurvey,
      variations: targetConfig.variations,
      participants,
      hasCurrentUserVoted,
      currentUserChoice: userVoteRow?.choice as VariationId | undefined,
      tallies: hasCurrentUserVoted
        ? computeTalliesFromVotes(
            (votes ?? []).map((v) => ({ choice: v.choice as VariationId }))
          )
        : undefined,
    };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    if (targetConfig.mode !== "video-survey") {
      const changed = await ensureExperimentParticipantsLocal(
        db,
        targetConfig.slug
      );
      if (changed) {
        await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
      }
    }

    const expVotes = db.votes.filter(
      (v) => v.experimentSlug === targetConfig.slug
    );

    if (targetConfig.mode === "video-survey") {
      const expParts = db.participants.filter(
        (p) => p.experimentSlug === targetConfig.slug
      );
      const nameById = new Map(expParts.map((p) => [p.id, p.name]));
      const cleanToken = participantId?.replace(/^anon:/, "");
      const userVoteRow = cleanToken
        ? expVotes.find(
            (v) => parseAnonToken(nameById.get(v.participantId)) === cleanToken
          )
        : undefined;
      const hasCurrentUserVoted = Boolean(userVoteRow);
      const userRating = userVoteRow
        ? parseAnonRating(nameById.get(userVoteRow.participantId))
        : undefined;

      return {
        slug: targetConfig.slug,
        mode: "video-survey",
        title: targetConfig.title,
        prompt: targetConfig.prompt,
        dateLabel: targetConfig.dateLabel,
        videoSurvey: targetConfig.videoSurvey,
        variations: targetConfig.variations,
        participants: [],
        hasCurrentUserVoted,
        currentUserChoice: userVoteRow?.choice,
        currentUserLiked: userVoteRow ? userVoteRow.choice === "V1" : undefined,
        currentUserRating: userRating,
        tallies: hasCurrentUserVoted
          ? computeTalliesFromVotes(expVotes)
          : undefined,
        videoStats: hasCurrentUserVoted
          ? computeVideoSurveyStats(expVotes, nameById)
          : undefined,
      };
    }

    const votedSet = new Set(expVotes.map((v) => v.participantId));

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
    const hasCurrentUserVoted = Boolean(userVoteRow);

    return {
      slug: targetConfig.slug,
      mode: targetConfig.mode ?? "comparison",
      title: targetConfig.title,
      prompt: targetConfig.prompt,
      dateLabel: targetConfig.dateLabel,
      videoSurvey: targetConfig.videoSurvey,
      variations: targetConfig.variations,
      participants,
      hasCurrentUserVoted,
      currentUserChoice: userVoteRow?.choice,
      tallies: hasCurrentUserVoted
        ? computeTalliesFromVotes(expVotes)
        : undefined,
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

export async function castAnonymousVideoVote(
  slug: string,
  voterToken: string,
  liked: boolean,
  rating: number
): Promise<{ tallies: VoteTallies; videoStats: VideoSurveyStats }> {
  const targetConfig = getExperimentConfigBySlug(slug);
  if (!targetConfig || targetConfig.mode !== "video-survey") {
    throw new Error("Video survey experiment not found.");
  }

  const cleanToken = voterToken.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  if (cleanToken.length < 8) {
    throw new Error("Invalid anonymous voter token.");
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
    throw new Error("Rating must be between 1 and 10.");
  }

  const choice: VariationId = liked ? "V1" : "V2";
  const anonName = `anon:${cleanToken}:r${rating}`;

  if (isSupabaseConfigured()) {
    const { supabase, experimentId } = await getOrSyncExperimentId(slug);

    // Check if this anonymous token already cast a vote
    const { data: existingParts } = await supabase
      .from("participants")
      .select("id, name")
      .eq("experiment_id", experimentId)
      .like("name", `anon:${cleanToken}:%`);

    if (existingParts && existingParts.length > 0) {
      const existingIds = existingParts.map((p) => p.id as string);
      const { data: existingVotes } = await supabase
        .from("votes")
        .select("id")
        .eq("experiment_id", experimentId)
        .in("participant_id", existingIds);

      if (existingVotes && existingVotes.length > 0) {
        throw new Error("VOTE_ALREADY_LOCKED");
      }
    }

    const { data: insertedPart, error: partErr } = await supabase
      .from("participants")
      .insert({ experiment_id: experimentId, name: anonName })
      .select("id")
      .single();

    if (partErr || !insertedPart) {
      throw new Error(partErr?.message || "Failed to record anonymous vote.");
    }

    const { error: voteErr } = await supabase.rpc("cast_human_vote", {
      p_experiment_slug: slug,
      p_participant_id: insertedPart.id,
      p_choice: choice,
    });

    if (voteErr) {
      if (voteErr.message.includes("VOTE_ALREADY_LOCKED")) {
        throw new Error("VOTE_ALREADY_LOCKED");
      }
      throw new Error(voteErr.message);
    }

    const [pRes, vRes] = await Promise.all([
      supabase
        .from("participants")
        .select("id, name")
        .eq("experiment_id", experimentId),
      supabase
        .from("votes")
        .select("participant_id, choice")
        .eq("experiment_id", experimentId),
    ]);

    const nameById = new Map(
      (pRes.data ?? []).map((p) => [p.id as string, p.name as string])
    );
    const normalizedVotes = (vRes.data ?? []).map((v) => ({
      participantId: v.participant_id as string,
      choice: v.choice as VariationId,
    }));

    return {
      tallies: computeTalliesFromVotes(normalizedVotes),
      videoStats: computeVideoSurveyStats(normalizedVotes, nameById),
    };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    const expParts = db.participants.filter((p) => p.experimentSlug === slug);
    const expVotes = db.votes.filter((v) => v.experimentSlug === slug);
    const nameById = new Map(expParts.map((p) => [p.id, p.name]));

    const alreadyVoted = expVotes.some(
      (v) => parseAnonToken(nameById.get(v.participantId)) === cleanToken
    );
    if (alreadyVoted) {
      throw new Error("VOTE_ALREADY_LOCKED");
    }

    const participantId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.participants.push({
      id: participantId,
      experimentSlug: slug,
      name: anonName,
      createdAt: now,
    });
    db.votes.push({
      id: crypto.randomUUID(),
      experimentSlug: slug,
      participantId,
      choice,
      createdAt: now,
    });

    await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");

    const updatedVotes = db.votes.filter((v) => v.experimentSlug === slug);
    nameById.set(participantId, anonName);

    return {
      tallies: computeTalliesFromVotes(updatedVotes),
      videoStats: computeVideoSurveyStats(updatedVotes, nameById),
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

    if (!joined || (!parts && targetConfig.mode !== "video-survey") || (targetConfig.mode !== "video-survey" && (!parts || parts.length === 0))) {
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

    let anonIdx = 0;
    const participants: PrivateParticipantVote[] = (parts ?? [])
      .map((p) => {
        const vote = voteByParticipant.get(p.id);
        if (targetConfig.mode === "video-survey") {
          const rating = parseAnonRating(p.name);
          anonIdx += 1;
          const likeLabel = vote?.choice === "V1" ? "Yes" : vote?.choice === "V2" ? "No" : undefined;
          return {
            id: p.id,
            name: `Anonymous #${anonIdx}`,
            hasVoted: Boolean(vote),
            choice: vote?.choice,
            choiceLabel:
              likeLabel && rating !== undefined
                ? `${likeLabel} · ${rating}/10`
                : likeLabel,
            votedAt: vote?.created_at,
          };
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
      title: targetConfig.title,
      dateLabel: targetConfig.dateLabel,
      experiments: experimentsSummary,
      variations: targetConfig.variations,
      tallies: computeTalliesFromVotes(
        (votes ?? []).map((v) => ({ choice: v.choice as VariationId }))
      ),
      participants,
    };
  }

  return withFileLock(async () => {
    const db = await readLocalDb();
    if (targetConfig.mode !== "video-survey") {
      await ensureExperimentParticipantsLocal(db, targetConfig.slug);
    }

    const expVotes = db.votes.filter(
      (v) => v.experimentSlug === targetConfig.slug
    );
    const voteByParticipant = new Map(
      expVotes.map((v) => [v.participantId, v])
    );

    let anonIdx = 0;
    const participants: PrivateParticipantVote[] = db.participants
      .filter((p) => p.experimentSlug === targetConfig.slug)
      .map((p) => {
        const vote = voteByParticipant.get(p.id);
        if (targetConfig.mode === "video-survey") {
          const rating = parseAnonRating(p.name);
          anonIdx += 1;
          const likeLabel = vote?.choice === "V1" ? "Yes" : vote?.choice === "V2" ? "No" : undefined;
          return {
            id: p.id,
            name: `Anonymous #${anonIdx}`,
            hasVoted: Boolean(vote),
            choice: vote?.choice,
            choiceLabel:
              likeLabel && rating !== undefined
                ? `${likeLabel} · ${rating}/10`
                : likeLabel,
            votedAt: vote?.createdAt,
          };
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
      title: targetConfig.title,
      dateLabel: targetConfig.dateLabel,
      experiments: experimentsSummary,
      variations: targetConfig.variations,
      tallies: computeTalliesFromVotes(expVotes),
      participants,
    };
  });
}
