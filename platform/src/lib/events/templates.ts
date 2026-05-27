import { EventType, RenderedMessage } from "./types";

// Per-event message templates (production: localized YAML edited by ops).
function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function renderMessage(
  eventType: EventType,
  payload: Record<string, any>,
): RenderedMessage {
  switch (eventType) {
    case "payment.sent":
      return {
        title: "You got paid",
        body: `You've been paid ${money(payload.amount_cents)}. It's on the way to your bank.`,
        rich: { kind: "payment", amount_cents: payload.amount_cents },
      };
    case "creator.dropped":
      return {
        title: "Campaign ended",
        body: `The campaign "${payload.campaign_name ?? "your campaign"}" has ended and you've been removed from it. Thank you for your work — new jobs may open soon.`,
        rich: { kind: "dropped", campaign_id: payload.campaign_id },
      };
    case "creator.base_rate_changed":
      return {
        title: "Your base rate changed",
        body: `Your base rate changed from ${money(payload.old_cents)} to ${money(payload.new_cents)} per video${payload.reason ? `: ${payload.reason}` : "."}${payload.effective_date ? ` Effective ${payload.effective_date}.` : ""}`,
        rich: { kind: "rate_change", old_cents: payload.old_cents, new_cents: payload.new_cents },
      };
    case "post.approved":
      return {
        title: "Video approved",
        body: `Your video was approved. Nice work!`,
        rich: { kind: "post", status: "approved", post_id: payload.post_id },
      };
    case "post.rejected":
      return {
        title: "Video needs changes",
        body: `Your video was rejected. Reason: ${payload.reason ?? "see details"}. Fix it and re-upload — no penalty.`,
        rich: { kind: "post", status: "rejected", post_id: payload.post_id },
      };
    case "warmup.reminder":
      return {
        title: "Time to warm up",
        body: `It's day ${payload.day ?? "?"} of your warmup. Post 1-2 organic videos today to stay on track.`,
        rich: { kind: "warmup", day: payload.day },
      };
    case "job.offered":
      return {
        title: "New job offer",
        body: `A new job is open for you: "${payload.job_name ?? "a campaign"}". This offer is time-limited — open the app to accept.`,
        rich: { kind: "job", job_id: payload.job_id },
      };
    case "viral.alert":
      return {
        title: "Your post is going viral",
        body: `One of your posts is taking off — congrats! Keep the momentum going.`,
        rich: { kind: "viral", post_id: payload.post_id },
      };
    default:
      return { title: "Update", body: "You have a new update.", rich: null };
  }
}
