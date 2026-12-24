import { NextResponse } from "next/server";

import { sendVivihubDemoRequest, type VivihubDemoRequest } from "@/lib/email/vivihub-demo";

/** Demo requests from the ViviHub homepage (myvivihub.com). */

const RATE_LIMIT_WINDOW = 60_000;
const RATE_LIMIT_MAX = 3;
const submissions = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (submissions.size > 1000) submissions.clear();
  const recent = (submissions.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW);
  if (recent.length >= RATE_LIMIT_MAX) return true;
  recent.push(now);
  submissions.set(ip, recent);
  return false;
}

const MAX_BODY = 10_000;
const LIMITS = { name: 120, facility: 200, email: 254, phone: 40, role: 80, count: 10, note: 2000 } as const;

const unavailable = () =>
  NextResponse.json({ error: "We couldn't send your request." }, { status: 503 });

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "Too many requests. Please try again in a minute." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) throw new Error("too large");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  // Hidden field: only a bot fills it in. Answer as usual so it learns nothing.
  if (body.hp) return NextResponse.json({ success: true });

  const text = (key: keyof typeof LIMITS) => {
    const value = body[key];
    if (typeof value !== "string") return "";
    // Single-line fields end up in the subject and the "Field: value" lines.
    const clean = key === "note" ? value : value.replace(/[\u0000-\u001f\u007f]+/g, " ");
    return clean.trim().slice(0, LIMITS[key]);
  };
  const demo: VivihubDemoRequest = {
    name: text("name"),
    facility: text("facility"),
    email: text("email"),
    phone: text("phone"),
    role: text("role"),
    count: text("count"),
    note: text("note")
  };

  const errors: Record<string, string> = {};
  if (!demo.name) errors.name = "Name is required.";
  if (!demo.facility) errors.facility = "Facility name is required.";
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(demo.email)) errors.email = "Use a valid email address.";
  if (Object.keys(errors).length > 0) return NextResponse.json({ errors }, { status: 400 });

  if (!process.env.RESEND_API_KEY?.trim()) {
    console.error("[vivihub-demo] Email service is not configured.");
    return unavailable();
  }

  // The email is the only copy of the request, so nothing short of the
  // provider accepting it may be reported to the visitor as sent.
  if (!(await sendVivihubDemoRequest(demo))) return unavailable();
  return NextResponse.json({ success: true });
}
