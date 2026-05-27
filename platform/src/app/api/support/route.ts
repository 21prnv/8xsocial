import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { admin } from "@/lib/supabase/admin";
import { runBot } from "@/lib/bot/agent";

export const runtime = "nodejs";
export const maxDuration = 60;

// Save the creator's message, run the bot, then post its answer or hand off to
// a human in the same thread.
export async function POST(req: NextRequest) {
  const { creatorId, threadId, question } = await req.json();
  if (!creatorId || !threadId || !question) {
    return NextResponse.json({ error: "creatorId, threadId, question required" }, { status: 400 });
  }
  const db = admin();

  // 1. Save the creator's message.
  await db.from("messages").insert({
    thread_id: threadId,
    creator_id: creatorId,
    sender_kind: "creator",
    sender_id: creatorId,
    body: question,
  });

  // 2. If a human already took over, stay quiet (bot paused).
  const { data: thread } = await db
    .from("threads")
    .select("bot_paused_until")
    .eq("id", threadId)
    .single();
  if (thread?.bot_paused_until && new Date(thread.bot_paused_until) > new Date()) {
    return NextResponse.json({ outcome: "bot_paused" });
  }

  // 3. Build conversation history for the model (creator→user, bot/staff→assistant).
  const { data: hist } = await db
    .from("messages")
    .select("sender_kind, body")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true })
    .limit(12);
  const history: Anthropic.MessageParam[] = [];
  for (const m of hist ?? []) {
    if (m.sender_kind === "system") continue;
    const role = m.sender_kind === "creator" ? "user" : "assistant";
    history.push({ role, content: m.body ?? "" });
  }
  while (history.length && history[0].role !== "user") history.shift();
  if (history.length === 0) history.push({ role: "user", content: question });

  // 4. Run the bot.
  const result = await runBot({ creatorId, question, history });

  // 5. Act on the result.
  if (result.outcome === "answered" && result.answer) {
    await db.from("messages").insert({
      thread_id: threadId,
      creator_id: creatorId,
      sender_kind: "bot",
      body: result.answer,
      rich: { confidence: result.confidence, tools: result.toolsUsed },
    });
  } else {
    // Escalation: post a handoff note and pause the bot for 24h.
    await db.from("messages").insert({
      thread_id: threadId,
      creator_id: creatorId,
      sender_kind: "staff",
      body: "Thanks — I'm connecting you with a member of our team who can help with this. You'll get a reply here shortly.",
      rich: { handoff: true, reason: result.escalationReason },
    });
    await db
      .from("threads")
      .update({ bot_paused_until: new Date(Date.now() + 24 * 3600_000).toISOString() })
      .eq("id", threadId);
  }

  // 6. Log for measurement.
  await db.from("bot_logs").insert({
    thread_id: threadId,
    creator_id: creatorId,
    question,
    answer: result.answer,
    tools_used: result.toolsUsed,
    confidence: result.confidence,
    outcome: result.outcome,
    escalation_reason: result.escalationReason,
  });

  return NextResponse.json(result);
}
