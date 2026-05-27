// Domain events and their channel mapping (design doc section 4.1).

export type Channel = "inapp" | "email" | "push" | "sms";

export type EventType =
  | "payment.sent"
  | "creator.dropped"
  | "creator.base_rate_changed"
  | "post.approved"
  | "post.rejected"
  | "warmup.reminder"
  | "job.offered"
  | "viral.alert";

export const EVENT_CHANNELS: Record<EventType, Channel[]> = {
  "payment.sent": ["inapp", "email"],
  "creator.dropped": ["inapp", "email"],
  "creator.base_rate_changed": ["inapp", "email"],
  "post.approved": ["inapp"],
  "post.rejected": ["inapp", "email"],
  "warmup.reminder": ["inapp", "push"],
  "job.offered": ["inapp", "email", "sms"],
  "viral.alert": ["inapp"],
};

export interface OutboxRow {
  id: number;
  event_type: EventType;
  dedup_key: string;
  payload: Record<string, any>;
  created_at: string;
  processed_at: string | null;
}

export interface RenderedMessage {
  title: string;
  body: string;
  rich: Record<string, any> | null;
}
