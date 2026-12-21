import { NextRequest, NextResponse } from "next/server";
import {
  createAuthCookieValue,
  isNandanAuthorized,
  NANDAN_COOKIE_NAME,
  verifySecretKey,
} from "@/lib/auth/nandanAuth";
import {
  getNandanPrivateBreakdown,
  resetParticipantVotes,
} from "@/lib/storage";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key");
  const authorized = await isNandanAuthorized(key);

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const slug = request.nextUrl.searchParams.get("slug") ?? undefined;
  const breakdown = await getNandanPrivateBreakdown(slug);
  if (!breakdown) {
    return NextResponse.json(
      { error: "Experiment not found" },
      { status: 404 }
    );
  }

  const res = NextResponse.json(breakdown, {
    headers: { "Cache-Control": "no-store" },
  });

  // Persist HttpOnly session cookie when authenticated via ?key=...
  if (key && verifySecretKey(key)) {
    const cookieVal = createAuthCookieValue();
    if (cookieVal) {
      res.cookies.set(NANDAN_COOKIE_NAME, cookieVal, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
  }

  return res;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { key?: string; slug?: string };
    if (!verifySecretKey(body.key)) {
      return NextResponse.json(
        { error: "Invalid private key." },
        { status: 401 }
      );
    }

    const breakdown = await getNandanPrivateBreakdown(body.slug);
    if (!breakdown) {
      return NextResponse.json(
        { error: "Experiment not found" },
        { status: 404 }
      );
    }

    const res = NextResponse.json(breakdown);
    const cookieVal = createAuthCookieValue();
    if (cookieVal) {
      res.cookies.set(NANDAN_COOKIE_NAME, cookieVal, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      key?: string;
      slug?: string;
      participantIds?: string[];
    };
    const authorized = await isNandanAuthorized(body.key);
    if (!authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!body.slug || !Array.isArray(body.participantIds)) {
      return NextResponse.json(
        { error: "Missing slug or participantIds." },
        { status: 400 }
      );
    }

    const breakdown = await resetParticipantVotes(
      body.slug,
      body.participantIds
    );
    if (!breakdown) {
      return NextResponse.json(
        { error: "Experiment not found" },
        { status: 404 }
      );
    }
    return NextResponse.json(breakdown, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(NANDAN_COOKIE_NAME);
  return res;
}

