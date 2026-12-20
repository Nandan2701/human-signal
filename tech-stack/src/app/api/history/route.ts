import { NextResponse } from "next/server";
import { getAllExperimentsHistory } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

export async function GET() {
  try {
    const history = await getAllExperimentsHistory();
    return NextResponse.json({ history });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load history.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
