import { NextRequest, NextResponse } from "next/server";
import { admin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// Last 50 messages, oldest first; ?markRead=1 zeroes the unread counter.
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = admin();

  const { data, error } = await db
    .from("messages")
    .select("id, sender_kind, sender_id, body, rich, event_type, created_at, read_at")
    .eq("thread_id", id)
    .order("created_at", { ascending: true })
    .limit(50);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (req.nextUrl.searchParams.get("markRead") === "1") {
    await db.rpc("mark_thread_read", { p_thread_id: id });
  }

  return NextResponse.json({ messages: data });
}
