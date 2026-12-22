import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { castNamedRankingVote } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

const RankingVoteSchema = z.object({
  slug: z.string().min(1),
  participantId: z.string().min(1),
  order: z.array(z.string().min(1)).min(2).max(20),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = RankingVoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid ranking vote payload." },
        { status: 400 }
      );
    }

    const result = await castNamedRankingVote(
      parsed.data.slug,
      parsed.data.participantId,
      parsed.data.order
    );

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to submit ranking.";
    const status = message === "VOTE_ALREADY_LOCKED" ? 409 : 400;
    return NextResponse.json(
      {
        error:
          message === "VOTE_ALREADY_LOCKED"
            ? "Your ranking has already been locked for this test."
            : message,
      },
      { status }
    );
  }
}

