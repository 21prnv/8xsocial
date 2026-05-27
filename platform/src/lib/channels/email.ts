import { Resend } from "resend";
import { serverEnv } from "@/lib/env";

// Without RESEND_API_KEY the channel logs instead of sending. The dedup_key is
// passed as Resend's Idempotency-Key (Net 3): Resend won't send it twice.
export async function sendEmail(opts: {
  to: string;
  subject: string;
  body: string;
  idempotencyKey: string;
}): Promise<{ id: string | null; mocked: boolean }> {
  const { resendApiKey, emailFrom } = serverEnv();

  if (!resendApiKey) {
    console.log(
      `[email:mock] to=${opts.to} subject="${opts.subject}" key=${opts.idempotencyKey}`,
    );
    return { id: null, mocked: true };
  }

  const resend = new Resend(resendApiKey);
  const { data, error } = await resend.emails.send(
    {
      from: emailFrom,
      to: opts.to,
      subject: opts.subject,
      text: opts.body,
    },
    { idempotencyKey: opts.idempotencyKey },
  );

  if (error) throw new Error(`Resend error: ${error.message}`);
  return { id: data?.id ?? null, mocked: false };
}
