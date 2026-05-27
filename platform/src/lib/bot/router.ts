// Risky-word check runs BEFORE the model sees the question, so money/dispute/
// legal topics never depend on the AI.

const RISKY_PATTERNS: { re: RegExp; reason: string }[] = [
  { re: /\b(refund|chargeback|charge back)\b/i, reason: "refund request" },
  { re: /\bhaven'?t been paid|not (been )?paid|missing payment|where('?s| is) my (money|payment|pay)\b/i, reason: "payment dispute" },
  { re: /\b(lawyer|legal|sue|lawsuit|attorney|court)\b/i, reason: "legal" },
  { re: /\b(scam|fraud|stolen|hacked|unauthorized)\b/i, reason: "security/fraud" },
  { re: /\b(am i (going to be |gonna be )?dropped|will i be dropped|getting dropped)\b/i, reason: "drop judgment call" },
  { re: /\b(urgent|emergency|asap right now)\b/i, reason: "urgent" },
  { re: /\b(cancel my account|delete my account|quit|terminate)\b/i, reason: "account closure" },
];

export interface RouterResult {
  escalate: boolean;
  reason?: string;
}

export function routeQuestion(text: string): RouterResult {
  for (const { re, reason } of RISKY_PATTERNS) {
    if (re.test(text)) return { escalate: true, reason };
  }
  return { escalate: false };
}
