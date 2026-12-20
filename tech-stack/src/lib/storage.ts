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
  ParticipantStatus,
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

  // Carry over INITIAL_PARTICIPANTS + any custom-added participants across all tests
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

async function ensureSupabaseExperimentSynced(slug: string) {
  const supabase = createSupabaseAdmin();

  for (const exp of EXPERIMENTS) {
    const { error: upsertErr } = await supabase.from("experiments").upsert(
      {
        slug: exp.slug,
        title: exp.title,
        prompt: exp.prompt ?? "",
        is_active: exp.isActive,
      },
      { onConflict: "slug" }
    );
    if (upsertErr) {
      throw new Error(`Supabase experiments sync failed: ${upsertErr.message}`);
    }
  }

  const { data: expRow, error: expErr } = await supabase
    .from("experiments")
    .select("id")
    .eq("slug", slug)
    .single();

  if (expErr || !expRow) {
    throw new Error(
      `Experiment not found in Supabase: ${expErr?.message ?? "no matching row"}`
    );
  }

  const { data: existingAll } = await supabase
    .from("participants")
    .select("name");

  const knownNames = new Set<string>(INITIAL_PARTICIPANTS);
  for (const row of existingAll ?? []) {
    if (row.name) knownNames.add(row.name.trim());
  }

  const { data: currentExpParts } = await supabase
    .from("participants")
    .select("name")
    .eq("experiment_id", expRow.id);

  const currentSet = new Set(
    (currentExpParts ?? []).map((p) => p.name.trim().toLowerCase())
  );

  const toInsert = Array.from(knownNames)
    .filter((name) => !currentSet.has(name.toLowerCase()))
    .map((name) => ({ experiment_id: expRow.id, name }));

  if (toInsert.length > 0) {
    await supabase
      .from("participants")
      .upsert(toInsert, { onConflict: "experiment_id,name" });
  }

  return { supabase, experimentId: expRow.id as string };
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
    const { supabase, experimentId } = await ensureSupabaseExperimentSynced(
      targetConfig.slug
    );
    const [{ data: parts }, { data: votes }] = await Promise.all([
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

    const votedSet = new Set((votes ?? []).map((v) => v.participant_id));
    const participants: ParticipantStatus[] = (parts ?? [])
      .map((p) => ({
        id: p.id as string,
        name: p.name as string,
        hasVoted: votedSet.has(p.id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const userVoteRow = participantId
      ? (votes ?? []).find((v) => v.participant_id === participantId)
      : undefined;
    const hasCurrentUserVoted = Boolean(userVoteRow);

    return {
      slug: targetConfig.slug,
      title: targetConfig.title,
      prompt: targetConfig.prompt,
      dateLabel: targetConfig.dateLabel,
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
      title: targetConfig.title,
      prompt: targetConfig.prompt,
      dateLabel: targetConfig.dateLabel,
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
    const { supabase, experimentId } = await ensureSupabaseExperimentSynced(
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
    const { supabase } = await ensureSupabaseExperimentSynced(targetConfig.slug);
    const { data, error } = await supabase.rpc("cast_human_vote", {
      p_experiment_slug: slug,
      p_participant_id: participantId,
      p_choice: choice,
    });

    if (error) {
      if (error.message.includes("VOTE_ALREADY_LOCKED")) {
        throw new Error("VOTE_ALREADY_LOCKED");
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

export async function getAllExperimentsHistory(): Promise<HistoryExperimentItem[]> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdmin();
    const results: HistoryExperimentItem[] = [];

    for (const exp of EXPERIMENTS) {
      const { data: expRow } = await supabase
        .from("experiments")
        .select("id")
        .eq("slug", exp.slug)
        .maybeSingle();

      let tallies: VoteTallies = {
        V1: exp.archivedSeedVotes?.V1 ?? 0,
        V2: exp.archivedSeedVotes?.V2 ?? 0,
        V3: exp.archivedSeedVotes?.V3 ?? 0,
        V4: exp.archivedSeedVotes?.V4 ?? 0,
        total:
          (exp.archivedSeedVotes?.V1 ?? 0) +
          (exp.archivedSeedVotes?.V2 ?? 0) +
          (exp.archivedSeedVotes?.V3 ?? 0) +
          (exp.archivedSeedVotes?.V4 ?? 0),
      };

      if (expRow?.id) {
        const { data: votes } = await supabase
          .from("votes")
          .select("choice")
          .eq("experiment_id", expRow.id);

        if (votes && votes.length > 0) {
          tallies = computeTalliesFromVotes(
            votes.map((v) => ({ choice: v.choice as VariationId }))
          );
        }
      }

      results.push({
        slug: exp.slug,
        title: exp.title,
        prompt: exp.prompt,
        dateLabel: exp.dateLabel,
        isActive: exp.isActive,
        variations: exp.variations,
        tallies,
      });
    }

    return results;
  }

  const db = await readLocalDb();
  return EXPERIMENTS.map((exp) => {
    const dbVotes = db.votes.filter((v) => v.experimentSlug === exp.slug);
    const tallies: VoteTallies =
      dbVotes.length > 0
        ? computeTalliesFromVotes(dbVotes)
        : {
            V1: exp.archivedSeedVotes?.V1 ?? 0,
            V2: exp.archivedSeedVotes?.V2 ?? 0,
            V3: exp.archivedSeedVotes?.V3 ?? 0,
            V4: exp.archivedSeedVotes?.V4 ?? 0,
            total:
              (exp.archivedSeedVotes?.V1 ?? 0) +
              (exp.archivedSeedVotes?.V2 ?? 0) +
              (exp.archivedSeedVotes?.V3 ?? 0) +
              (exp.archivedSeedVotes?.V4 ?? 0),
          };

    return {
      slug: exp.slug,
      title: exp.title,
      prompt: exp.prompt,
      dateLabel: exp.dateLabel,
      isActive: exp.isActive,
      variations: exp.variations,
      tallies,
    };
  });
}
