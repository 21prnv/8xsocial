import Anthropic from "@anthropic-ai/sdk";
import { serverEnv } from "@/lib/env";
import { SYSTEM_PROMPT } from "./prompt";
import { TOOLS, runTool, ToolFacts } from "./tools";
import { routeQuestion } from "./router";

export type BotOutcome = "answered" | "escalated_router" | "escalated_gate";

export interface BotResult {
  outcome: BotOutcome;
  answer: string | null; // present when answered
  confidence: string | null; // high | medium | low
  toolsUsed: string[];
  escalationReason: string | null;
}

let _client: Anthropic | null = null;
function client(): Anthropic {
  if (!_client) _client = new Anthropic({ apiKey: serverEnv().anthropicApiKey });
  return _client;
}

// Pull the [[confidence: x]] tag off the end and return clean text + level.
function extractConfidence(text: string): { clean: string; level: string | null } {
  const m = text.match(/\[\[confidence:\s*(high|medium|low)\s*\]\]/i);
  const level = m ? m[1].toLowerCase() : null;
  const clean = text.replace(/\[\[confidence:[^\]]*\]\]/gi, "").trim();
  return { clean, level };
}

// Every dollar amount in the answer must have come from a tool; explicit ISO
// dates likewise (relative phrasing like "in 5 days" is allowed).
function findUngrounded(answer: string, facts: ToolFacts): string | null {
  const norm = (s: string) => s.replace(/\s/g, "");
  const groundedAmounts = new Set(facts.amounts.map(norm));
  const amounts = answer.match(/\$\s?\d[\d,]*(?:\.\d{1,2})?/g) ?? [];
  for (const a of amounts) {
    if (!groundedAmounts.has(norm(a))) return `unverified amount "${a}"`;
  }
  const groundedDates = new Set(facts.dates.map((d) => d.slice(0, 10)));
  const dates = answer.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  for (const d of dates) {
    if (!groundedDates.has(d)) return `unverified date "${d}"`;
  }
  return null;
}

export async function runBot(opts: {
  creatorId: string;
  question: string;
  history: Anthropic.MessageParam[]; // alternating user/assistant turns
}): Promise<BotResult> {
  // 1. Pre-AI router.
  const route = routeQuestion(opts.question);
  if (route.escalate) {
    return {
      outcome: "escalated_router",
      answer: null,
      confidence: null,
      toolsUsed: [],
      escalationReason: route.reason ?? "router",
    };
  }

  // 2. Manual tool loop. Haiku 4.5, no thinking/effort — cheap and under 5s.
  const { botModel } = serverEnv();
  const facts: ToolFacts = { amounts: [], dates: [] };
  const toolsUsed: string[] = [];
  const messages: Anthropic.MessageParam[] = [...opts.history];

  let finalText = "";
  for (let turn = 0; turn < 5; turn++) {
    const resp = await client().messages.create({
      model: botModel,
      max_tokens: 512,
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages,
    });

    if (resp.stop_reason === "tool_use") {
      messages.push({ role: "assistant", content: resp.content });
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const block of resp.content) {
        if (block.type === "tool_use") {
          toolsUsed.push(block.name);
          const out = await runTool(block.name, block.input, opts.creatorId, facts);
          results.push({ type: "tool_result", tool_use_id: block.id, content: out });
        }
      }
      messages.push({ role: "user", content: results });
      continue;
    }

    finalText = resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    break;
  }

  const { clean, level } = extractConfidence(finalText);

  // 3. Confidence + grounding gate: tool used, high confidence, no invented numbers.
  if (toolsUsed.length === 0) {
    return gateEscalate("no tool was used to ground the answer", level, toolsUsed);
  }
  if (level !== "high") {
    return gateEscalate(`bot confidence ${level ?? "unknown"}`, level, toolsUsed);
  }
  const ungrounded = findUngrounded(clean, facts);
  if (ungrounded) {
    return gateEscalate(ungrounded, level, toolsUsed);
  }

  return {
    outcome: "answered",
    answer: clean,
    confidence: level,
    toolsUsed,
    escalationReason: null,
  };
}

function gateEscalate(reason: string, level: string | null, toolsUsed: string[]): BotResult {
  return {
    outcome: "escalated_gate",
    answer: null,
    confidence: level,
    toolsUsed,
    escalationReason: reason,
  };
}
