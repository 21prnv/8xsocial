"use client";

import { Thread } from "@/lib/types";

const KIND_LABEL: Record<Thread["kind"], string> = {
  system: "System",
  support: "Support",
  brand: "Brand",
};
const KIND_COLOR: Record<Thread["kind"], string> = {
  system: "bg-sky-500/15 text-sky-300",
  support: "bg-amber-500/15 text-amber-300",
  brand: "bg-emerald-500/15 text-emerald-300",
};

function ago(ts: string | null): string {
  if (!ts) return "";
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export function ThreadList({
  threads,
  selectedId,
  onSelect,
}: {
  threads: Thread[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex flex-col divide-y divide-white/5">
      {threads.map((t) => (
        <button
          key={t.id}
          onClick={() => onSelect(t.id)}
          className={`flex flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-white/5 ${
            selectedId === t.id ? "bg-white/10" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${KIND_COLOR[t.kind]}`}>
                {KIND_LABEL[t.kind]}
              </span>
              <span className="text-sm font-medium">{t.title ?? KIND_LABEL[t.kind]}</span>
            </div>
            <div className="flex items-center gap-2">
              {t.unread_count > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                  {t.unread_count}
                </span>
              )}
              <span className="text-[11px] text-white/40">{ago(t.last_msg_at)}</span>
            </div>
          </div>
          <span className="truncate text-xs text-white/50">
            {t.last_msg_preview ?? "No messages yet"}
          </span>
        </button>
      ))}
    </div>
  );
}
