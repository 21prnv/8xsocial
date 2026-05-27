import { NextRequest, NextResponse } from "next/server";
import { admin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// Plain human↔human send. The insert trigger updates the thread summary and
// broadcasts to the creator's private Realtime channel.
export async function POST(req: NextRequest) {
  const { threadId, creatorId, senderKind, senderId, body } = await req.json();
  if (!threadId || !creatorId || !senderKind || !body) {
    return NextResponse.json(
      { error: "threadId, creatorId, senderKind, body required" },
      { status: 400 },
    );
  }
  const { data, error } = await admin()
    .from("messages")
    .insert({
      thread_id: threadId,
      creator_id: creatorId,
      sender_kind: senderKind, // 'creator' | 'brand' | 'staff'
      sender_id: senderId ?? null,
      body,
    })
    .select("id")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ id: data.id });
}
