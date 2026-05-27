"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Thread, Message } from "@/lib/types";
import { useMessages } from "@/hooks/useInbox";

const SENDER_STYLE: Record<Message["sender_kind"], { label: string; cls: string; mine?: boolean }> = {
  creator: { label: "You", cls: "bg-indigo-500 text-white", mine: true },
  bot: { label: "Bot", cls: "bg-amber-500/20 text-amber-100 border border-amber-500/30" },
  staff: { label: "8x Staff", cls: "bg-white/10 text-white" },
  brand: { label: "Brand", cls: "bg-emerald-500/20 text-emerald-100 border border-emerald-500/30" },
  system: { label: "System", cls: "bg-sky-500/15 text-sky-100 border border-sky-500/25" },
};

export function ThreadView({ thread, creatorId }: { thread: Thread; creatorId: string }) {
  const { data: messages, isLoading } = useMessages(thread.id);
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const isSupport = thread.kind === "support";
  const botPaused = thread.bot_paused_until && new Date(thread.bot_paused_until) > new Date();

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setText("");
    try {
      if (isSupport) {
        // Goes through the bot pipeline (router → agent → gate).
        await fetch("/api/support", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ creatorId, threadId: thread.id, question: body }),
        });
      } else {
        // Plain human↔human send.
        await fetch("/api/messages", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            threadId: thread.id,
            creatorId,
            senderKind: "creator",
            senderId: creatorId,
            body,
          }),
        });
      }
    } finally {
      setSending(false);
      qc.invalidateQueries({ queryKey: ["messages", thread.id] });
      qc.invalidateQueries({ queryKey: ["threads", creatorId] });
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/5 px-5 py-3">
        <div className="text-sm font-semibold">{thread.title ?? thread.kind}</div>
        {isSupport && (
          <div className="text-[11px] text-white/40">
            {botPaused ? "A human has taken over this conversation." : "AI bot answers first; escalates to a human when needed."}
          </div>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {isLoading && <div className="text-sm text-white/40">Loading…</div>}
        {messages?.map((m) => {
          const s = SENDER_STYLE[m.sender_kind];
          return (
            <div key={m.id} className={`flex ${s.mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${s.cls}`}>
                {!s.mine && <div className="mb-0.5 text-[10px] font-semibold opacity-70">{s.label}</div>}
                <div className="whitespace-pre-wrap">{m.body}</div>
                {m.sender_kind === "bot" && (m.rich?.tools?.length ?? 0) > 0 && (
                  <div className="mt-1 text-[10px] opacity-60">
                    via {m.rich?.tools?.join(", ")} · confidence {m.rich?.confidence}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-white/5 p-3">
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder={isSupport ? "Ask support a question…" : "Message…"}
            className="flex-1 rounded-xl bg-white/5 px-3 py-2 text-sm outline-none placeholder:text-white/30"
          />
          <button
            onClick={send}
            disabled={sending}
            className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {sending ? "…" : "Send"}
          </button>
        </div>
        {isSupport && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {["When do I get paid?", "Why was my video rejected?", "What platforms do I post on?", "I haven't been paid for my last video"].map(
              (q) => (
                <button
                  key={q}
                  onClick={() => setText(q)}
                  className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-white/60 hover:bg-white/10"
                >
                  {q}
                </button>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
