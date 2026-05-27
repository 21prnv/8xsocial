import { admin } from "@/lib/supabase/admin";
import { inngest } from "@/lib/inngest/client";

// Nudge the dispatcher to drain. (Production also runs a safety-net cron in case
// a nudge is lost.)
async function poke() {
  await inngest.send({ name: "app/outbox.poll", data: {} });
}

export async function emitPaymentSent(paymentId: string) {
  const { error } = await admin().rpc("emit_payment_sent", { p_payment_id: paymentId });
  if (error) throw error;
  await poke();
}

export async function fanoutCampaignDropped(campaignId: string): Promise<number> {
  const { data, error } = await admin().rpc("fanout_campaign_dropped", {
    p_campaign_id: campaignId,
  });
  if (error) throw error;
  await poke();
  return data as number;
}

export async function emitEvent(
  eventType: string,
  dedupKey: string,
  payload: Record<string, any>,
) {
  const { error } = await admin().rpc("emit_event", {
    p_event_type: eventType,
    p_dedup_key: dedupKey,
    p_payload: payload,
  });
  if (error) throw error;
  await poke();
}
