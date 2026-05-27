"use client";

import { useState } from "react";
import { publicEnv } from "@/lib/env";
import { useThreads, useCreatorRealtime } from "@/hooks/useInbox";
import { ThreadList } from "@/components/ThreadList";
import { ThreadView } from "@/components/ThreadView";
import { DemoPanel } from "@/components/DemoPanel";

export default function InboxPage() {
  const creatorId = publicEnv.demoCreatorId;
  const { data: threads, isLoading } = useThreads(creatorId);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Live updates over the creator's private channel.
  useCreatorRealtime(creatorId);

  const selected = threads?.find((t) => t.id === selectedId) ?? null;

  return (
    <div className="mx-auto flex h-screen max-w-6xl flex-col">
      <header className="flex items-center justify-between border-b border-white/5 px-5 py-3">
        <div>
          <div className="text-base font-semibold">Creator Inbox</div>
          <div className="text-[11px] text-white/40">
            One inbox · every sender is a message in a thread
          </div>
        </div>
        <div className="text-[11px] text-white/40">creator @mia.creates</div>
      </header>

      <DemoPanel creatorId={creatorId} />

      <div className="grid flex-1 grid-cols-[320px_1fr] overflow-hidden">
        <aside className="overflow-y-auto border-r border-white/5">
          {isLoading ? (
            <div className="p-4 text-sm text-white/40">Loading inbox…</div>
          ) : (
            <ThreadList threads={threads ?? []} selectedId={selectedId} onSelect={setSelectedId} />
          )}
        </aside>
        <main className="overflow-hidden">
          {selected ? (
            <ThreadView thread={selected} creatorId={creatorId} />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-white/30">
              Select a conversation
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
