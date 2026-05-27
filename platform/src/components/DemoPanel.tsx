"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

// Seed IDs from 0002_seed.sql.
const PAYMENT_ID = "00000000-0000-0000-0000-0000000000e1";
const CAMPAIGN_ID = "00000000-0000-0000-0000-0000000000c1";

export function DemoPanel({ creatorId }: { creatorId: string }) {
  const qc = useQueryClient();
  const [log, setLog] = useState<string[]>([]);

  function note(s: string) {
    setLog((l) => [s, ...l].slice(0, 5));
  }

  async function post(url: string, body: any) {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.json();
  }

  return (
    <div className="border-b border-white/5 bg-white/[0.02] px-4 py-3">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-white/40">
        Demo triggers
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          className="rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
          onClick={async () => {
            await post("/api/events/payment", { paymentId: PAYMENT_ID });
            note("payment.sent emitted → drains to inbox + email");
          }}
        >
          Emit payment.sent
        </button>
        <button
          className="rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
          onClick={async () => {
            await post("/api/events/payment", { paymentId: PAYMENT_ID });
            note("payment.sent emitted AGAIN → deduped, no second message");
          }}
        >
          Emit it twice (dedupe)
        </button>
        <button
          className="rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25"
          onClick={async () => {
            const r = await post("/api/events/campaign-ended", { campaignId: CAMPAIGN_ID });
            note(`campaign ended → ${r.queued} creator.dropped fanned out in SQL`);
          }}
        >
          End campaign (fanout)
        </button>
        <button
          className="rounded-lg bg-white/5 px-3 py-1.5 text-xs font-medium text-white/60 hover:bg-white/10"
          onClick={() => qc.invalidateQueries()}
        >
          Refresh
        </button>
      </div>
      {log.length > 0 && (
        <div className="mt-2 space-y-0.5 text-[11px] text-white/40">
          {log.map((l, i) => (
            <div key={i}>· {l}</div>
          ))}
        </div>
      )}
    </div>
  );
}
