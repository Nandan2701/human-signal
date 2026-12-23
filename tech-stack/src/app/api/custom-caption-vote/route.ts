import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { castCustomCaptionVote } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

const CustomCaptionSchema = z.object({
  slug: z.string().min(1),
  participantId: z.string().min(1),
  suggestion: z.string().trim().min(2).max(280),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = CustomCaptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a suggestion (2-280 characters)." },
        { status: 400 }
      );
    }

    const result = await castCustomCaptionVote(
      parsed.data.slug,
      parsed.data.participantId,
      parsed.data.suggestion
    );

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to submit suggestion.";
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

