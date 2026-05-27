import { inngest } from "./client";
import { admin } from "@/lib/supabase/admin";
import { renderMessage } from "@/lib/events/templates";
import { EVENT_CHANNELS, EventType, OutboxRow } from "@/lib/events/types";
import { sendEmail } from "@/lib/channels/email";
import { sendPush } from "@/lib/channels/push";

const BATCH = 100;

// Net 2: the composite PK rejects a duplicate insert, so claiming a channel
// answers "already sent?". Returns true if we claimed it (send now).
async function claimChannel(dedupKey: string, channel: string): Promise<boolean> {
  const { error } = await admin()
    .from("dispatched_events")
    .insert({ dedup_key: dedupKey, channel });
  if (!error) return true;
  // 23505 = unique_violation → someone already sent this channel. Skip.
  if ((error as any).code === "23505") return false;
  throw error;
}

function inQuietHours(prefs: any, tz: string): boolean {
  const qh = prefs?.quiet_hours;
  if (!qh?.start || !qh?.end) return false;
  // Compute the creator's local hour:minute.
  const now = new Date();
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz || "UTC",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now); // "HH:MM"
  const [h, m] = local.split(":").map(Number);
  const cur = h * 60 + m;
  const [sh, sm] = qh.start.split(":").map(Number);
  const [eh, em] = qh.end.split(":").map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  // Window may wrap past midnight (22:00 → 07:00).
  return start <= end ? cur >= start && cur < end : cur >= start || cur < end;
}

// Drains the outbox. Single events and 10k-row fanouts take the same path;
// concurrency is capped and the function re-queues itself while rows remain.
export const drainOutbox = inngest.createFunction(
  { id: "drain-outbox", concurrency: { limit: 5 } },
  { event: "app/outbox.poll" },
  async ({ step }) => {
    const db = admin();

    const rows = (await step.run("fetch-batch", async () => {
      const { data, error } = await db
        .from("outbox")
        .select("*")
        .is("processed_at", null)
        .order("id", { ascending: true })
        .limit(BATCH);
      if (error) throw error;
      return data as OutboxRow[];
    })) as OutboxRow[];

    if (rows.length === 0) return { drained: 0 };

    for (const row of rows) {
      const creatorId = row.payload.creator_id as string;
      const channels = EVENT_CHANNELS[row.event_type as EventType] ?? ["inapp"];
      const rendered = renderMessage(row.event_type as EventType, row.payload);

      // In a step so it's memoized across Inngest replays.
      const creator = (await step.run(`creator-${row.id}`, async () => {
        const { data } = await db
          .from("creators")
          .select("email, notification_prefs, timezone")
          .eq("id", creatorId)
          .single();
        return data;
      })) as { email: string; notification_prefs: any; timezone: string } | null;

      // in-app: always, never rate-limited or silenced
      if (channels.includes("inapp")) {
        await step.run(`inapp-${row.id}`, async () => {
          if (!(await claimChannel(row.dedup_key, "inapp"))) return;
          const { data: threadId, error: tErr } = await db.rpc("ensure_thread", {
            p_creator_id: creatorId,
            p_kind: "system",
            p_peer_id: null,
          });
          if (tErr) throw tErr;
          // messages.dedup_key UNIQUE lands the message once even if claim is bypassed.
          const { error: mErr } = await db.from("messages").insert({
            thread_id: threadId,
            creator_id: creatorId,
            sender_kind: "system",
            body: `${rendered.title}: ${rendered.body}`,
            rich: rendered.rich,
            event_type: row.event_type,
            dedup_key: row.dedup_key,
          });
          // ignore duplicate message inserts
          if (mErr && (mErr as any).code !== "23505") throw mErr;
        });
      }

      const quiet = inQuietHours(creator?.notification_prefs, creator?.timezone || "UTC");

      // email: claim (Net 2), then invoke the throttled sender at the top level
      // (step.invoke can't nest in step.run). A crash between them is covered by
      // Resend's idempotency key (Net 3) on retry.
      if (channels.includes("email") && creator?.email && !quiet) {
        const claimed = await step.run(`email-claim-${row.id}`, () =>
          claimChannel(row.dedup_key, "email"),
        );
        if (claimed) {
          await step.invoke(`email-send-${row.id}`, {
            function: sendEmailThrottled,
            data: {
              to: creator.email,
              subject: rendered.title,
              body: rendered.body,
              idempotencyKey: row.dedup_key, // Net 3: Resend dedups on this
            },
          });
        }
      }

      // push (stub)
      if (channels.includes("push") && !quiet) {
        await step.run(`push-${row.id}`, async () => {
          if (!(await claimChannel(row.dedup_key, "push"))) return;
          await sendPush({
            creatorId,
            title: rendered.title,
            body: rendered.body,
            idempotencyKey: row.dedup_key,
          });
        });
      }

      // mark processed
      await step.run(`done-${row.id}`, async () => {
        const { error } = await db
          .from("outbox")
          .update({ processed_at: new Date().toISOString() })
          .eq("id", row.id);
        if (error) throw error;
      });
    }

    // More rows? Re-trigger the drain (continuation, no cron needed).
    if (rows.length === BATCH) {
      await step.sendEvent("requeue", { name: "app/outbox.poll", data: {} });
    }

    return { drained: rows.length };
  },
);

// Per-channel rate limit: throttle caps email sends; everything queues behind it.
export const sendEmailThrottled = inngest.createFunction(
  {
    id: "send-email",
    throttle: { key: "email", limit: 50, period: "1s" },
    retries: 3,
  },
  { event: "app/email.requested" },
  async ({ event }) => {
    const { to, subject, body, idempotencyKey } = event.data;
    return await sendEmail({ to, subject, body, idempotencyKey });
  },
);

export const functions = [drainOutbox, sendEmailThrottled];
