// Shared client/server view types for the inbox UI.

export interface Thread {
  id: string;
  kind: "system" | "support" | "brand";
  peer_id: string | null;
  title: string | null;
  last_msg_at: string | null;
  last_msg_preview: string | null;
  unread_count: number;
  bot_paused_until: string | null;
}

export interface Message {
  id: string;
  sender_kind: "system" | "bot" | "staff" | "brand" | "creator";
  sender_id: string | null;
  body: string | null;
  rich: Record<string, any> | null;
  event_type: string | null;
  created_at: string;
  read_at: string | null;
}
