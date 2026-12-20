import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { castLockedVote } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

const VoteSchema = z.object({
  slug: z.string().min(1),
  participantId: z.string().min(1),
  choice: z.enum(["V1", "V2", "V3", "V4"]),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = VoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid vote payload." },
        { status: 400 }
      );
    }

    const result = await castLockedVote(
      parsed.data.slug,
      parsed.data.participantId,
      parsed.data.choice
    );
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to submit vote.";
    const status = message === "VOTE_ALREADY_LOCKED" ? 409 : 400;
    return NextResponse.json(
      {
        error:
          message === "VOTE_ALREADY_LOCKED"
            ? "Your vote has already been locked for this comparison."
            : message,
      },
      { status }
    );
  }
}

