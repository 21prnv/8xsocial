import Anthropic from "@anthropic-ai/sdk";
import { admin } from "@/lib/supabase/admin";

export const TOOLS: Anthropic.Tool[] = [
  {
    name: "get_payment_status",
    description:
      "Look up this creator's payment schedule and pending/scheduled balance. Use for 'when do I get paid', 'how much am I owed', payout timing questions.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_post_review",
    description:
      "Look up this creator's most recent video reviews, including any rejection reason. Use for 'why was my video rejected', 'was my post approved'.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_campaign_brief",
    description:
      "Get the brief, platforms, content format, and quota for this creator's active campaign. Use for 'what platforms do I post on', 'what's the format', 'how many videos'.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "search_help_articles",
    description:
      "Search the static help knowledge base (how payments work, warmup rules, Spark Codes, rejection rules). Use for general 'how does X work' questions.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search keywords" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
];

// Tools accumulate the amounts/dates they returned so the safety gate can
// verify the bot didn't invent any.
export interface ToolFacts {
  amounts: string[];
  dates: string[];
}

export async function runTool(
  name: string,
  input: any,
  creatorId: string,
  facts: ToolFacts,
): Promise<string> {
  const db = admin();
  switch (name) {
    case "get_payment_status": {
      const { data } = await db
        .from("payments")
        .select("amount_cents, status, scheduled_for, paid_at")
        .eq("creator_id", creatorId)
        .order("scheduled_for", { ascending: true });
      if (!data || data.length === 0) return "No payments on record for this creator.";
      const lines = data.map((p) => {
        const amt = `$${(p.amount_cents / 100).toFixed(2)}`;
        facts.amounts.push(amt);
        if (p.scheduled_for) facts.dates.push(p.scheduled_for);
        if (p.paid_at) facts.dates.push(p.paid_at.slice(0, 10));
        if (p.status === "sent") return `${amt} paid on ${p.paid_at?.slice(0, 10)}.`;
        if (p.status === "scheduled") return `${amt} scheduled for ${p.scheduled_for}.`;
        return `${amt} pending (not yet scheduled).`;
      });
      return `Payments:\n- ${lines.join("\n- ")}`;
    }
    case "get_post_review": {
      const { data } = await db
        .from("posts")
        .select("status, rejection_reason, created_at")
        .eq("creator_id", creatorId)
        .order("created_at", { ascending: false })
        .limit(5);
      if (!data || data.length === 0) return "No posts on record for this creator.";
      const lines = data.map((p) => {
        const d = p.created_at.slice(0, 10);
        facts.dates.push(d);
        if (p.status === "rejected")
          return `Rejected (${d}): ${p.rejection_reason ?? "no reason given"}.`;
        return `${p.status[0].toUpperCase() + p.status.slice(1)} (${d}).`;
      });
      return `Recent posts:\n- ${lines.join("\n- ")}`;
    }
    case "get_campaign_brief": {
      const { data } = await db
        .from("posts")
        .select("campaign_id, campaigns(name, brief, platforms, content_format, quota)")
        .eq("creator_id", creatorId)
        .not("campaign_id", "is", null)
        .limit(1);
      const c: any = data?.[0]?.campaigns;
      if (!c) return "No active campaign found for this creator.";
      return `Campaign "${c.name}": platforms ${(c.platforms || []).join(", ")}; format ${c.content_format}; quota ${c.quota} videos. Brief: ${c.brief}`;
    }
    case "search_help_articles": {
      const q = (input?.query ?? "").trim();
      if (!q) return "No query provided.";
      // Postgres full-text search (production: pgvector embedding search).
      const { data } = await db
        .from("help_articles")
        .select("title, body")
        .textSearch("tsv", q, { type: "websearch", config: "english" })
        .limit(3);
      if (!data || data.length === 0) return `No help articles matched "${q}".`;
      return data.map((a) => `## ${a.title}\n${a.body}`).join("\n\n");
    }
    default:
      return `Unknown tool: ${name}`;
  }
}
