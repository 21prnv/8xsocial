"use client";

import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { Thread, Message } from "@/lib/types";

async function fetchJSON<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

// Inbox: this creator's threads, newest first.
export function useThreads(creatorId: string) {
  return useQuery({
    queryKey: ["threads", creatorId],
    queryFn: () =>
      fetchJSON<{ threads: Thread[] }>(`/api/threads?creatorId=${creatorId}`).then(
        (d) => d.threads,
      ),
  });
}

// Messages in a thread (marks read on open).
export function useMessages(threadId: string | null) {
  return useQuery({
    queryKey: ["messages", threadId],
    enabled: !!threadId,
    queryFn: () =>
      fetchJSON<{ messages: Message[] }>(
        `/api/threads/${threadId}/messages?markRead=1`,
      ).then((d) => d.messages),
  });
}

// Subscribe to the creator's private channel; every new message invalidates the
// relevant queries so the UI updates live. Replaces the broadcast-to-everyone leak.
export function useCreatorRealtime(creatorId: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const supa = supabaseBrowser();
    const channel = supa
      .channel(`creator:${creatorId}`)
      .on("broadcast", { event: "new_message" }, (msg: { payload?: { thread_id?: string } }) => {
        const threadId = msg.payload?.thread_id;
        qc.invalidateQueries({ queryKey: ["threads", creatorId] });
        if (threadId) qc.invalidateQueries({ queryKey: ["messages", threadId] });
      })
      .subscribe();
    return () => {
      supa.removeChannel(channel);
    };
  }, [creatorId, qc]);
}
