import { NextRequest, NextResponse } from "next/server";
import { getExperimentState } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

export async function GET(request: NextRequest) {
  try {
    const slug = request.nextUrl.searchParams.get("slug") ?? undefined;
    const participantId =
      request.nextUrl.searchParams.get("participantId") ?? undefined;
    const state = await getExperimentState(slug, participantId);
    if (!state) {
      return NextResponse.json(
        { error: "Experiment not found." },
        { status: 404 }
      );
    }
    return NextResponse.json(state);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load experiment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
