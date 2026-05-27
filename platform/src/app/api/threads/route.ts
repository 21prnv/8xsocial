import { NextRequest, NextResponse } from "next/server";
import { admin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// Unified inbox: this creator's threads, newest first — one indexed read over
// the denormalized summary columns, no per-user materialized view.
export async function GET(req: NextRequest) {
  const creatorId = req.nextUrl.searchParams.get("creatorId");
  if (!creatorId) return NextResponse.json({ error: "creatorId required" }, { status: 400 });

  const { data, error } = await admin()
    .from("threads")
    .select("id, kind, peer_id, title, last_msg_at, last_msg_preview, unread_count, bot_paused_until")
    .eq("creator_id", creatorId)
    .order("last_msg_at", { ascending: false, nullsFirst: false })
    .limit(30);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ threads: data });
}
