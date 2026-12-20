import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addParticipantByName } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

const AddParticipantSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(48),
  slug: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = AddParticipantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid name." },
        { status: 400 }
      );
    }

    const result = await addParticipantByName(
      parsed.data.name,
      parsed.data.slug
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to add participant.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
