import { Inngest } from "inngest";

export const inngest = new Inngest({ id: "creator-comms-platform" });

export type AppEvents = {
  "app/outbox.poll": { data: Record<string, never> };
  "app/email.requested": {
    data: { to: string; subject: string; body: string; idempotencyKey: string };
  };
};
