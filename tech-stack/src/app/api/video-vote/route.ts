import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { castNamedVideoVote } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

const VideoVoteSchema = z.object({
  slug: z.string().min(1),
  participantId: z.string().min(1),
  liked: z.boolean(),
  rating: z.number().int().min(1).max(10),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = VideoVoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid video vote payload." },
        { status: 400 }
      );
    }

    const result = await castNamedVideoVote(
      parsed.data.slug,
      parsed.data.participantId,
      parsed.data.liked,
      parsed.data.rating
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
            ? "Your vote has already been locked for this test."
            : message,
      },
      { status }
    );
  }
}

